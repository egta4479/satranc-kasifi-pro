import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { pathToFileURL } from 'node:url'
function sign(body, key) {
  if (!key || key.length < 32) throw Error('Lisans anahtarı yapılandırılmadı.')
  return createHmac('sha256', key).update(body).digest('base64url')
}
export function issue(school, seats, expires, plan = 'Okul', key = process.env.LICENSE_KEY) {
  const body = Buffer.from(JSON.stringify({ school, seats, expires, plan, serial: randomUUID() })).toString(
    'base64url',
  )
  return body + '.' + sign(body, key)
}
export function verify(code, school, key = process.env.LICENSE_KEY) {
  const [body, proof, extra] = String(code).split('.')
  const signature = sign(body, key)
  if (
    extra !== undefined ||
    !proof ||
    Buffer.byteLength(proof) !== signature.length ||
    !timingSafeEqual(Buffer.from(signature), Buffer.from(proof))
  )
    throw Error('Lisans doğrulanamadı.')
  const data = JSON.parse(Buffer.from(body, 'base64url'))
  if (
    data.school !== school ||
    !Number.isInteger(data.seats) ||
    data.seats < 1 ||
    !/^\d{4}-\d\d-\d\d$/.test(data.expires) ||
    !(Date.parse(data.expires + 'T23:59:59+03:00') > Date.now())
  )
    throw Error('Okul, kontenjan veya geçerlilik tarihi hatalı.')
  return data
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , school, n, until, plan] = process.argv
  const token = issue(school, Number(n), until, plan)
  verify(token, school)
  console.log(token)
}
