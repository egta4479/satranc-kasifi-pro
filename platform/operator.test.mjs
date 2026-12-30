import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {launch} from './server.mjs'
import {fixtureMode} from './test-fixture.mjs'
test('Platform admin routes expose bounded directories and aggregate statistics only to the designated staff account',async t=>{
 const {server,state}=await launch({authTest:true})
 if(!server.listening)await once(server,'listening')
 t.after(()=>server.close())
 const old=process.env.PRO_ADMIN_ACCOUNT_ID
 t.after(()=>{if(old===undefined)delete process.env.PRO_ADMIN_ACCOUNT_ID;else process.env.PRO_ADMIN_ACCOUNT_ID=old})
 const origin='http://127.0.0.1:'+server.address().port
 async function post(path,body,cookie=''){
  const r=await fetch(origin+path,{method:'POST',headers:{origin,cookie,'Content-Type':'application/json'},body:JSON.stringify(body)})
  return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]}
 }
 async function register(handle,mode){
  const r=await post('/api/auth',{op:'register',handle,password:'test-only-'+crypto.randomUUID()})
  assert.equal(r.status,200,JSON.stringify(r.data))
  const id=(await state.stmt('SELECT id FROM accounts WHERE handle=?').get(handle)).id
  await fixtureMode(state,id,mode,mode==='staff')
  return {id,cookie:r.cookie}
 }
 const owner=await register('admin-owner','staff'),teacher=await register('admin-teacher','staff'),student=await register('admin-student','student'),parent=await register('admin-parent','parent')
 process.env.PRO_ADMIN_ACCOUNT_ID=owner.id
 const admin=(a,cookie=owner.cookie)=>post('/api/pro/admin',a,cookie)
 for(const op of ['overview','accounts','schools']){
  assert.equal((await admin({op},'')).status,401)
  for(const account of [teacher,student,parent])assert.equal((await admin({op},account.cookie)).status,403)
 }
 const school=await post('/api/school',{op:'create',name:'Test Satranç Okulu',nick:'Yönetici'},owner.cookie)
 assert.equal(school.status,200,JSON.stringify(school.data))
 const overview=(await admin({op:'overview'})).data
 assert.equal(overview.counts.accounts,4);assert.equal(overview.counts.schools,1)
 assert.equal(overview.counts.activeSessions,4);assert.equal(overview.counts.activeGames,0)
 assert.equal(typeof overview.config.smtp,'boolean')
 const rows=(await admin({op:'accounts',query:'ADMIN-',mode:'staff'})).data
 assert.equal(rows.total,2);assert.equal(rows.rows.length,2)
 assert.deepEqual(Object.keys(rows.rows[0]).sort(),['handle','memberships','mode','sessions','verified'].sort())
 assert.equal((await admin({op:'accounts',query:'%'})).data.total,0)
 assert.equal((await admin({op:'accounts',page:1})).data.rows.length,0)
 assert.equal((await admin({op:'accounts',page:-1})).status,400)
 assert.equal((await admin({op:'accounts',mode:'operator'})).status,400)
 const schools=(await admin({op:'schools',query:'Test'})).data
 assert.equal(schools.total,1);assert.equal(schools.rows[0].members,1)
 process.env.PRO_ADMIN_ACCOUNT_ID=student.id
 assert.equal((await admin({op:'accounts'},student.cookie)).status,403)
})
