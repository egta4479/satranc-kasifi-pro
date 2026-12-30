import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {launch} from './server.mjs'
import {tasks} from './tasks.mjs'
import {fixtureMode} from './test-fixture.mjs'
test('native student study: authenticated catalog, legal moves, no duplicate completion and shared progress',async t=>{
 const {server,state,sockets}=await launch({authTest:true})
 if(!server.listening)await once(server,'listening')
 t.after(()=>{for(const w of sockets.clients)w.terminate();server.close()})
 const root='http://127.0.0.1:'+server.address().port
 async function post(path,data,cookie=''){
  const r=await fetch(root+path,{method:'POST',headers:{origin:root,'Content-Type':'application/json',cookie},body:JSON.stringify(data)})
  return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]}
 }
 const account=async handle=>{
  const r=await post('/api/auth',{op:'register',handle,password:'native-test-password-2026!'})
  assert.equal(r.status,200);return r.cookie
 }
 const a=await account('native-student-a'),b=await account('native-student-b')
 const study=(data,cookie=a)=>post('/api/native/study',data,cookie)
 assert.equal((await study({op:'catalog'},'')).status,401)
 const catalog=await study({op:'catalog',kind:'lesson'});assert.ok(catalog.data.total>=100);assert.equal(catalog.data.items.length,40);assert.equal(catalog.data.items[0].line,undefined);assert.equal(catalog.data.completed,0);assert.equal(catalog.data.items[0].id,'film-1');assert.equal(catalog.data.items[0].completed,false)
 const {data: first}=await study({op:'start',id:'film-0'})
 assert.equal(first.cursor,0);assert.ok(first.legalMoves.includes('c4d6'))
 assert.equal((await study({op:'move',attempt:first.attempt,cursor:0,move:'c4d6'},b)).status,409)
 assert.equal((await study({op:'move',attempt:first.attempt,cursor:0,move:'a1a8'})).status,400)
 const wrong=first.legalMoves.find(m=>m!=='c4d6')
 assert.equal((await study({op:'move',attempt:first.attempt,cursor:0,move:wrong})).data.correct,false)
 let next=(await study({op:'move',attempt:first.attempt,cursor:0,move:'c4d6'})).data
 assert.equal(next.cursor,2)
 next=(await study({op:'move',attempt:first.attempt,cursor:2,move:'d6b7'})).data
 assert.equal(next.done,true)
 assert.equal(next.next.id,'film-2')
 assert.equal(next.assignment,false)
 const after=(await study({op:'catalog',kind:'lesson'})).data
 assert.equal(after.completed,1);assert.equal(after.mastered,0)
 assert.equal(after.items.find(x=>x.id==='film-0').completed,true)
 assert.equal(after.items.find(x=>x.id==='film-0').mastered,false)
 assert.equal((await study({op:'recommend'})).data.items[0].id,'film-1')
 assert.equal((await study({op:'catalog',kind:'lesson'},b)).data.completed,0)
 assert.equal((await study({op:'move',attempt:first.attempt,cursor:2,move:'d6b7'})).data.done,true)
 const report=await post('/api/pro/report',{scope:'personal'},a)
 assert.equal(report.data.summary.attempts,1);assert.equal(report.data.summary.correct,0)
 // The same personal progress is exposed to the web player under its film record format.
 const boot=await (await fetch(root+'/learn/personal/profiles14.js',{headers:{cookie:a}})).text()
 assert.match(boot,/sk-coach6-v1/);assert.match(boot,/sk-srs-v5/)
 // Existing web and pre-upgrade Android completions are recognized, even with help.
 const old=(await post('/api/pro/save',{scope:'personal',revision:0,data:{
  'sk-events-v4':JSON.stringify([{id:'film-3',ts:Date.now(),clean:false}]),
  'sk-coach6-v1':JSON.stringify({version:1,attempts:[{kind:'film',id:'1',id2:'web-1',ts:Date.now(),ok:true,group:'film'}]})
 }},b))
 assert.equal(old.status,200)
 const shared=(await study({op:'catalog',kind:'lesson'},b)).data
 assert.equal(shared.completed,2);assert.equal(shared.mastered,1)
 assert.equal((await study({op:'recommend'},b)).data.items[0].id,'film-5')
 const resumed=(await study({op:'start',id:next.next.id,resume:true})).data
 const pending=(await study({op:'recommend'})).data.items[0]
 assert.equal(pending.id,resumed.id);assert.equal(pending.inProgress,true)
 assert.equal((await study({op:'start',id:resumed.id,resume:true})).data.attempt,resumed.attempt)
 assert.notEqual((await study({op:'start',id:resumed.id,resume:false})).data.attempt,resumed.attempt)
 const id=(await state.stmt('SELECT id FROM accounts WHERE handle=?').get('native-student-b')).id
 await fixtureMode(state,id,'staff')
 assert.equal((await study({op:'catalog'},b)).status,403)
 assert.equal((await study({op:'recommend'})).status,200)
 const map=await study({op:'adventure'})
 assert.equal(map.data.islands.length,36)
 assert.equal(map.data.islands[0].unlocked,true)
 assert.equal(map.data.islands[1].unlocked,false)
 assert.equal((await study({op:'bossStart',island:0})).status,403)
 for(const mission of map.data.islands[0].missions){
   let x=(await study({op:'start',id:mission.id})).data
   while(!x.done){const r=await study({op:'move',attempt:x.attempt,cursor:x.cursor,move:tasks.get(mission.id).line[x.cursor]});assert.equal(r.status,200);x=r.data}
 }
 const updated=await study({op:'adventure'})
 assert.ok(updated.data.islands[0].missions.every(x=>x.done))
 const boss=await study({op:'bossStart',island:0})
 assert.equal(boss.status,200);assert.ok(boss.data.legalMoves.length)
 assert.equal((await study({op:'bossMove',island:0,attempt:boss.data.attempt,ply:0,move:'a1a8'},b)).status,403)
 const played=await study({op:'bossMove',island:0,attempt:boss.data.attempt,ply:0,move:boss.data.legalMoves[0]})
 assert.equal(played.status,200);assert.ok(played.data.moves.length>=1)

 const bot=await study({op:'bot',moves:[],move:'e2e4',level:'easy'})
 assert.equal(bot.status,200);assert.equal(bot.data.moves.length,2);assert.ok(bot.data.legalMoves.length)
 assert.equal((await study({op:'bot',moves:[],move:'e2e5'})).status,400)
 const school=async(cookie,op,extra={})=>post('/api/school',{op,...extra},cookie)
 await fixtureMode(state,id,'staff',true)
 let created=await school(b,'create',{name:'Native test school',nick:'Teacher'})
 assert.equal(created.status,200)
 let s=created.data
 let enroll=await school(b,'enroll',{school:s.id,rev:s.rev,group:'2A',newGroup:true,name:'Pupil',withParent:true})
 assert.equal(enroll.status,200,JSON.stringify(enroll.data));s=enroll.data
 const invite=s.invites.find(x=>x.role==='Oyuncu')
 assert.equal((await school(a,'join',{code:invite.code,name:'Pupil'})).status,200)
 s=(await school(b,'read',{school:s.id})).data
 const assigned=await school(b,'assign',{school:s.id,rev:s.rev,task:'film-0',group:'2A',due:'2099-01-01'})
 assert.equal(assigned.status,200);s=assigned.data
 const job=s.assignments[0]
 const exercise=(await study({op:'startAssignment',school:s.id,assignment:job.id})).data
 assert.equal(exercise.cursor,0);assert.equal(exercise.assignment,true)
 const step=(await study({op:'move',attempt:exercise.attempt,cursor:0,move:'c4d6'})).data
 const finish=await study({op:'move',attempt:step.attempt,cursor:2,move:'d6b7'})
 assert.equal(finish.data.done,true);assert.equal(finish.data.next,null)
 const mastery=(await study({op:'catalog',kind:'lesson'})).data
 assert.equal(mastery.items.find(x=>x.id==='film-0').mastered,true)
 assert.equal((await school(b,'read',{school:s.id})).data.attempts[0].ok,true)
 assert.equal((await post('/api/pro/report',{scope:s.id},b)).data.students[0].summary.correct,1)

})
