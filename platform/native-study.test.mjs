import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {launch} from './server.mjs'
import {fixtureMode} from './test-fixture.mjs'
test('native student study: authenticated catalog, legal moves, no duplicate completion and shared progress',async t=>{
 const {server,state,sockets}=await launch()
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
 const catalog=await study({op:'catalog',kind:'lesson'});assert.ok(catalog.data.total>=100);assert.equal(catalog.data.items.length,40);assert.equal(catalog.data.items[0].line,undefined)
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
 assert.equal((await study({op:'move',attempt:first.attempt,cursor:2,move:'d6b7'})).data.done,true)
 const report=await post('/api/pro/report',{scope:'personal'},a)
 assert.equal(report.data.summary.attempts,1);assert.equal(report.data.summary.correct,0)
 const id=(await state.stmt('SELECT id FROM accounts WHERE handle=?').get('native-student-b')).id
 await fixtureMode(state,id,'staff')
 assert.equal((await study({op:'catalog'},b)).status,403)
})
