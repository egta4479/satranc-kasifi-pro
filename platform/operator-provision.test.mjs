import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {launch} from './server.mjs'
import {provisionOperator} from './operator-provision.mjs'
import {access} from './access.mjs'
test('Console-only operator provisioning creates distinct account without membership and keeps email registration enforced',async t=>{
 const {server,state}=await launch()
 if(!server.listening)await once(server,'listening')
 t.after(()=>server.close())
 const prior=process.env.PRO_ADMIN_ACCOUNT_ID
 t.after(()=>{if(prior===undefined)delete process.env.PRO_ADMIN_ACCOUNT_ID;else process.env.PRO_ADMIN_ACCOUNT_ID=prior})
 delete process.env.PRO_ADMIN_ACCOUNT_ID
 const origin='http://127.0.0.1:'+server.address().port
 async function post(path,body,cookie=''){
  const r=await fetch(origin+path,{method:'POST',headers:{origin,cookie,'Content-Type':'application/json'},body:JSON.stringify(body)})
  return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]}
 }
 const a=await provisionOperator(state.db,'egemen.admin')
 const b=await provisionOperator(state.db,'another.admin')
 assert.equal(a.password.length,32);assert.notEqual(a.password,b.password)
 assert.deepEqual(await access(state.db,a.id),{mode:'staff',canCreate:false,accountType:'operator'})
 assert.equal(Number((await state.stmt('SELECT COUNT(*) AS n FROM schools').get()).n),0)
 assert.equal(Number((await state.stmt('SELECT COUNT(*) AS n FROM members').get()).n),0)
 assert.equal(await state.stmt('SELECT account FROM auth_verified_email WHERE account=?').get(a.id),undefined)
 await assert.rejects(provisionOperator(state.db,'EGEMEN.ADMIN'),/zaten kayıtlı/)
 await assert.rejects(provisionOperator(state.db,'bad handle'),/Kullanıcı adı/)
 const login={op:'login',handle:a.handle,password:a.password}
 const ordinary=await post('/api/auth',login)
 assert.equal(ordinary.status,200);assert.equal(ordinary.data.operator,false)
 assert.equal((await post('/api/pro/admin',{op:'overview'},ordinary.cookie)).status,403)
 process.env.PRO_ADMIN_ACCOUNT_ID=a.id
 const denied=await post('/api/auth',{op:'login',handle:b.handle,password:b.password,expectedOperator:true})
 assert.notEqual(denied.status,200);assert.equal(denied.cookie,undefined)
 const authorized=await post('/api/auth',{...login,expectedOperator:true})
 assert.equal(authorized.status,200);assert.equal(authorized.data.operator,true)
 assert.equal(authorized.data.canCreate,false)
 assert.equal((await post('/api/pro/admin',{op:'overview'},authorized.cookie)).status,200)
 assert.notEqual((await post('/api/school',{op:'create',name:'Test Okulu',nick:'Yönetici'},authorized.cookie)).status,200)
 const unverified=await post('/api/auth',{op:'register',handle:'no-verification',password:'test-only-password',admission:{kind:'personal',adultConfirmed:true}})
 assert.notEqual(unverified.status,200)
 assert.equal(await state.stmt('SELECT id FROM accounts WHERE handle=?').get('no-verification'),undefined)
})
