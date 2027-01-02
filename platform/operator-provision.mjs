// Trusted server console only. No HTTP endpoint calls this module.
import {randomBytes,randomUUID,scrypt,createHash} from 'node:crypto'
import {promisify} from 'node:util'
import {pinMode} from './access.mjs'
const derive=(password,salt)=>promisify(scrypt)(password,salt,64,{N:32768,r:8,p:3,maxmem:67108864})
export async function provisionOperator(db,rawHandle){
 const handle=String(rawHandle||'').trim().toLowerCase()
 if(!/^[a-z0-9._-]{4,32}$/.test(handle))throw Error('Kullanıcı adı 4–32 karakter olmalıdır.')
 const id=randomUUID(),password=randomBytes(24).toString('base64url'),recovery=randomBytes(20).toString('hex'),salt=randomBytes(16).toString('hex')
 const digest=(await derive(password,salt)).toString('hex')
 await db.tx(async()=>{
  // Do not promote, overwrite or reset an existing account.
  if(await db.stmt('SELECT id FROM accounts WHERE handle=?').get(handle))throw Error('Bu kullanıcı adı zaten kayıtlı. Ayrı bir kullanıcı adı seçin.')
  await db.stmt('INSERT INTO accounts(id,handle,salt,digest) VALUES(?,?,?,?)').run(id,handle,salt,digest)
  // Compatible institutional account family, but no school, membership or school-create rights.
  // Platform access is granted only by the separately configured PRO_ADMIN_ACCOUNT_ID.
  await pinMode(db,id,'staff',false)
  await db.stmt('INSERT INTO dedicated_operators(account) VALUES(?)').run(id)
  await db.stmt('INSERT INTO recovery(account,proof) VALUES(?,?)').run(id,createHash('sha256').update(recovery).digest('hex'))
 })
 return {id,handle,password,recovery}
}
