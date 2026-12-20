import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {WebSocket} from 'ws'
import {launch} from './server.mjs'
import {fixtureMode} from './test-fixture.mjs'
import {controls,messages} from '../lib/play-rules.mjs'
const password='synthetic-play-test-2026!'
async function setup(t){
 const {server,state,sockets}=await launch()
 if(!server.listening)await once(server,'listening')
 t.after(()=>{for(const w of sockets.clients)w.terminate();server.close()})
 const root='http://127.0.0.1:'+server.address().port
 async function post(path,a,cookie=''){
  const r=await fetch(root+path,{method:'POST',headers:{origin:root,'Content-Type':'application/json',cookie},body:JSON.stringify(a)})
  return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]}
 }
 async function account(handle){
  const r=await post('/api/auth',{op:'register',handle,password});assert.equal(r.status,200,JSON.stringify(r.data))
  const id=(await state.stmt('SELECT id FROM accounts WHERE handle=?').get(handle)).id
  if(handle.startsWith('owner-'))await fixtureMode(state,id,'staff',true)
  if(handle.startsWith('parent-'))await fixtureMode(state,id,'parent')
  if(handle==='test-teacher')await fixtureMode(state,id,'staff')
  return {cookie:r.cookie,id,handle}
 }
 const play=(user,op,extra={})=>post('/api/play',{op,...extra},user?.cookie)
 const ok=async(user,op,extra={})=>{const r=await play(user,op,extra);assert.equal(r.status,200,JSON.stringify(r.data));return r.data}
 async function school(owner,students,guardian){
  let s=(await post('/api/school',{op:'create',name:'Test kulübü '+owner.handle,nick:'Yönetici'},owner.cookie)).data
  const id=s.id
  async function act(op,extra={},u=owner){
   const r=await post('/api/school',{op,school:id,rev:s.rev,...extra},u.cookie)
   assert.equal(r.status,200,JSON.stringify(r.data))
   s=(await post('/api/school',{op:'read',school:id},owner.cookie)).data
   return r.data
  }
  await act('group',{name:'2A'})
  await act('kid',{group:'2A',name:students.map((_,i)=>'Öğrenci '+(i+1)).join('\n')})
  for(let i=0;i<students.length;i++){
   let d=await act('invite',{role:'Oyuncu',kid:s.kids[i].id});const code=d.invites.find(x=>x.kid===s.kids[i].id&&x.role==='Oyuncu').code
   await act('join',{code,name:'Oyuncu '+i},students[i])
  }
  if(guardian){
   let d=await act('invite',{role:'Veli',kid:s.kids[0].id})
   await act('join',{code:d.invites.find(x=>x.role==='Veli').code,name:'Veli'},guardian)
  }
  return {id,act,students:s.kids}
 }
 return {root,state,post,account,play,ok,school}
}
test('Independent friend matches, websocket refresh, legal moves, private identities, messages, history and block',{timeout:15000},async t=>{
 const {root,state,account,play,ok,school}=await setup(t)
 const [owner,a,b,out]=[await account('owner-one'),await account('player-one'),await account('player-two'),await account('outsider')]
 await school(owner,[a,b])
 assert.equal((await play(null,'lobby')).status,401)
 const p=(await ok(a,'lobby')).me,q=(await ok(b,'lobby')).me
 await ok(out,'lobby')
 assert.equal((await play(out,'friendRequest',{code:p.code})).status,400)
 assert.equal((await play(a,'friendRequest',{code:'bad'})).status,400)
 await ok(a,'friendRequest',{code:q.code})
 const pending=(await ok(b,'lobby')).friends[0]
 assert.equal(pending.status,'received');assert.equal(pending.id,p.id);assert.ok(!('code'in pending))
 assert.equal((await play(a,'friendAccept',{person:q.id})).status,400)
 await ok(b,'friendAccept',{person:p.id})
 assert.equal((await ok(a,'lobby')).friends[0].status,'friend')
 await ok(a,'challenge',{person:q.id,control:'free'})
 let invitation=(await ok(b,'lobby')).invites[0];assert.equal(invitation.incoming,true)
 assert.equal((await play(out,'accept',{id:invitation.id})).status,400)
 const ws=new WebSocket(root.replace('http','ws')+'/play-live',{origin:root,headers:{Cookie:a.cookie}})
 const initialNotice=once(ws,'message');await once(ws,'open');await initialNotice
 const notice=once(ws,'message')
 const started=await ok(b,'accept',{id:invitation.id});assert.ok(started.game);assert.equal(String((await notice)[0]),'refresh')
 const ga=(await ok(a,'game',{game:started.game})).game
 assert.equal(ga.rated,false);assert.equal(ga.time,null)
 assert.ok(!JSON.stringify(ga).includes(a.id));assert.ok(!JSON.stringify(ga).includes(b.id));assert.ok(!JSON.stringify(ga).includes(a.handle));assert.ok(!JSON.stringify(ga).includes(q.code))
 assert.equal((await play(out,'game',{game:ga.id})).status,400)
 const [white,black]=ga.side==='w'?[a,b]:[b,a]
 assert.equal((await play(black,'move',{game:ga.id,ply:0,from:'e7',to:'e5'})).status,400)
 assert.equal((await play(white,'move',{game:ga.id,ply:0,from:'e2',to:'e5'})).status,400)
 assert.equal((await play(white,'message',{game:ga.id,message:'not approved'})).status,400)
 await ok(white,'message',{game:ga.id,message:messages[0]})
 assert.equal((await play(white,'message',{game:ga.id,message:messages[1]})).status,400)
 assert.equal((await ok(black,'game',{game:ga.id})).game.messages[0].side,'theirs')
 // Fool's mate, server determines the result without client input.
 const moves=[['f2','f3'],['e7','e5'],['g2','g4'],['d8','h4']]
 for(let i=0;i<moves.length;i++){let [from,to]=moves[i];const r=await ok(i%2?black:white,'move',{game:ga.id,ply:i,from,to});assert.equal(r.game.moves.length,i+1)}
 const finished=(await ok(a,'game',{game:ga.id})).game
 assert.equal(finished.result,'0-1');assert.equal(finished.reason,'Mat')
 const l=await ok(b,'lobby');assert.equal(l.active,null);assert.equal(l.history[0].id,ga.id);assert.equal(l.me.games,0)
 await ok(a,'rematch',{game:ga.id,control:'blitz'})
 invitation=(await ok(b,'lobby')).invites[0];assert.equal(invitation.control,'blitz')
 const second=(await ok(b,'accept',{id:invitation.id})).game
 await ok(a,'draw',{game:second})
 assert.equal((await play(a,'drawAccept',{game:second})).status,400)
 assert.equal((await ok(b,'drawAccept',{game:second})).game.result,'½')
 await ok(a,'block',{person:q.id})
 assert.equal((await play(b,'rematch',{game:second,control:'rapid'})).status,400)
 assert.equal((await ok(a,'blocks')).rows[0].id,q.id)
 await ok(a,'unblock',{person:q.id})
 assert.equal((await ok(a,'blocks')).rows.length,0)
 ws.close()
})
test('Rated quick matching, one active game, authoritative clock, leaderboard and guardian/school scope',{timeout:15000},async t=>{
 const {account,school,play,ok,state}=await setup(t)
 const [owner,a,b,parent,other,teacher]=[await account('owner-two'),await account('student-a'),await account('student-b'),await account('parent-one'),await account('individual'),await account('test-teacher')]
 const cls=await school(owner,[a,b],parent)
 const teacherInvite=await cls.act('invite',{role:'Öğretmen'})
 await cls.act('join',{code:teacherInvite.invites.find(x=>x.role==='Öğretmen').code,name:'Öğretmen'},teacher)
 assert.equal((await ok(teacher,'lobby')).rules[0].group,'2A')
 await ok(teacher,'schoolPolicy',{school:cls.id,group:'2A',enabled:false,cross:false})
 assert.equal((await ok(a,'lobby')).me.effective.enabled,false)
 assert.equal((await play(teacher,'schoolPolicy',{school:cls.id,group:'2A',enabled:true,cross:true})).status,400)
 await ok(teacher,'schoolPolicy',{school:cls.id,group:'2A',enabled:true,cross:false})
 const pa=(await ok(a,'lobby')).me,pb=(await ok(b,'lobby')).me,po=(await ok(other,'lobby')).me
 assert.equal(controls.length,6)
 assert.equal((await play(a,'queue',{control:'free',rated:true})).status,400)
 const first=await ok(a,'queue',{control:'rapid',rated:true});assert.equal(first.waiting,true)
 const second=await ok(b,'queue',{control:'rapid',rated:true});const id=second.game;assert.ok(id)
 assert.equal((await play(a,'queue',{control:'rapid',rated:true})).status,400)
 let game=(await ok(a,'game',{game:id})).game
 assert.deepEqual(game.time,[600000,600000]);assert.equal(game.rated,true)
 const [white,black]=game.side==='w'?[a,b]:[b,a]
 const r1=await ok(white,'move',{game:id,ply:0,from:'e2',to:'e4'})
 assert.ok(r1.game.time[0]>590000)
 const r2=await Promise.all([play(black,'move',{game:id,ply:1,from:'e7',to:'e5'}),play(black,'move',{game:id,ply:1,from:'d7',to:'d5'})])
 assert.equal(r2.filter(x=>x.status===200).length,1)
 const done=(await ok(black,'resign',{game:id})).game
 assert.equal(done.result,'1-0');assert.ok(done.ratingChange[0]>0&&done.ratingChange[1]<0)
 await ok(black,'resign',{game:id})
 assert.equal((await ok(white,'lobby')).me.games,1)
 assert.equal((await ok(white,'leaderboard',{kind:'class'})).rows.length,2)
 assert.equal((await ok(other,'leaderboard',{kind:'school'})).rows.length,0)
 assert.equal((await play(other,'leaderboard',{kind:'global'})).status,400)
 // Test clock adjudication by moving the persisted clock into the past (not by client time).
 await ok(a,'queue',{control:'bullet',rated:false})
 const timed=(await ok(b,'queue',{control:'bullet',rated:false})).game
 let raw=await state.stmt('SELECT data FROM play_games WHERE id=?').get(timed)
 game=JSON.parse(raw.data);game.since=Date.now()-61000
 await state.stmt('UPDATE play_games SET data=?,deadline=? WHERE id=?').run(JSON.stringify(game),Date.now()-1000,timed)
 const ended=(await ok(a,'game',{game:timed})).game;assert.equal(ended.result,'0-1');assert.equal(ended.reason,'Süre doldu')
 // A linked student's cross-school consent is insufficient without school and guardian permission.
 assert.equal((await play(a,'settings',{enabled:true,cross:true,adultConfirmed:false})).status,400)
 await ok(a,'settings',{enabled:true,cross:true,adultConfirmed:true})
 await ok(other,'settings',{enabled:true,cross:true,adultConfirmed:true})
 assert.equal((await ok(a,'lobby')).me.effective.cross,false)
 assert.equal((await play(a,'friendRequest',{code:po.code})).status,400)
 await ok(owner,'schoolPolicy',{school:cls.id,enabled:true,cross:true})
 assert.equal((await ok(a,'lobby')).me.effective.cross,false)
 assert.equal((await play(other,'schoolPolicy',{school:cls.id,enabled:true,cross:true})).status,400)
 await ok(parent,'schoolPolicy',{school:cls.id,enabled:true,cross:true})
 assert.equal((await ok(a,'lobby')).me.effective.cross,true)
 await ok(a,'friendRequest',{code:po.code})
 await ok(other,'friendAccept',{person:pa.id})
 await ok(a,'challenge',{person:po.id,control:'blitz'})
 const req=(await ok(other,'lobby')).invites[0]
 await ok(parent,'schoolPolicy',{school:cls.id,enabled:false,cross:false})
 assert.equal((await play(other,'accept',{id:req.id})).status,400)
 assert.equal((await play(a,'queue',{control:'rapid',rated:false})).status,400)
 await ok(parent,'schoolPolicy',{school:cls.id,enabled:true,cross:false})
 assert.equal((await ok(a,'lobby')).me.effective.enabled,true)
 assert.equal((await ok(a,'lobby')).me.effective.cross,false)
})
