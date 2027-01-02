import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {launch} from './server.mjs'
import {fixtureMode} from './test-fixture.mjs'
import {realPuzzles} from '../academy-v19/real-puzzles.mjs'
import {films} from '../academy-v19/lessons12.mjs'
import {tasks} from './tasks.mjs'
import {validateData} from './progress-pro.mjs'
const now=Date.now()
const attempt=(id='abc',ok=true)=>({kind:'real',id,id2:id+'-1',ts:now,group:'fork',ok,band:0})
const record=(a)=>({'sk-coach6-v1':JSON.stringify({version:1,attempts:a})})
test('Shared catalogue uses identical V19 identifiers, positions and solutions',()=>{
 assert.equal(tasks.size,6103)
 assert.deepEqual(tasks.get('p-'+realPuzzles[0].id).line,realPuzzles[0].line)
 assert.equal(tasks.get('film-0').title,films[0][0])
 assert.throws(()=>validateData({'__proto__':'x','sk-sync7':'on'}))
 assert.throws(()=>validateData({'sk-a':'x'.repeat(3*1024*1024+1)}))
})
test('Pro accounts, consent boundaries, revisions, school reports, assignment separation and deletion', async t=>{
 const {server,state}=await launch({authTest:true})
 if(!server.listening)await once(server,'listening')
 t.after(()=>server.close())
 const origin='http://127.0.0.1:'+server.address().port
 async function post(path,body,cookie='',from=origin){
  const r=await fetch(origin+path,{method:'POST',headers:{origin:from,cookie,'Content-Type':'application/json'},body:JSON.stringify(body)})
  return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]}
 }
 async function account(handle){
  const r=await post('/api/auth',{op:'register',handle,password:'test-only-'+crypto.randomUUID()})
  assert.equal(r.status,200)
  const id=(await state.stmt('SELECT id FROM accounts WHERE handle=?').get(handle)).id
  if(handle==='pro-owner')await fixtureMode(state,id,'staff',true)
  if(handle==='pro-parent')await fixtureMode(state,id,'parent')
  return r.cookie
 }
 const cookies=[];for(const handle of ['pro-owner','pro-player','pro-parent','pro-other','pro-second'])cookies.push(await account(handle));const [owner,player,parent,other,second]=cookies
 async function get(path,cookie=''){return fetch(origin+path,{headers:{cookie},redirect:'manual'})}
 const personal=await get('/learn/personal/coach6.html',player);assert.equal(personal.status,200)
 assert.equal((await get('/learn/personal/coach6.html')).status,302)
 assert.equal((await get('/learn/personal/profiles14.js')).status,401)
 assert.equal((await get('/learn/guest/coach6.html')).status,200)
 assert.equal((await get('/learn/guest/coach6-store.mjs')).headers.get('content-type'),'text/javascript; charset=utf-8')
 assert.equal((await get('/learn/guest/tr12/0.mp3')).headers.get('content-type'),'audio/mpeg')
 assert.equal((await get('/learn/guest/vendor/stockfish/stockfish-17.1-lite-single-03e3232.wasm')).headers.get('content-type'),'application/wasm')
 assert.equal((await post('/api/pro/save',{scope:'personal',revision:0,data:record([attempt()])})).status,401)
 assert.equal((await post('/api/pro/save',{scope:'personal',revision:0,data:record([attempt()])},player,'https://example.test')).status,403)
 const save=(cookie,scope,revision,data)=>post('/api/pro/save',{scope,revision,data},cookie)
 const report=(cookie,scope)=>post('/api/pro/report',{scope},cookie)
 assert.equal((await save(player,'guest',0,record([attempt()]))).status,403)
 assert.equal((await save(player,'personal',0,record([attempt()]))).data.revision,1)
 assert.equal((await save(player,'personal',0,record([attempt()]))).data.revision,1) // retry same snapshot
 assert.equal((await save(player,'personal',0,record([attempt('new')]))).status,409)
 assert.equal((await report(player,'personal')).data.summary.attempts,1)
 assert.equal((await report(other,'personal')).data.summary.attempts,0)
 assert.equal((await save(player,'personal',1,{'vault18-rev':'5'})).status,400)
 const boot=await (await get('/learn/personal/profiles14.js',player)).text()
 assert.match(boot,/sk-coach6-v1/);assert.match(boot,/"revision":1/)
 const outsider=await (await get('/learn/personal/profiles14.js',other)).text()
 assert.match(outsider,/"revision":0/);assert.doesNotMatch(outsider,/"id2":"abc-1"/)
 let school=(await post('/api/school',{op:'create',name:'Pro Test Okulu',nick:'Yönetici'},owner)).data
 async function schoolOp(op,ext={},cookie=owner){
  const r=await post('/api/school',{op,school:school.id,rev:school.rev,...ext},cookie)
  assert.equal(r.status,200,JSON.stringify(r.data))
  school=(await post('/api/school',{op:'read',school:school.id},owner)).data
  return r.data
 }
 await schoolOp('group',{name:'2A'})
 await schoolOp('kid',{name:'Ada\nBora',group:'2A'})
 const [a,b]=school.kids
 async function join(cookie,role,kid){
  const val=await schoolOp('invite',{role,kid})
  return schoolOp('join',{code:val.invites[0].code,name:role},cookie)
 }
 await join(player,'Oyuncu',a.id);await join(second,'Oyuncu',b.id)
 assert.equal((await get('/learn/'+school.id+'/coach6.html',player)).status,200)
 assert.equal((await get('/learn/'+school.id+'/coach6.html',parent)).status,302)
 assert.equal((await get('/learn/'+school.id+'/profiles14.js',other)).status,403)
 assert.equal((await save(parent,school.id,0,record([attempt()]))).status,401)
 assert.equal((await save(other,school.id,0,record([attempt()]))).status,403)
 assert.equal((await save(player,school.id,0,record([attempt('p1'),attempt('p2',false)]))).data.revision,1)
 assert.equal((await save(second,school.id,0,record([attempt('b1')]))).data.revision,1)
 assert.equal((await report(parent,school.id)).status,401)
 const p=(await report(owner,school.id)).data.students.filter(x=>x.id===a.id)
 assert.equal(p.length,1);assert.equal(p[0].name,'Ada');assert.equal(p[0].summary.accuracy,50)
 assert.deepEqual(p[0].summary.periods.map(x=>x.days),[7,30,90])
 assert.equal(p[0].summary.periods[0].attempts,2)
 assert.equal(p[0].summary.topics[0].attempts,2)
 const own=(await report(player,school.id)).data.students
 assert.equal(own.length,1);assert.equal(own[0].id,a.id)
 assert.equal(own[0].summary.periods,undefined);assert.equal(own[0].summary.topics,undefined)
 const prior=process.env.PRO_ADMIN_ACCOUNT_ID
 const priorKey=process.env.LICENSE_KEY
 const adminId=(await state.stmt('SELECT id FROM accounts WHERE handle=?').get('pro-owner')).id
 process.env.PRO_ADMIN_ACCOUNT_ID=adminId
 process.env.LICENSE_KEY='synthetic-test-key-'+crypto.randomUUID()
 t.after(()=>{if(prior===undefined)delete process.env.PRO_ADMIN_ACCOUNT_ID;else process.env.PRO_ADMIN_ACCOUNT_ID=prior;if(priorKey===undefined)delete process.env.LICENSE_KEY;else process.env.LICENSE_KEY=priorKey})
 assert.equal((await post('/api/pro/admin',{op:'overview'},other)).status,403)
 assert.equal((await post('/api/pro/admin',{op:'overview'},owner)).data.counts.accounts,5)
 assert.ok((await post('/api/pro/admin',{op:'issue',school:school.id,seats:25,expires:'2099-12-31',plan:'Okul'},owner)).data.code)
 const all=(await report(owner,school.id)).data.students
 assert.equal(all.length,2);assert.equal(all.find(x=>x.id===a.id).summary.attempts,2)
 assert.equal((await report(other,school.id)).status,403)
 assert.equal((await report(player,'personal')).data.summary.attempts,1)
 const assigned=(await schoolOp('assign',{task:'film-0',due:'2099-01-01'})).assignments[0]
 assert.equal(school.attempts.length,0)
 const homework=async cookie=>{const r=await get('/api/student/assignments',cookie);return {status:r.status,data:await r.json()}}
 assert.equal((await homework('')).status,401)
 assert.equal((await homework(owner)).status,403)
 assert.equal((await homework(parent)).status,401)
 assert.deepEqual((await homework(other)).data,{schools:[],assignments:[]})
 const before=(await homework(player)).data
 assert.deepEqual(before.schools,[{id:school.id,name:school.name,live:false}])
 assert.deepEqual(before.assignments,[{id:assigned.id,school:school.id,schoolName:school.name,title:tasks.get('film-0').title,due:'2099-01-01',completed:false}])
 assert.equal((await get('/api/student/assignments',player)).headers.get('cache-control'),'no-store')
 await schoolOp('answer',{assignment:assigned.id,moves:['c4d6','d6b7']},player)
 assert.ok(school.attempts[0].ok)
 assert.equal((await homework(player)).data.assignments[0].completed,true)
 assert.equal((await homework(second)).data.assignments[0].completed,false)
 await schoolOp('erase',{kid:a.id})
 assert.equal((await report(parent,school.id)).status,401)
 assert.deepEqual((await homework(player)).data,{schools:[],assignments:[]})
 assert.equal((await state.stmt('SELECT * FROM pro_learning WHERE school=? AND kid=?').all(school.id,a.id)).length,0)
 assert.equal((await report(player,'personal')).data.summary.attempts,1)
})
