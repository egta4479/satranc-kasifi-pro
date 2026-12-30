import {createHash,createHmac,randomInt,randomBytes,timingSafeEqual} from 'node:crypto'
import {connect} from 'node:tls'
import {createInterface} from 'node:readline'
const hash=x=>createHash('sha256').update(x).digest('hex')
const fail=(message,code,status=400)=>Object.assign(new Error(message),{authCode:code,status})
export const emailAddress=x=>typeof x==='string'&&x.length<=254&&/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(x.trim())?x.trim().toLowerCase():null
const minute=60000, windowMs=15*minute
// SMTP submission over authenticated, certificate-verified implicit TLS (port 465).
export async function smtpMail({host,user,password,from},to,code){
 const socket=connect({host,port:465,servername:host,rejectUnauthorized:true})
 socket.setTimeout(9000,()=>socket.destroy(new Error('SMTP timeout')))
 const deadline=setTimeout(()=>socket.destroy(new Error('SMTP timeout')),15000)
 const lines=createInterface({input:socket,crlfDelay:Infinity})[Symbol.asyncIterator]()
 async function expect(...allowed){
  for(let i=0;i<100;i++){
   const {value,done}=await lines.next()
   if(done||!/^\d{3}[- ]/.test(value))throw Error('SMTP response')
   if(value[3]===' '){if(!allowed.includes(Number(value.slice(0,3))))throw Error('SMTP rejected');return}
  }
  throw Error('SMTP response too long')
 }
 async function command(value,...allowed){socket.write(value+'\r\n');await expect(...allowed)}
 try{
  await expect(220);await command('EHLO satranc-kasifi.local',250)
  await command('AUTH PLAIN '+Buffer.from('\0'+user+'\0'+password).toString('base64'),235)
  await command('MAIL FROM:<'+from+'>',250)
  await command('RCPT TO:<'+to+'>',250,251)
  await command('DATA',354)
  const body='Satranç Kaşifi Pro e-posta doğrulama kodunuz: '+code+'\nKod 10 dakika geçerlidir. Siz istemediyseniz bu mesajı yok sayın.'
  await command(['From: <'+from+'>','To: <'+to+'>','Subject: =?UTF-8?B?'+Buffer.from('Satranç Kaşifi Pro – doğrulama kodu').toString('base64')+'?=','MIME-Version: 1.0','Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','Date: '+new Date().toUTCString(),'Message-ID: <'+randomBytes(16).toString('hex')+'@'+from.split('@')[1]+'>','',Buffer.from(body).toString('base64').match(/.{1,76}/g).join('\r\n'),'.'].join('\r\n'),250)
 }finally{clearTimeout(deadline);socket.destroy()}
}
export async function createAuthSecurity(db,{origin,config=process.env,verifyCaptcha,sendMail,now=Date.now}={}){
 const {stmt,tx}=db
 await db.exec(`CREATE TABLE IF NOT EXISTS auth_failures(k TEXT PRIMARY KEY, count INTEGER NOT NULL, until BIGINT NOT NULL);
 CREATE TABLE IF NOT EXISTS auth_captcha_used(proof TEXT PRIMARY KEY,until BIGINT NOT NULL);
 CREATE INDEX IF NOT EXISTS auth_captcha_expiry ON auth_captcha_used(until);
 CREATE TABLE IF NOT EXISTS auth_email_pending(id TEXT PRIMARY KEY,handle TEXT NOT NULL,email TEXT NOT NULL,proof TEXT NOT NULL,attempts INTEGER NOT NULL,until BIGINT NOT NULL);
 CREATE TABLE IF NOT EXISTS auth_verified_email(account TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,email TEXT NOT NULL,verified BIGINT NOT NULL);
 CREATE INDEX IF NOT EXISTS auth_email_expiry ON auth_email_pending(until);
 CREATE INDEX IF NOT EXISTS auth_failures_expiry ON auth_failures(until);`)
 const siteKey=config.CAPTCHA_SITE_KEY||'',secret=config.CAPTCHA_SECRET_KEY||''
 let captchaOrigin=''
 try{const u=new URL(config.CAPTCHA_ORIGIN||origin||'');if(u.protocol==='https:'&&u.pathname==='/'&&!u.search&&!u.hash&&!u.username&&!u.password)captchaOrigin=u.origin}catch{}
 const captchaReady=!!(siteKey&&secret&&captchaOrigin&&!/0{16}/.test(siteKey)&&!/0{16}/.test(secret))
 const from=emailAddress(config.AUTH_SMTP_FROM||config.AUTH_SMTP_USER)
 const smtpReady=!!(from&&config.AUTH_SMTP_HOST&&/^[a-z0-9.-]+$/i.test(config.AUTH_SMTP_HOST)&&config.AUTH_SMTP_USER&&config.AUTH_SMTP_PASSWORD)
 const emailReady=!!(sendMail||smtpReady)
 const proofSecret=secret||randomBytes(32).toString('hex')
 const proof=(id,code)=>createHmac('sha256',proofSecret).update(id+':'+code).digest('hex')
 async function captcha(token,action){
  if(typeof token!=='string'||token.length>2048||!token)throw fail('Güvenlik doğrulamasını tamamlayın.','CAPTCHA_REQUIRED',403)
  // Siteverify's global replay state is eventually consistent: also reserve locally.
  await stmt('DELETE FROM auth_captcha_used WHERE until<=?').run(now())
  const reserved=await stmt('INSERT INTO auth_captcha_used VALUES(?,?) ON CONFLICT(proof) DO NOTHING').run(hash(token),now()+10*minute)
  if(reserved.changes!==1)throw fail('Güvenlik doğrulaması kullanılmış. Tekrar deneyin.','CAPTCHA_REQUIRED',403)
  if(verifyCaptcha){if(await verifyCaptcha(token,action))return;throw fail('Güvenlik doğrulaması geçersiz. Tekrar deneyin.','CAPTCHA_REQUIRED',403)}
  if(!captchaReady)throw fail('Güvenlik doğrulama hizmeti henüz yapılandırılmadı. Yöneticinize başvurun.','CAPTCHA_UNAVAILABLE',503)
  let result
  try{
   const response=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body:new URLSearchParams({secret,response:token}),signal:AbortSignal.timeout(8000)})
   result=await response.json()
  }catch{throw fail('Güvenlik doğrulamasına ulaşılamadı. Tekrar deneyin.','CAPTCHA_REQUIRED',503)}
  if(!result.success||result.action!==action||result.hostname!==new URL(captchaOrigin).hostname)throw fail('Güvenlik doğrulaması geçersiz veya süresi doldu. Tekrar deneyin.','CAPTCHA_REQUIRED',403)
 }
 async function bump(key,duration){
  const k=hash(key),t=now()
  return tx(async()=>{
   await stmt('DELETE FROM auth_failures WHERE until<=?').run(t)
   await stmt('INSERT INTO auth_failures(k,count,until) VALUES(?,1,?) ON CONFLICT(k) DO UPDATE SET count=CASE WHEN auth_failures.until<=? THEN 1 ELSE auth_failures.count+1 END, until=CASE WHEN auth_failures.until<=? THEN excluded.until ELSE auth_failures.until END').run(k,t+duration,t,t)
   return Number((await stmt('SELECT count FROM auth_failures WHERE k=?').get(k)).count)
  })
 }
 const loginKey=name=>'login:'+name
 async function count(key){
  const row=await stmt('SELECT count FROM auth_failures WHERE k=? AND until>?').get(hash(key),now())
  return Number(row?.count||0)
 }
 async function required(name,source){return (await count(loginKey(name)))>=3||(source&&(await count('login-source:'+source))>=6)}
 async function failed(name,source){
  const n=await bump(loginKey(name),windowMs),m=source?await bump('login-source:'+source,windowMs):0
  return n>=3||m>=6
 }
 async function succeeded(name){await stmt('DELETE FROM auth_failures WHERE k=?').run(hash(loginKey(name)))}
 async function startEmail(a,name){
  const email=emailAddress(a.email)
  if(!email)throw fail('Geçerli bir e-posta adresi yazın.','EMAIL_INVALID')
  if(!emailReady)throw fail('E-posta gönderimi henüz yapılandırılmadı. Yöneticinize başvurun.','EMAIL_UNAVAILABLE',503)
  await captcha(a.captchaToken,'register')
  if(await bump('mail:'+email,windowMs)>3||await bump('mail-handle:'+name,windowMs)>3)throw fail('Çok fazla kod istendi. 15 dakika sonra tekrar deneyin.','EMAIL_LIMIT',429)
  const id=randomBytes(24).toString('hex'),code=String(randomInt(0,1000000)).padStart(6,'0')
  await stmt('DELETE FROM auth_email_pending WHERE until<=?').run(now())
  await stmt('DELETE FROM auth_failures WHERE until<=?').run(now())
  await stmt('INSERT INTO auth_email_pending VALUES(?,?,?,?,0,?)').run(id,name,email,proof(id,code),now()+10*minute)
  try{
   if(sendMail)await sendMail(email,code)
   else await smtpMail({host:config.AUTH_SMTP_HOST,user:config.AUTH_SMTP_USER,password:config.AUTH_SMTP_PASSWORD,from},email,code)
  }catch{
   await stmt('DELETE FROM auth_email_pending WHERE id=?').run(id)
   throw fail('E-posta gönderilemedi. Biraz sonra tekrar deneyin.','EMAIL_UNAVAILABLE',503)
  }
  return {verificationId:id,expiresIn:600}
 }
 async function checkEmail(a,name){
  const id=a.verificationId,email=emailAddress(a.email),code=a.emailCode
  if(typeof id!=='string'||!(/^[a-f0-9]{48}$/).test(id)||!email||typeof code!=='string'||!/^\d{6}$/.test(code))throw fail('Önce e-postanıza gelen doğrulama kodunu girin.','EMAIL_REQUIRED',403)
  const valid=await tx(async()=>{
   const row=await stmt('SELECT * FROM auth_email_pending WHERE id=?'+(db.postgres?' FOR UPDATE':'')).get(id)
   if(!row||row.handle!==name||row.email!==email||Number(row.until)<=now()||Number(row.attempts)>=5)return false
   if(timingSafeEqual(Buffer.from(row.proof,'hex'),Buffer.from(proof(id,code),'hex')))return true
   await stmt('UPDATE auth_email_pending SET attempts=attempts+1 WHERE id=?').run(id);return false
  })
  if(!valid)throw fail('E-posta kodu yanlış, süresi dolmuş veya deneme sınırı aşılmış. Gerekirse yeni kod isteyin.','EMAIL_REQUIRED',403)
  return {id,email,proof:proof(id,code)}
 }
 async function consumeEmail(v,account){
  const deleted=await stmt('DELETE FROM auth_email_pending WHERE id=? AND proof=? AND attempts<5 AND until>?').run(v.id,v.proof,now())
  if(deleted.changes!==1)throw fail('Doğrulama kodu artık geçerli değil. Yeni kod isteyin.','EMAIL_REQUIRED',403)
  await stmt('INSERT INTO auth_verified_email VALUES(?,?,?)').run(account,v.email,now())
 }
 function settings(){return {captchaUrl:captchaReady?captchaOrigin+'/auth-captcha':null,registrationAvailable:captchaReady&&emailReady}}
 function page(action,parentOrigin){
  if(!captchaReady||!['register','login'].includes(action))return null
  return {html:`<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Güvenlik doğrulaması</title><link rel="stylesheet" href="/auth-captcha.css"><main><p>Güvenlik doğrulaması</p><div id="captcha" data-sitekey="${siteKey.replace(/[^a-zA-Z0-9_-]/g,'')}" data-action="${action}" data-parent="${parentOrigin.replace(/[^a-zA-Z0-9:/.-]/g,'')}"></div><p id="status" role="status">Doğrulama yükleniyor…</p></main><script src="/auth-captcha.js" defer></script><script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" defer></script></html>`}
 }
 return {settings,page,captcha,required,failed,succeeded,startEmail,checkEmail,consumeEmail}
}
