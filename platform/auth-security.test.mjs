import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {randomBytes,scryptSync,randomUUID} from 'node:crypto'
import {launch} from './server.mjs'
import {solveChallenge} from 'altcha-lib'
import {deriveKey} from 'altcha-lib/algorithms/pbkdf2'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const password='test-password-for-auth-2026!'
test('production registration requires CAPTCHA + email, OTP bound, limited, expiring, single-use; login CAPTCHA after 3 failures',async t=>{
 let now=Date.now(),sent=[]
 const {server,state,sockets}=await launch({authOptions:{config:{},now:()=>now,verifyCaptcha:async(token,action)=>token.startsWith(action+'-'),sendMail:async(email,code)=>sent.push({email,code})}})
 if(!server.listening)await once(server,'listening')
 t.after(()=>{sockets.close();server.close()})
 const url='http://127.0.0.1:'+server.address().port
 const post=async a=>{const r=await fetch(url+'/api/auth',{method:'POST',headers:{origin:url,'content-type':'application/json'},body:JSON.stringify(a)});return {status:r.status,...await r.json()}}
 const handle='secure.student',email='parent@example.com'
 const register={op:'register',handle,password,email}
 assert.equal((await post(register)).code,'EMAIL_REQUIRED')
 assert.equal((await post({op:'registerStart',handle,email})).code,'CAPTCHA_REQUIRED')
 assert.equal((await post({op:'registerStart',handle,email,captchaToken:'login-wrong-action'})).code,'CAPTCHA_REQUIRED')
 const first=await post({op:'registerStart',handle,email,captchaToken:'register-valid-1'})
 assert.equal(first.status,200);assert.equal(sent.length,1);assert.match(sent[0].code,/^\d{6}$/)
 assert.equal((await post({op:'registerStart',handle,email,captchaToken:'register-valid-1'})).code,'CAPTCHA_REQUIRED')
 const verified={...register,verificationId:first.verificationId,emailCode:sent[0].code}
 assert.equal((await post({...verified,email:'other@example.com'})).code,'EMAIL_REQUIRED')
 assert.equal((await post({...verified,handle:'other.student'})).code,'EMAIL_REQUIRED')
 const good=await post(verified)
 assert.equal(good.status,200);assert.equal(good.logged,true)
 assert.equal((await state.stmt('SELECT email FROM auth_verified_email').get()).email,email)
 assert.equal((await post(verified)).code,'EMAIL_REQUIRED')
 // Separate account uses same guardian email address but a new challenge.
 const another=await post({op:'registerStart',handle:'second.student',email,captchaToken:'register-valid-2'})
 assert.equal(another.status,200)
 const second={...register,handle:'second.student',verificationId:another.verificationId}
 const wrong=sent[1].code==='000000'?'111111':'000000'
 for(let i=0;i<5;i++)assert.equal((await post({...second,emailCode:wrong})).code,'EMAIL_REQUIRED')
 assert.equal((await post({...second,emailCode:sent[1].code})).code,'EMAIL_REQUIRED')
 // Use another handle for expiry test.
 const third=await post({op:'registerStart',handle:'third.student',email,captchaToken:'register-valid-3'})
 assert.equal(third.status,200)
 now+=11*60000
 assert.equal((await post({...register,handle:'third.student',verificationId:third.verificationId,emailCode:sent[2].code})).code,'EMAIL_REQUIRED')
 for(let i=0;i<3;i++){const x=await post({op:'login',handle,password:'wrong'});assert.equal(x.code,i===2?'CAPTCHA_REQUIRED':'LOGIN_FAILED')}
 assert.equal((await post({op:'login',handle,password})).code,'CAPTCHA_REQUIRED')
 assert.equal((await post({op:'login',handle,password,captchaToken:'register-not-login'})).code,'CAPTCHA_REQUIRED')
 assert.equal((await post({op:'login',handle,password,captchaToken:'login-valid-1'})).logged,true)
 assert.equal((await post({op:'login',handle,password})).logged,true)
 assert.equal((await state.stmt('SELECT count(*) AS n FROM accounts').get()).n,1)
})
test('missing services fail closed; legacy accounts retain normal login',async t=>{
 const {server,state,sockets}=await launch({authOptions:{config:{}}})
 if(!server.listening)await once(server,'listening')
 t.after(()=>{sockets.close();server.close()})
 const base='http://127.0.0.1:'+server.address().port
 const r=await fetch(base+'/api/auth/settings');assert.deepEqual(await r.json(),{captchaUrl:base+'/auth-captcha',registrationAvailable:false})
 const post=async a=>{const r=await fetch(base+'/api/auth',{method:'POST',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify(a)});return await r.json()}
 assert.equal((await post({op:'registerStart',handle:'testuser',email:'parent@example.com',captchaToken:'forged'})).code,'EMAIL_UNAVAILABLE')
 assert.equal((await post({op:'register',handle:'testuser',password})).code,'EMAIL_REQUIRED')
 assert.equal((await state.stmt('SELECT count(*) AS n FROM accounts').get()).n,0)
 const salt=randomBytes(16).toString('hex'),id=randomUUID(),digest=scryptSync(password,salt,64,{N:32768,r:8,p:3,maxmem:67108864}).toString('hex')
 await state.stmt('INSERT INTO accounts VALUES(?,?,?,?)').run(id,'legacy.user',salt,digest)
 assert.equal((await post({op:'login',handle:'legacy.user',password})).logged,true)
 for(let i=0;i<6;i++){
  const r=await post({op:'login',handle:'unknown'+i,password:'bad'})
  assert.equal(r.code,i===5?'CAPTCHA_REQUIRED':'LOGIN_FAILED')
 }
 assert.equal((await post({op:'login',handle:'legacy.user',password})).code,'CAPTCHA_REQUIRED')
})

