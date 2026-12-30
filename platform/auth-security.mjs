import {createHash,createHmac,randomInt,randomBytes,timingSafeEqual} from 'node:crypto'
import {connect} from 'node:tls'
import {createInterface} from 'node:readline'
import {createChallenge,verifySolution} from 'altcha-lib'
import {deriveKey} from 'altcha-lib/algorithms/pbkdf2'
const hash=x=>createHash('sha256').update(x).digest('hex')
const fail=(message,code,status=400)=>Object.assign(new Error(message),{authCode:code,status})
export const emailAddress=x=>typeof x==='string'&&x.length<=254&&/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(x.trim())?x.trim().toLowerCase():null
const minute=60000, windowMs=15*minute
const captchaLifetime=5*minute, captchaCost=800, captchaMin=1500, captchaMax=3000
const validAction=action=>action==='register'||action==='login'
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
 CREATE TABLE IF NOT EXISTS auth_security_key(id INTEGER PRIMARY KEY,secret TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS auth_guard_events(id TEXT PRIMARY KEY,kind TEXT NOT NULL,source TEXT NOT NULL,handle TEXT NOT NULL,stamp BIGINT NOT NULL);
 CREATE INDEX IF NOT EXISTS auth_guard_event_expiry ON auth_guard_events(stamp);
 CREATE TABLE IF NOT EXISTS auth_captcha_used(proof TEXT PRIMARY KEY,until BIGINT NOT NULL);
 CREATE INDEX IF NOT EXISTS auth_captcha_expiry ON auth_captcha_used(until);
 CREATE TABLE IF NOT EXISTS auth_email_pending(id TEXT PRIMARY KEY,handle TEXT NOT NULL,email TEXT NOT NULL,proof TEXT NOT NULL,attempts INTEGER NOT NULL,until BIGINT NOT NULL);
 CREATE TABLE IF NOT EXISTS auth_verified_email(account TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,email TEXT NOT NULL,verified BIGINT NOT NULL);
 CREATE INDEX IF NOT EXISTS auth_email_expiry ON auth_email_pending(until);
 CREATE INDEX IF NOT EXISTS auth_failures_expiry ON auth_failures(until);`)
 // One persistent key shared by every process using the same database. Optional
 // server-side override keeps the root key outside the database in managed deployments.
 const configured=config.AUTH_SECURITY_SECRET
 if(configured&&!/^[a-f0-9]{64}$/i.test(configured))throw Error('AUTH_SECURITY_SECRET 64 hexadecimal karakter olmalıdır.')
 if(!configured)await stmt('INSERT INTO auth_security_key VALUES(1,?) ON CONFLICT(id) DO NOTHING').run(randomBytes(32).toString('hex'))
 const rootKey=configured||(await stmt('SELECT secret FROM auth_security_key WHERE id=1').get()).secret
 const subKey=purpose=>createHmac('sha256',rootKey).update('kasif-auth:'+purpose).digest('hex')
 const signatureKey=subKey('captcha-signature'),keySignatureKey=subKey('captcha-derived-key'),proofSecret=subKey('email-code'),sourceKey=subKey('source'),eventKey=subKey('event')
 const sourceTag=source=>createHmac('sha256',sourceKey).update(String(source||'')).digest('hex')
 const eventTag=value=>createHmac('sha256',eventKey).update(String(value||'')).digest('hex')
 const from=emailAddress(config.AUTH_SMTP_FROM||config.AUTH_SMTP_USER)
 const smtpReady=!!(from&&config.AUTH_SMTP_HOST&&/^[a-z0-9.-]+$/i.test(config.AUTH_SMTP_HOST)&&config.AUTH_SMTP_USER&&config.AUTH_SMTP_PASSWORD)
 const emailReady=!!(sendMail||smtpReady)
 const proof=(id,code)=>createHmac('sha256',proofSecret).update(id+':'+code).digest('hex')
 async function challenge(action,source){
  if(!validAction(action))throw fail('Geçersiz doğrulama işlemi.','CAPTCHA_REQUIRED',400)
  return createChallenge({algorithm:'PBKDF2/SHA-256',cost:captchaCost,counter:randomInt(captchaMin,captchaMax+1),deriveKey,
   hmacSignatureSecret:signatureKey,hmacKeySignatureSecret:keySignatureKey,
   expiresAt:Math.floor((now()+captchaLifetime)/1000),data:{action,source:sourceTag(source)}})
 }
 const rejectCaptcha=()=>fail('Güvenlik doğrulaması geçersiz, kullanılmış veya süresi dolmuş. Tekrar deneyin.','CAPTCHA_REQUIRED',403)
 async function captcha(token,action,source){
  if(typeof token!=='string'||token.length>4096||!token)throw fail('Güvenlik doğrulamasını tamamlayın.','CAPTCHA_REQUIRED',403)
  let replayKey,expiry=now()+captchaLifetime
  if(verifyCaptcha){
   // Explicit server-side fixture injection only; not a production configuration.
   if(!await verifyCaptcha(token,action))throw rejectCaptcha()
   replayKey=hash(token)
  }else{
   try{
    if(!/^[A-Za-z0-9+/]+={0,2}$/.test(token))throw rejectCaptcha()
    const {challenge:c,solution}=JSON.parse(Buffer.from(token,'base64').toString('utf8')),p=c?.parameters
    const hex=(v,len)=>typeof v==='string'&&v.length===len&&/^[0-9a-f]+$/.test(v)
    if(!p||!validAction(action)||!hex(c.signature,64)||!hex(p.keySignature,64)||!hex(p.keyPrefix,32)||!hex(p.salt,32)||!hex(p.nonce,32)||
       p.algorithm!=='PBKDF2/SHA-256'||p.cost!==captchaCost||p.keyLength!==32||
       !Number.isInteger(p.expiresAt)||p.expiresAt*1000<=now()||p.expiresAt*1000>now()+captchaLifetime||
       p.data?.action!==action||p.data?.source!==sourceTag(source)||
       !Number.isInteger(solution?.counter)||solution.counter<0||solution.counter>captchaMax||!hex(solution.derivedKey,64))throw rejectCaptcha()
    const result=await verifySolution({challenge:c,solution,deriveKey,hmacSignatureSecret:signatureKey,hmacKeySignatureSecret:keySignatureKey})
    if(!result.verified)throw rejectCaptcha()
    // Use the signed challenge identity, not the mutable base64 payload. Different
    // encodings, solution timings or counter changes cannot replay the same challenge.
    replayKey=hash('altcha:'+c.signature);expiry=p.expiresAt*1000
   }catch{throw rejectCaptcha()}
  }
  await stmt('DELETE FROM auth_captcha_used WHERE until<=?').run(now())
  const reserved=await stmt('INSERT INTO auth_captcha_used VALUES(?,?) ON CONFLICT(proof) DO NOTHING').run(replayKey,expiry)
  if(reserved.changes!==1)throw rejectCaptcha()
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
 async function guardEvent(kind,name,source){
  const t=now()
  await stmt('DELETE FROM auth_guard_events WHERE stamp<?').run(t-7*24*60*minute)
  await stmt('INSERT INTO auth_guard_events VALUES(?,?,?,?,?)').run(randomBytes(16).toString('hex'),kind,eventTag(source),eventTag(name),t)
 }
 async function blocked(source){return !!source&&(await count('login-source:'+source))>=30}
 async function failed(name,source){
  const n=await bump(loginKey(name),windowMs),m=source?await bump('login-source:'+source,windowMs):0
  if(n===3||m===6)await guardEvent('captcha-required',name,source)
  if(m===30)await guardEvent('source-blocked',name,source)
  return n>=3||m>=6
 }
 async function succeeded(name){await stmt('DELETE FROM auth_failures WHERE k=?').run(hash(loginKey(name)))}
 async function startEmail(a,name,source){
  const email=emailAddress(a.email)
  if(!email)throw fail('Geçerli bir e-posta adresi yazın.','EMAIL_INVALID')
  if(!emailReady)throw fail('E-posta gönderimi henüz yapılandırılmadı. Yöneticinize başvurun.','EMAIL_UNAVAILABLE',503)
  await captcha(a.captchaToken,'register',source)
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
 function settings(parentOrigin){return {captchaUrl:parentOrigin+'/auth-captcha',registrationAvailable:emailReady}}
 function page(action){
  if(!validAction(action))return null
  return {html:`<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Güvenlik doğrulaması</title><link rel="stylesheet" href="/auth-captcha.css"><main><p>Güvenlik doğrulaması</p><altcha-widget id="captcha" data-action="${action}" challenge="/api/auth/challenge?action=${action}" language="tr" auto="off" workers="2" configuration='{"humanInteractionSignature":false,"hideFooter":true}'></altcha-widget><p id="status" role="status">Doğrulamayı başlatın.</p></main><script type="module" src="/auth-captcha.js"></script></html>`}
 }
 return {settings,page,challenge,captcha,required,failed,blocked,succeeded,startEmail,checkEmail,consumeEmail}
}