test('real self-hosted ALTCHA: local assets, signed purpose and source, replay, expiry, forged payload, persistent server key',async t=>{
 let time=Date.now(),code
 const dir=await mkdtemp(join(tmpdir(),'kasif-altcha-')),file=join(dir,'test.db')
 const options={file,authOptions:{config:{},now:()=>time,sendMail:async(email,c)=>{code=c}}}
 let app=await launch(options)
 const ready=async()=>{if(!app.server.listening)await once(app.server,'listening');return 'http://127.0.0.1:'+app.server.address().port}
 let base=await ready()
 t.after(async()=>{app.sockets.close();await new Promise(r=>app.server.close(r));await rm(dir,{recursive:true,force:true})})
 const post=async a=>{const r=await fetch(base+'/api/auth',{method:'POST',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify(a)});return {status:r.status,...await r.json()}}
 const challenge=async action=>(await fetch(base+'/api/auth/challenge?action='+action)).json()
 const encode=(c,s)=>Buffer.from(JSON.stringify({challenge:c,solution:s})).toString('base64')
 const solve=async c=>{const s=await solveChallenge({challenge:c,deriveKey});assert.ok(s);return s}
 assert.deepEqual(await (await fetch(base+'/api/auth/settings')).json(),{captchaUrl:base+'/auth-captcha',registrationAvailable:true})
 const page=await fetch(base+'/auth-captcha?action=register')
 assert.equal(page.status,200)
 const html=await page.text()
 assert.match(html,/altcha-widget/);assert.doesNotMatch(html,/cloudflare|https:\/\//)
 assert.doesNotMatch(page.headers.get('content-security-policy'),/cloudflare|https:\/\//)
 assert.equal((await fetch(base+'/api/auth/challenge?action=bad')).status,400)
 const c=await challenge('register'),s=await solve(c)
 const handle='real.student',email='real@example.com',req={op:'registerStart',handle,email}
 assert.equal((await post({...req,captchaToken:encode(c,{...s,derivedKey:'0'.repeat(64)})})).code,'CAPTCHA_REQUIRED')
 const altered=structuredClone(c);altered.parameters.data.action='login'
 assert.equal((await post({...req,captchaToken:encode(altered,s)})).code,'CAPTCHA_REQUIRED')
 const wrong=await challenge('login')
 assert.equal((await post({...req,captchaToken:encode(wrong,await solve(wrong))})).code,'CAPTCHA_REQUIRED')
 const won=await post({...req,captchaToken:encode(c,s)})
 assert.equal(won.status,200)
 assert.equal((await post({...req,captchaToken:encode(c,{...s,time:999})})).code,'CAPTCHA_REQUIRED')
 assert.equal((await post({op:'register',handle,email,password,verificationId:won.verificationId,emailCode:code})).logged,true)
 const old=await challenge('register'),oldSolution=await solve(old)
 time+=6*60000
 assert.equal((await post({...req,captchaToken:encode(old,oldSolution)})).code,'CAPTCHA_REQUIRED')
 time=Date.now()
 const survives=await challenge('register'),survivesSolution=await solve(survives)
 app.sockets.close();await new Promise(r=>app.server.close(r))
 app=await launch(options);base=await ready()
 assert.equal((await post({op:'registerStart',handle:'new.student',email:'new@example.com',captchaToken:encode(survives,survivesSolution)})).status,200)
})

test('CAPTCHA source binding and atomic concurrent replay; temporary source block and pseudonymous security events',async t=>{
 const {store}=await import('./store.mjs'),{createAuthSecurity}=await import('./auth-security.mjs')
 const state=await store(':memory:')
 t.after(()=>state.db.close())
 let now=Date.now()
 const guard=await createAuthSecurity(state.db,{config:{},now:()=>now})
 const c=await guard.challenge('login','192.0.2.1')
 const solution=await solveChallenge({challenge:c,deriveKey})
 const token=Buffer.from(JSON.stringify({challenge:c,solution})).toString('base64')
 await assert.rejects(guard.captcha(token,'login','192.0.2.2'),{authCode:'CAPTCHA_REQUIRED'})
 const results=await Promise.allSettled([guard.captcha(token,'login','192.0.2.1'),guard.captcha(token,'login','192.0.2.1')])
 assert.equal(results.filter(x=>x.status==='fulfilled').length,1)
 for(let i=0;i<30;i++)await guard.failed('unknown'+i,'192.0.2.1')
 assert.equal(await guard.blocked('192.0.2.1'),true)
 assert.equal(await guard.blocked('192.0.2.2'),false)
 const events=await state.stmt('SELECT kind,source,handle FROM auth_guard_events').all()
 assert.ok(events.some(x=>x.kind==='source-blocked'))
 assert.ok(events.every(x=>/^[a-f0-9]{64}$/.test(x.source)&&/^[a-f0-9]{64}$/.test(x.handle)))
 now+=15*60000+1
 assert.equal(await guard.blocked('192.0.2.1'),false)
})
