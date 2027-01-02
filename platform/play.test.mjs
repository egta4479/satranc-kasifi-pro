import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {WebSocket} from 'ws'
import {launch} from './server.mjs'
import {fixtureMode} from './test-fixture.mjs'
import {controls,messages} from '../lib/play-rules.mjs'
const password='synthetic-play-test-2026!'
async function setup(t){
 const {server,state,sockets}=await launch({authTest:true})
 if(!server.listening)await once(server,'listening')
 t.after(()=>{for(const w of sockets.clients)w.terminate();server.close()})
 const root='http://127.0.0.1:'+server.address().port
 async function post(path,a,cookie=''){
  const r=await fetch(root+path,{method:'POST',headers:{origin:root,'Content-Type':'application/json',cookie},body:JSON.stringify(a)})
  return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]}
 }
 async function account(handle,showUsername){
  const r=await post('/api/auth',{op:'register',handle,password,showUsername});assert.equal(r.status,200,JSON.stringify(r.data))
  const id=(await state.stmt('SELECT id FROM accounts WHERE handle=?').get(handle)).id
  if(handle.startsWith('owner-'))await fixtureMode(state,id,'staff',true)
  if(handle.startsWith('parent-'))await fixtureMode(state,id,'parent')
  if(handle==='test-teacher')await fixtureMode(state,id,'staff')
  return {cookie:r.cookie,id,handle}
 }
 const play=(user,op,extra={})=>post('/api/play',{op,...extra},user?.cookie)
 const legacyLink=async(user,school,kid)=>state.stmt('INSERT INTO members(school,k,data) VALUES(?,?,?)').run(school,user.id,JSON.stringify({uid:user.id,id:crypto.randomUUID(),role:'Veli',name:'Eski veli',kid}))
 const legacyPolicy=async(user,op,extra)=>{const m=JSON.parse((await state.stmt('SELECT data FROM members WHERE school=? AND k=?').get(extra.school,user.id)).data);if(op==='schoolPolicy')return state.stmt('INSERT INTO play_guardian VALUES(?,?,?,?,?) ON CONFLICT(school,kid,guardian) DO UPDATE SET enabled=excluded.enabled,cross_school=excluded.cross_school').run(extra.school,m.kid,user.id,Number(extra.enabled),Number(extra.cross));const scope='kid:'+m.kid;const old=JSON.parse((await state.stmt('SELECT data FROM chat_policies WHERE school=? AND owner=? AND scope=?').get(extra.school,user.id,scope))?.data||'{}');return state.stmt('INSERT INTO chat_policies VALUES(?,?,?,?) ON CONFLICT(school,owner,scope) DO UPDATE SET data=excluded.data').run(extra.school,user.id,scope,JSON.stringify({...old,...extra.channels,...(extra.directMedia===undefined?{}:{directMedia:extra.directMedia})}))}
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
   await legacyLink(guardian,id,s.kids[0].id)
  }
  return {id,act,students:s.kids}
 }
 return {root,state,post,account,play,ok,school,legacyLink,legacyPolicy}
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
 assert.ok(!JSON.stringify(ga).includes(a.id));assert.ok(!JSON.stringify(ga).includes(b.id));assert.ok([ga.white.alias,ga.black.alias].includes(a.handle));assert.ok(!('handle' in ga.white));assert.ok(!('username' in ga.white));assert.ok(!JSON.stringify(ga).includes(q.code))
 assert.equal((await play(out,'game',{game:ga.id})).status,400)
 const [white,black]=ga.side==='w'?[a,b]:[b,a]
 const whiteBoard=(await ok(white,'game',{game:ga.id})).game;assert.ok(whiteBoard.fen.startsWith('rnbqkbnr/'));assert.ok(whiteBoard.legalMoves.includes('e2e4'));assert.equal((await ok(black,'game',{game:ga.id})).game.legalMoves.length,0)
 assert.equal((await play(black,'move',{game:ga.id,ply:0,from:'e7',to:'e5'})).status,400)
 assert.equal((await play(white,'move',{game:ga.id,ply:0,from:'e2',to:'e5'})).status,400)
 assert.equal((await play(white,'message',{game:ga.id,message:'not approved'})).status,400)
 assert.equal((await ok(white,'game',{game:ga.id})).game.communication.allowed.text,true)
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
 const {account,school,play,ok,state,legacyLink,legacyPolicy}=await setup(t)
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
 assert.equal(game.communication.allowed.text,true)
 assert.equal(game.communication.allowed.voice,false)
 assert.deepEqual(game.communication.allowed.media,{audio:true,video:true})
 await ok(a,'chatSend',{game:id,kind:'text',text:'İyi maçlar!'})
 assert.equal((await ok(b,'game',{game:id})).game.communication.messages.at(-1).text,'İyi maçlar!')
 const allowed={text:true,voice:true,audio:true,video:true}
 await legacyPolicy(parent,'chatPolicy',{school:cls.id,channels:{...allowed,text:false,video:false}})
 assert.equal((await ok(b,'game',{game:id})).game.communication.allowed.media.video,false)
 assert.equal((await ok(b,'game',{game:id})).game.communication.allowed.text,false)
 assert.equal((await play(b,'chatSend',{game:id,kind:'text',text:'Engelli mesaj'})).status,400)
 await legacyPolicy(parent,'chatPolicy',{school:cls.id,channels:allowed})
 await ok(teacher,'chatPolicy',{school:cls.id,group:'2A',channels:{...allowed,text:false,audio:false}})
 assert.equal((await ok(a,'game',{game:id})).game.communication.allowed.media.audio,false)
 assert.equal((await ok(a,'game',{game:id})).game.communication.allowed.text,false)
 await ok(teacher,'chatPolicy',{school:cls.id,group:'2A',channels:allowed})
 await ok(owner,'chatPolicy',{school:cls.id,channels:{...allowed,text:false,audio:false,video:false}})
 assert.deepEqual((await ok(b,'game',{game:id})).game.communication.allowed.media,{audio:false,video:false})
 assert.equal((await ok(b,'game',{game:id})).game.communication.allowed.text,false)
 await ok(owner,'chatPolicy',{school:cls.id,channels:allowed})
 assert.equal((await ok(b,'game',{game:id})).game.communication.allowed.text,true)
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
 // A linked student needs school permission, but no new guardian grant.
 assert.equal((await play(a,'settings',{enabled:true,cross:true,adultConfirmed:false})).status,400)
 await ok(a,'settings',{enabled:true,cross:true,adultConfirmed:true})
 await ok(other,'settings',{enabled:true,cross:true,adultConfirmed:true})
 assert.equal((await ok(a,'lobby')).me.effective.cross,false)
 assert.equal((await play(a,'friendRequest',{code:po.code})).status,400)
 await ok(owner,'schoolPolicy',{school:cls.id,enabled:true,cross:true})
 assert.equal((await ok(a,'lobby')).me.effective.cross,true)
 assert.equal((await play(other,'schoolPolicy',{school:cls.id,enabled:true,cross:true})).status,400)
 await legacyPolicy(parent,'schoolPolicy',{school:cls.id,enabled:true,cross:true})
 assert.equal((await ok(a,'lobby')).me.effective.cross,true)
 await ok(a,'friendRequest',{code:po.code})
 await ok(other,'friendAccept',{person:pa.id})
 await ok(a,'challenge',{person:po.id,control:'blitz'})
 const req=(await ok(other,'lobby')).invites[0]
 await legacyPolicy(parent,'schoolPolicy',{school:cls.id,enabled:false,cross:false})
 assert.equal((await play(other,'accept',{id:req.id})).status,400)
 assert.equal((await play(a,'queue',{control:'rapid',rated:false})).status,400)
 await legacyPolicy(parent,'schoolPolicy',{school:cls.id,enabled:true,cross:false})
 assert.equal((await ok(a,'lobby')).me.effective.enabled,true)
 assert.equal((await ok(a,'lobby')).me.effective.cross,false)
 await legacyPolicy(parent,'schoolPolicy',{school:cls.id,enabled:true,cross:true})
 const crossGame=(await ok(other,'accept',{id:req.id})).game
 assert.equal((await ok(a,'game',{game:crossGame})).game.communication.allowed.text,true)
 await legacyPolicy(parent,'chatPolicy',{school:cls.id,channels:{text:true,voice:true,audio:true,video:false}})
 assert.equal((await ok(other,'game',{game:crossGame})).game.communication.allowed.media.video,false)
 await legacyPolicy(parent,'schoolPolicy',{school:cls.id,enabled:true,cross:false})
 assert.equal((await ok(other,'game',{game:crossGame})).game.communication.allowed.text,false)
})

test('Chat: default-on, explicit opt-outs, private text/voice, call signaling, reports and immediate revocation',{timeout:20000},async t=>{
 const original=[process.env.CHAT_TURN_URLS,process.env.CHAT_TURN_SECRET]
 process.env.CHAT_TURN_URLS='turn:relay.example.invalid:3478'
 process.env.CHAT_TURN_SECRET='synthetic-only-test-turn-secret-0123456789'
 t.after(()=>{for(const [i,k] of ['CHAT_TURN_URLS','CHAT_TURN_SECRET'].entries())if(original[i]===undefined)delete process.env[k];else process.env[k]=original[i]})
 const {account,school,play,ok,state,legacyLink,legacyPolicy}=await setup(t)
 const [owner,a,b,p1,p2,outsider]=[await account('owner-chat'),await account('student-chat-a'),await account('student-chat-b'),await account('parent-chat-a'),await account('parent-chat-b'),await account('chat-outsider')]
 const cls=await school(owner,[a,b],p1)
 await legacyLink(p2,cls.id,cls.students[1].id)
 const teacher=await account('test-teacher')
 const ti=await cls.act('invite',{role:'Öğretmen'})
 await cls.act('join',{code:ti.invites.find(i=>i.role==='Öğretmen').code,name:'Öğretmen'},teacher)
 const channels={text:true,voice:true,audio:true,video:true},none={text:false,voice:false,audio:false,video:false}
 assert.deepEqual((await ok(a,'lobby')).me.channels,channels)
 for(const u of [owner,teacher])assert.deepEqual((await ok(u,'lobby')).rules[0].channels,channels)
 const pa=(await ok(a,'lobby')).me,pb=(await ok(b,'lobby')).me
 await ok(a,'friendRequest',{code:pb.code});await ok(b,'friendAccept',{person:pa.id})
 await ok(a,'challenge',{person:pb.id,control:'free'})
 const game=(await ok(b,'accept',{id:(await ok(b,'lobby')).invites[0].id})).game
 const send=(u,op,extra={})=>play(u,op,{game,...extra})
 const good=async(u,op,extra={})=>{const r=await send(u,op,extra);assert.equal(r.status,200,JSON.stringify(r.data));return r.data}
 const view=async(u)=>(await good(u,'game')).game.communication
 for(const k of Object.keys(channels))assert.equal((await view(a)).allowed[k],true)
 await ok(owner,'chatPolicy',{school:cls.id,channels:none})
 assert.equal((await view(a)).allowed.preset,false)
 assert.equal((await send(a,'chatSend',{kind:'text',text:'Merhaba'})).status,400)
 assert.equal((await send(a,'chatCall',{kind:'video'})).status,400)
 assert.equal((await send(a,'chatSend',{kind:'emoji',text:'👍'})).status,400)
 assert.equal((await send(a,'message',{message:messages[0]})).status,400)
 await ok(a,'chatPrefs',{channels});assert.equal((await view(a)).allowed.text,false)
 await ok(owner,'chatPolicy',{school:cls.id,channels})
 await ok(teacher,'chatPolicy',{school:cls.id,group:'2A',channels:{...channels,video:false}})
 assert.equal((await view(a)).allowed.video,false);assert.equal((await view(a)).allowed.text,true)
 assert.equal((await play(teacher,'chatPolicy',{school:cls.id,group:'invalid',channels:none})).status,400)
 await ok(teacher,'chatPolicy',{school:cls.id,group:'2A',channels})
 await ok(b,'chatPrefs',{channels:none})
 assert.equal((await view(a)).allowed.text,false)
 assert.deepEqual((await ok(b,'lobby')).me.channels,none)
 await ok(b,'chatPrefs',{channels})
 assert.equal((await view(a)).allowed.video,true)
 assert.equal((await send(outsider,'chatSend',{kind:'emoji',text:'👍'})).status,400)
 await good(a,'chatSend',{kind:'emoji',text:'👍'})
 assert.equal((await view(b)).messages[0].text,'👍')
 assert.equal((await send(a,'chatSend',{kind:'emoji',text:'👏'})).status,400)
 assert.equal((await play(a,'chatPolicy',{school:cls.id,channels})).status,400)
 await ok(a,'chatPrefs',{channels});await ok(b,'chatPrefs',{channels})
 await legacyPolicy(p1,'chatPolicy',{school:cls.id,channels:{...channels,video:false}})
 assert.equal((await view(a)).allowed.video,false)
 await legacyPolicy(p2,'chatPolicy',{school:cls.id,channels})
 assert.equal((await view(a)).allowed.video,false)
 await legacyPolicy(p1,'chatPolicy',{school:cls.id,channels})
 assert.equal((await view(a)).allowed.video,true)
 assert.equal((await send(b,'chatSend',{kind:'text',text:'email test@example.com'})).status,400)
 for(const text of ['test@\nexample.com','www.\nexample.com','123\n4567','Merhaba\u0000','\n\r\n','x'.repeat(241)])assert.equal((await send(b,'chatSend',{kind:'text',text})).status,400)
 await good(b,'chatSend',{kind:'text',text:'Güzel bir oyun oldu!\r\n\r\nTekrar oynayalım.'})
 const msg=(await view(a)).messages.find(m=>m.kind==='text')
 assert.equal(msg.text,'Güzel bir oyun oldu!\n\nTekrar oynayalım.');assert.equal(msg.side,'theirs')
 await good(a,'chatReport',{messageId:msg.id,reason:'Uygunsuz mesaj'})
 assert.equal((await play(a,'chatReports',{school:cls.id})).status,400)
 assert.equal((await ok(owner,'chatReports',{school:cls.id})).rows[0].excerpt,msg.text)
 const report=(await ok(owner,'chatReports',{school:cls.id})).rows[0]
 assert.equal(report.status,'new')
 assert.equal((await play(a,'chatModerate',{school:cls.id,id:report.id,action:'hold24'})).status,400)
 await ok(owner,'chatModerate',{school:cls.id,id:report.id,action:'hold24'})
 assert.equal((await view(b)).allowed.text,false)
 assert.equal((await view(a)).allowed.video,false)
 assert.equal((await ok(owner,'chatReports',{school:cls.id})).rows[0].status,'reviewed')
 await ok(owner,'chatModerate',{school:cls.id,id:report.id,action:'release'})
 assert.equal((await view(a)).allowed.video,true)
 const emergency=process.env.COMMUNICATION_PAUSED
 process.env.COMMUNICATION_PAUSED='1'
 try{assert.equal((await view(a)).allowed.text,false);assert.equal((await send(a,'chatCall',{kind:'video'})).status,400)}finally{if(emergency===undefined)delete process.env.COMMUNICATION_PAUSED;else process.env.COMMUNICATION_PAUSED=emergency}

 // Use a container-header fixture for transport validation; this is not a codec decoding test.
 await state.stmt('UPDATE chat_messages SET stamp=stamp-11000 WHERE game=?').run(game)
 assert.equal((await send(a,'chatSend',{kind:'voice',mime:'audio/webm',audio:Buffer.alloc(32).toString('base64')})).status,400)
 const clip=Buffer.concat([Buffer.from([0x1a,0x45,0xdf,0xa3]),Buffer.alloc(24)]).toString('base64')
 await good(a,'chatSend',{kind:'voice',mime:'audio/webm',audio:clip})
 const m=(await view(b)).messages.find(m=>m.kind==='voice')
 assert.ok(m.id);assert.ok(!m.audio)
 assert.equal((await good(b,'chatVoice',{id:m.id})).audio,clip)
 assert.equal((await send(outsider,'chatVoice',{id:m.id})).status,400)
 await good(a,'chatCall',{kind:'video'})
 let call=(await view(b)).call;assert.equal(call.caller,'theirs');assert.equal(call.status,'ringing')
 assert.equal((await send(a,'chatAccept',{call:call.id})).status,400)
 assert.equal((await send(b,'chatRTC',{call:call.id})).status,400)
 await good(b,'chatAccept',{call:call.id})
 const ice=await good(a,'chatRTC',{call:call.id})
 assert.equal(ice.iceTransportPolicy,'relay');assert.equal(ice.iceServers[0].urls[0],process.env.CHAT_TURN_URLS);assert.ok(ice.iceServers[0].credential);assert.ok(!JSON.stringify(ice).includes(process.env.CHAT_TURN_SECRET))
 const sdp='v=0\r\na=candidate:1 1 udp 100 203.0.113.1 1234 typ relay\r\n'
 assert.equal((await send(a,'chatSDP',{call:call.id,type:'offer',sdp:sdp.replace('typ relay','typ host')})).status,400)
 await good(a,'chatSDP',{call:call.id,type:'offer',sdp})
 assert.equal((await view(b)).call.offer,sdp)
 await good(b,'chatSDP',{call:call.id,type:'answer',sdp})
 assert.equal((await view(a)).call.answer,sdp)
 await legacyPolicy(p2,'chatPolicy',{school:cls.id,channels:{...channels,video:false,voice:false,text:false}})
 // A legitimate school policy save revalidates existing calls against all stored restrictions.
 await ok(owner,'chatPolicy',{school:cls.id,channels})
 assert.equal(await state.stmt('SELECT game FROM chat_calls WHERE game=?').get(game),undefined)
 const revoked=await view(a);assert.equal(revoked.call,null);assert.equal(revoked.allowed.voice,false);assert.equal(revoked.allowed.text,false);assert.equal(revoked.messages.some(m=>m.kind==='voice'),false)
 assert.equal((await send(b,'chatVoice',{id:m.id})).status,400)
 assert.equal((await send(b,'chatSend',{kind:'emoji',text:'👍'})).status,400)
 assert.equal((await send(b,'message',{message:messages[0]})).status,400)
 assert.equal((await send(a,'chatRTC',{call:call.id})).status,400)
 await good(a,'chatCall',{kind:'audio'});call=(await view(b)).call;await good(b,'chatAccept',{call:call.id})
 await ok(b,'block',{person:pa.id})
 assert.equal((await view(a)).allowed.basic,false);assert.equal((await view(a)).call,null)
 await ok(a,'resign',{game})
 assert.equal(Number((await state.stmt('SELECT COUNT(*) AS n FROM chat_messages WHERE game=?').get(game)).n),0)
 assert.equal(Number((await state.stmt('SELECT COUNT(*) AS n FROM chat_calls WHERE game=?').get(game)).n),0)
})

test('Individual friends have default communication; TURN gating, platform moderation and rated calls',{timeout:20000},async t=>{
 const names=['CHAT_TURN_URLS','CHAT_TURN_SECRET','PRO_ADMIN_ACCOUNT_ID'],old=names.map(k=>process.env[k])
 t.after(()=>names.forEach((k,i)=>old[i]===undefined?delete process.env[k]:process.env[k]=old[i]))
 delete process.env.CHAT_TURN_URLS;delete process.env.CHAT_TURN_SECRET
 const {account,ok,play,state}=await setup(t)
 const a=await account('individual-a'),b=await account('individual-b'),op=await account('owner-platform'),outsider=await account('individual-c')
 process.env.PRO_ADMIN_ACCOUNT_ID=op.id
 for(const u of [a,b,outsider])await ok(u,'settings',{enabled:true,cross:true,adultConfirmed:true})
 const pa=(await ok(a,'lobby')).me,pb=(await ok(b,'lobby')).me
 await ok(a,'friendRequest',{code:pb.code});await ok(b,'friendAccept',{person:pa.id})
 await ok(a,'challenge',{person:pb.id,control:'free'})
 const game=(await ok(b,'accept',{id:(await ok(b,'lobby')).invites[0].id})).game
 const view=async(u)=>(await ok(u,'game',{game})).game.communication
 let v=await view(a);assert.equal(v.allowed.text,true);assert.equal(v.allowed.voice,true);assert.equal(v.allowed.media.video,true);assert.equal(v.allowed.video,false);assert.equal(v.relay,false)
 assert.equal((await play(a,'chatCall',{game,kind:'video'})).status,400)
 await ok(a,'chatSend',{game,kind:'text',text:'Merhaba!'})
 process.env.CHAT_TURN_URLS='turn:relay.example.invalid:3478';process.env.CHAT_TURN_SECRET='synthetic-test-secret-only-used-for-signaling'
 v=await view(b);assert.equal(v.allowed.video,true);assert.equal(v.allowed.audio,true);assert.equal(v.relay,true)
 assert.equal((await play(outsider,'chatCall',{game,kind:'video'})).status,400)
 await ok(a,'chatCall',{game,kind:'video'})
 const call=(await view(b)).call
 assert.equal((await play(a,'chatRTC',{game,call:call.id})).status,400)
 await ok(b,'chatAccept',{game,call:call.id})
 assert.equal((await ok(a,'chatReport',{game,reason:'Rahatsız etme'})).destination,'platform')
 assert.equal((await play(a,'chatReports',{school:null})).status,400)
 const report=(await ok(op,'chatReports',{school:null})).rows[0]
 assert.equal((await play(a,'chatModerate',{school:null,id:report.id,action:'hold24'})).status,400)
 await ok(op,'chatModerate',{school:null,id:report.id,action:'hold24'})
 assert.equal((await view(b)).allowed.video,false)
 assert.equal((await state.stmt('SELECT game FROM chat_calls WHERE game=?').get(game)),undefined)
 await ok(op,'chatModerate',{school:null,id:report.id,action:'release'})
 assert.equal((await view(a)).allowed.video,true)
 await ok(b,'chatPrefs',{channels:{text:true,voice:true,audio:true,video:false}})
 assert.equal((await view(a)).allowed.video,false)
 assert.equal((await view(a)).allowed.audio,true)
 await ok(b,'chatPrefs',{channels:{text:true,voice:true,audio:true,video:true}})
 await ok(b,'resign',{game})
 await ok(a,'queue',{control:'rapid',rated:true})
 const rated=(await ok(b,'queue',{control:'rapid',rated:true})).game
 assert.ok(rated)
 assert.equal((await ok(a,'game',{game:rated})).game.communication.allowed.video,true)
 await ok(a,'chatCall',{game:rated,kind:'video'})
 const rankedCall=(await ok(b,'game',{game:rated})).game.communication.call
 assert.equal(rankedCall.status,'ringing')
 await ok(b,'chatEnd',{game:rated,call:rankedCall.id})
})

test('Quick matches without friendship open text and live calls by default; honor opt-outs, consent and cooldown',{timeout:15000},async t=>{
 const names=['CHAT_TURN_URLS','CHAT_TURN_SECRET'],original=names.map(k=>process.env[k])
 t.after(()=>names.forEach((k,i)=>original[i]===undefined?delete process.env[k]:process.env[k]=original[i]))
 const {account,ok,play,state}=await setup(t)
 const [a,b,out]=[await account('quick-chat-a'),await account('quick-chat-b'),await account('quick-chat-c')]
 for(const u of [a,b,out])await ok(u,'settings',{enabled:true,cross:true,adultConfirmed:true})
 for(const rated of [false,true]){
  await ok(a,'queue',{control:'rapid',rated})
  const game=(await ok(b,'queue',{control:'rapid',rated})).game
  assert.ok(game)
  const view=async u=>(await ok(u,'game',{game})).game.communication
  delete process.env.CHAT_TURN_URLS;delete process.env.CHAT_TURN_SECRET
  for(const u of [a,b]){
   const r=(await view(u)).allowed
   assert.equal(r.text,true);assert.equal(r.preset,true);assert.equal(r.voice,false)
   assert.deepEqual(r.media,{audio:true,video:true})
   assert.equal(r.audio,false);assert.equal(r.video,false)
  }
  assert.equal((await play(a,'chatCall',{game,kind:'video'})).status,400)
  process.env.CHAT_TURN_URLS='turn:relay.example.invalid:3478'
  process.env.CHAT_TURN_SECRET='synthetic-test-secret-only-used-for-signaling'
  assert.equal((await view(a)).allowed.audio,true);assert.equal((await view(b)).allowed.video,true)
  await ok(a,'chatCall',{game,kind:'audio'})
  let call=(await view(b)).call
  assert.equal(call.status,'ringing')
  assert.equal((await play(a,'chatRTC',{game,call:call.id})).status,400)
  assert.equal((await play(out,'chatAccept',{game,call:call.id})).status,400)
  await ok(b,'chatEnd',{game,call:call.id})
  assert.equal((await play(a,'chatCall',{game,kind:'audio'})).status,400)
  await ok(b,'chatCall',{game,kind:'video'})
  call=(await view(a)).call
  await ok(a,'chatAccept',{game,call:call.id})
  assert.equal((await ok(a,'chatRTC',{game,call:call.id})).iceTransportPolicy,'relay')
  await ok(a,'chatPrefs',{channels:{text:true,voice:true,audio:true,video:false}})
  assert.equal((await view(b)).allowed.video,false);assert.equal((await view(b)).call,null)
  assert.equal((await play(b,'chatCall',{game,kind:'video'})).status,400)
  await ok(a,'chatPrefs',{channels:{text:true,voice:true,audio:true,video:true}})
  await ok(a,'chatSend',{game,kind:'text',text:'Merhaba!'})
  assert.equal((await view(b)).messages.at(-1).text,'Merhaba!')
  assert.equal((await play(out,'chatSend',{game,kind:'text',text:'Yetkisiz'})).status,400)
  assert.equal((await play(b,'chatSend',{game,kind:'text',text:'test@example.com'})).status,400)
  const channels={text:false,voice:true,audio:true,video:true}
  await ok(b,'chatPrefs',{channels})
  assert.equal((await view(a)).allowed.text,false)
  assert.equal((await view(a)).messages.length,0)
  assert.equal((await play(a,'chatSend',{game,kind:'text',text:'Engelli'})).status,400)
  await ok(b,'chatPrefs',{channels:{...channels,text:true}})
  await ok(b,'chatSend',{game,kind:'text',text:'İyi oyunlar!'})
  assert.equal((await view(a)).messages.at(-1).text,'İyi oyunlar!')
  assert.equal((await ok(a,'lobby')).friends.length,0)
  await ok(b,'resign',{game})
  assert.equal(Number((await state.stmt('SELECT COUNT(*) AS n FROM chat_messages WHERE game=?').get(game)).n),0)
  assert.equal(Number((await state.stmt('SELECT COUNT(*) AS n FROM chat_call_requests WHERE game=?').get(game)).n),0)
 }
})

test('Players can explicitly show their own username in matches and restore the private alias, including registration opt-in',async t=>{
 const {account,ok,play}=await setup(t)
 const a=await account('mavi.at',false),b=await account('yesil-fil',true),out=await account('other-private')
 const initial=(await ok(a,'lobby')).me
 assert.match(initial.alias,/^Kaşif /);assert.equal(initial.username,'mavi.at');assert.equal(initial.showUsername,false)
 assert.equal((await ok(b,'lobby')).me.alias,'yesil-fil')
 for(const u of [a,b])await ok(u,'settings',{enabled:true,cross:true,adultConfirmed:true})
 await ok(a,'queue',{control:'free',rated:false})
 const game=(await ok(b,'queue',{control:'free',rated:false})).game
 const view=async()=>{const g=(await ok(b,'game',{game})).game;return g.side==='w'?g.black:g.white}
 assert.equal((await view()).alias,initial.alias)
 await ok(a,'playerName',{show:true,account:b.id,username:'fake-name'})
 assert.equal((await view()).alias,'mavi.at')
 assert.equal((await ok(b,'lobby')).me.alias,'yesil-fil')
 assert.ok(!('username' in await view()));assert.ok(!('code' in await view()))
 await ok(a,'playerName',{show:false})
 assert.equal((await view()).alias,initial.alias)
 assert.equal((await ok(a,'lobby')).me.showUsername,false)
 assert.equal((await play(out,'playerName',{show:'yes'})).status,400)
 const numeric=await account('05001234567')
 assert.match((await ok(numeric,'lobby')).me.alias,/^Kaşif /)
 assert.equal((await play(numeric,'playerName',{show:true})).status,400)
})

test('Default username visibility migrates legacy accounts without changing explicit opt-outs',async t=>{
 const {account,ok,state}=await setup(t)
 const a=await account('legacy-player'),b=await account('new-player'),c=await account('hidden-player',false)
 assert.equal((await ok(b,'lobby')).me.alias,'new-player')
 assert.match((await ok(c,'lobby')).me.alias,/^Kaşif /)
 await ok(a,'lobby')
 const row=await state.stmt('SELECT data FROM play_profiles WHERE account=?').get(a.id)
 const data=JSON.parse(row.data);delete data.showUsername;delete data.privateAlias
 await state.stmt('UPDATE play_profiles SET alias=?,data=? WHERE account=?').run('Kaşif OLDTEST',JSON.stringify(data),a.id)
 const migrated=(await ok(a,'lobby')).me
 assert.equal(migrated.alias,'legacy-player');assert.equal(migrated.showUsername,true)
 await ok(a,'playerName',{show:false})
 assert.equal((await ok(a,'lobby')).me.alias,'Kaşif OLDTEST')
 assert.equal((await ok(a,'lobby')).me.showUsername,false)
})

test('New individual accounts can play known friends by default, not random strangers; denials persist',async t=>{
 const {account,play,ok}=await setup(t)
 const a=await account('known-friend-a'),b=await account('known-friend-b')
 const pa=(await ok(a,'lobby')).me,pb=(await ok(b,'lobby')).me
 assert.equal(pa.enabled,true);assert.equal(pa.effective.personalFriends,true);assert.equal(pa.effective.cross,false)
 assert.equal(pa.channels.text,true)
 assert.equal((await ok(a,'queue',{control:'rapid',rated:false})).waiting,true)
 assert.equal((await ok(b,'queue',{control:'rapid',rated:false})).waiting,true)
 await ok(a,'unqueue');await ok(b,'unqueue')
 await ok(a,'friendRequest',{code:pb.code})
 await ok(b,'friendAccept',{person:pa.id})
 await ok(a,'challenge',{person:pb.id,control:'free'})
 const invite=(await ok(b,'lobby')).invites[0]
 const game=(await ok(b,'accept',{id:invite.id})).game
 assert.equal((await ok(a,'game',{game})).game.communication.allowed.text,true)
 await ok(a,'chatSend',{game,kind:'text',text:'Merhaba!'})
 await ok(b,'settings',{enabled:true,cross:false,personalFriends:false})
 assert.equal((await ok(a,'game',{game})).game.communication.allowed.text,false)
 assert.equal((await ok(b,'lobby')).me.personalFriends,false)
 await ok(a,'resign',{game})
 assert.equal((await play(a,'challenge',{person:pb.id,control:'free'})).status,400)
})

test('Hybrid calls negotiate in the known working direction and retain legacy compatibility',{timeout:15000},async t=>{
 const names=['CHAT_TURN_URLS','CHAT_TURN_SECRET'],old=names.map(k=>process.env[k])
 t.after(()=>names.forEach((k,i)=>old[i]===undefined?delete process.env[k]:process.env[k]=old[i]))
 process.env.CHAT_TURN_URLS='turns:relay.example.invalid:5349?transport=tcp'
 process.env.CHAT_TURN_SECRET='synthetic-test-secret-only-used-for-signaling'
 const {account,ok,play}=await setup(t)
 const a=await account('hybrid-a'),b=await account('hybrid-b')
 for(const u of [a,b])await ok(u,'settings',{enabled:true,cross:true,adultConfirmed:true})
 const pa=(await ok(a,'lobby')).me,pb=(await ok(b,'lobby')).me
 await ok(a,'friendRequest',{code:pb.code});await ok(b,'friendAccept',{person:pa.id})
 await ok(a,'challenge',{person:pb.id,control:'free'})
 const game=(await ok(b,'accept',{id:(await ok(b,'lobby')).invites[0].id})).game
 const good=(u,op,extra={})=>ok(u,op,{game,...extra})
 const send=(u,op,extra={})=>play(u,op,{game,...extra})
 const view=async u=>(await good(u,'game')).game.communication
 let call
 const sdp='v=0\r\na=candidate:1 1 udp 100 203.0.113.1 1234 typ relay\r\n'
 // Caller identity remains stable while the negotiated offerer can be the accepting web client.
 for(const [callerClient,receiverClient,reverse,kind] of [
  ['android','web',true,'video'],['android','web',true,'audio'],['web','android',false,'video'],['android','android',false,'video'],['android',undefined,false,'video']
 ]){
  if(call)await good(a,'chatEnd',{call:call.id})
  await good(a,'chatCall',{kind,client:callerClient})
  call=(await view(b)).call
  assert.equal(call.caller,'theirs');assert.equal(call.status,'ringing')
  assert.equal((await send(a,'chatAccept',{call:call.id,client:'web'})).status,400)
  await good(b,'chatAccept',{call:call.id,client:receiverClient})
  assert.equal((await view(a)).call.caller,'mine')
  assert.equal((await view(b)).call.caller,'theirs')
  assert.equal((await view(a)).call.offerer,reverse?'theirs':'mine')
  assert.equal((await view(b)).call.offerer,reverse?'mine':'theirs')
  const offerer=reverse?b:a,answerer=reverse?a:b
  assert.equal((await send(answerer,'chatSDP',{call:call.id,type:'offer',sdp})).status,400)
  assert.equal((await send(offerer,'chatSDP',{call:call.id,type:'answer',sdp})).status,400)
  assert.equal((await send(answerer,'chatSDP',{call:call.id,type:'answer',sdp})).status,400)
  await good(offerer,'chatSDP',{call:call.id,type:'offer',sdp})
  assert.equal((await view(answerer)).call.offer,sdp)
  await good(answerer,'chatSDP',{call:call.id,type:'answer',sdp})
  assert.equal((await view(offerer)).call.answer,sdp)
 }
 await good(a,'chatEnd',{call:call.id})
 assert.equal((await view(b)).call,null)
})

test('Call device ownership isolates media signaling and automatic teardown',{timeout:15000},async t=>{
 const names=['CHAT_TURN_URLS','CHAT_TURN_SECRET'],old=names.map(k=>process.env[k])
 t.after(()=>names.forEach((k,i)=>old[i]===undefined?delete process.env[k]:process.env[k]=old[i]))
 process.env.CHAT_TURN_URLS='turns:relay.example.invalid:5349?transport=tcp'
 process.env.CHAT_TURN_SECRET='synthetic-test-secret-only-used-for-signaling'
 const {account,ok,play}=await setup(t)
 const a=await account('device-a'),b=await account('device-b')
 for(const u of [a,b])await ok(u,'settings',{enabled:true,cross:true,adultConfirmed:true})
 const pa=(await ok(a,'lobby')).me,pb=(await ok(b,'lobby')).me
 await ok(a,'friendRequest',{code:pb.code});await ok(b,'friendAccept',{person:pa.id})
 await ok(a,'challenge',{person:pb.id,control:'free'})
 const game=(await ok(b,'accept',{id:(await ok(b,'lobby')).invites[0].id})).game
 const good=(u,op,extra={})=>ok(u,op,{game,...extra})
 const send=(u,op,extra={})=>play(u,op,{game,...extra})
 const view=async u=>(await good(u,'game')).game.communication
 const deviceA='00000000-0000-4000-8000-000000000001',deviceB='00000000-0000-4000-8000-000000000002',passive='00000000-0000-4000-8000-000000000003'
 const result=await good(a,'chatCall',{kind:'video',client:'android',device:deviceA})
 const call=result.callId
 assert.equal((await view(b)).call.id,call)
 assert.equal((await good(b,'chatAccept',{call,client:'web',device:deviceB})).callId,call)
 const publicView=JSON.stringify(await view(a))
 assert.ok(!publicView.includes(deviceA)&&!publicView.includes(deviceB))
 assert.equal((await send(a,'chatRTC',{call,device:passive})).status,400)
 assert.equal((await send(b,'chatRTC',{call})).status,400)
 assert.equal((await good(a,'chatRTC',{call,device:deviceA})).iceTransportPolicy,'relay')
 assert.equal((await good(b,'chatRTC',{call,device:deviceB})).iceTransportPolicy,'relay')
 const sdp='v=0\r\na=candidate:1 1 udp 100 203.0.113.1 1234 typ relay\r\n'
 assert.equal((await send(b,'chatSDP',{call,device:passive,type:'offer',sdp})).status,400)
 await good(a,'chatEnd',{call,device:passive,automatic:true})
 await good(b,'chatEnd',{call,automatic:true})
 assert.equal((await view(a)).call.id,call)
 await good(b,'chatSDP',{call,device:deviceB,type:'offer',sdp})
 await good(a,'chatSDP',{call,device:deviceA,type:'answer',sdp})
 await good(a,'chatEnd',{call,device:deviceA,automatic:true})
 assert.equal((await view(b)).call,null)
 const second=(await good(a,'chatCall',{kind:'audio',device:deviceA})).callId
 // Explicit user hang-up is still allowed from another signed-in device.
 await good(a,'chatEnd',{call:second,device:passive})
 assert.equal((await view(b)).call,null)
})

test('Hybrid ICE defaults on for individual friends and two compatible clients',{timeout:15000},async t=>{
 const keys=['CHAT_TURN_URLS','CHAT_TURN_SECRET','CHAT_STUN_URLS'],old=keys.map(k=>process.env[k])
 t.after(()=>keys.forEach((k,i)=>old[i]===undefined?delete process.env[k]:process.env[k]=old[i]))
 process.env.CHAT_TURN_URLS='turns:relay.example.invalid:5349?transport=tcp'
 process.env.CHAT_TURN_SECRET='synthetic-test-secret-only-used-for-signaling'
 process.env.CHAT_STUN_URLS='stun:stun.example.invalid:3478'
 const {account,ok,play}=await setup(t)
 const a=await account('direct-individual-a'),b=await account('direct-individual-b')
 const pa=(await ok(a,'lobby')).me,pb=(await ok(b,'lobby')).me
 await ok(a,'friendRequest',{code:pb.code});await ok(b,'friendAccept',{person:pa.id})
 await ok(a,'challenge',{person:pb.id,control:'free'})
 const game=(await ok(b,'accept',{id:(await ok(b,'lobby')).invites[0].id})).game
 const send=(u,op,extra={})=>play(u,op,{game,...extra}),good=(u,op,extra={})=>ok(u,op,{game,...extra})
 const view=async u=>(await good(u,'game')).game.communication
 const host='v=0\r\na=candidate:1 1 udp 100 203.0.113.1 1234 typ host\r\n'
 const relay=host.replace('typ host','typ relay')
 assert.equal(pa.directMedia,true)
 assert.equal(pb.directMedia,true)
 assert.equal((await view(a)).allowed.direct,true)
 delete process.env.CHAT_STUN_URLS
 assert.equal((await view(a)).allowed.direct,false)
 process.env.CHAT_STUN_URLS='stun:stun.example.invalid:3478'
 assert.equal((await view(a)).allowed.direct,true)
 // One old client must keep relay-only.
 let call=(await good(a,'chatCall',{kind:'video',client:'android',hybrid:true})).callId
 await good(b,'chatAccept',{call,client:'web'})
 assert.equal((await good(b,'chatRTC',{call})).iceTransportPolicy,'relay')
 assert.equal((await send(b,'chatSDP',{call,type:'offer',sdp:host})).status,400)
 await good(a,'chatEnd',{call})
 // Two new clients negotiate hybrid mode; either direct or relay SDP remains valid.
 call=(await good(a,'chatCall',{kind:'video',client:'android',hybrid:true})).callId
 await good(b,'chatAccept',{call,client:'web',hybrid:true})
 const rtc=await good(a,'chatRTC',{call})
 assert.equal(rtc.iceTransportPolicy,'all')
 assert.deepEqual(rtc.iceServers[0].urls,['stun:stun.example.invalid:3478'])
 assert.ok(rtc.iceServers[1].credential)
 assert.equal((await view(a)).call.mediaMode,'hybrid')
 await good(b,'chatSDP',{call,type:'offer',sdp:host})
 await good(a,'chatSDP',{call,type:'answer',sdp:relay})
 await ok(a,'chatPrefs',{channels:{text:true,voice:true,audio:true,video:true},directMedia:false})
 assert.equal((await view(b)).call,null)
 assert.equal((await view(b)).allowed.direct,false)
 call=(await good(a,'chatCall',{kind:'audio',client:'web',hybrid:true})).callId
 await good(b,'chatAccept',{call,client:'android',hybrid:true})
 assert.equal((await good(a,'chatRTC',{call})).iceTransportPolicy,'relay')
 assert.equal((await send(a,'chatSDP',{call,type:'offer',sdp:host.trim()+' typ relay\r\n'})).status,400)
 await good(a,'chatEnd',{call})
 await ok(a,'chatPrefs',{channels:{text:true,voice:true,audio:true,video:true}})
 assert.equal((await view(b)).allowed.direct,false)
 await ok(a,'chatPrefs',{channels:{text:true,voice:true,audio:true,video:true},directMedia:true})
 assert.equal((await view(b)).allowed.direct,true)
})
test('School hybrid calls default on; school, guardian and teacher denials take precedence',{timeout:20000},async t=>{
 const keys=['CHAT_TURN_URLS','CHAT_TURN_SECRET','CHAT_STUN_URLS'],old=keys.map(k=>process.env[k])
 t.after(()=>keys.forEach((k,i)=>old[i]===undefined?delete process.env[k]:process.env[k]=old[i]))
 process.env.CHAT_TURN_URLS='turns:relay.example.invalid:5349?transport=tcp'
 process.env.CHAT_TURN_SECRET='synthetic-test-secret-only-used-for-signaling'
 process.env.CHAT_STUN_URLS='stun:stun.example.invalid:3478'
 const {account,school,ok,legacyLink,legacyPolicy}=await setup(t)
 const owner=await account('owner-hybrid'),a=await account('hybrid-school-a'),b=await account('hybrid-school-b'),p1=await account('parent-hybrid-a'),p2=await account('parent-hybrid-b'),teacher=await account('test-teacher')
 const cls=await school(owner,[a,b],p1)
 await legacyLink(p2,cls.id,cls.students[1].id)
 const ti=await cls.act('invite',{role:'Öğretmen'})
 await cls.act('join',{code:ti.invites.find(i=>i.role==='Öğretmen').code,name:'Öğretmen'},teacher)
 const pa=(await ok(a,'lobby')).me,pb=(await ok(b,'lobby')).me
 await ok(a,'friendRequest',{code:pb.code});await ok(b,'friendAccept',{person:pa.id})
 await ok(a,'challenge',{person:pb.id,control:'free'})
 const game=(await ok(b,'accept',{id:(await ok(b,'lobby')).invites[0].id})).game
 const view=async u=>(await ok(u,'game',{game})).game.communication
 const channels={text:true,voice:true,audio:true,video:true}
 assert.equal((await view(a)).allowed.direct,true)
 await ok(owner,'chatPolicy',{school:cls.id,channels,directMedia:false})
 assert.equal((await view(a)).allowed.direct,false)
 await ok(owner,'chatPolicy',{school:cls.id,channels})
 assert.equal((await view(a)).allowed.direct,false)
 await ok(owner,'chatPolicy',{school:cls.id,channels,directMedia:true})
 assert.equal((await view(a)).allowed.direct,true)
 const call=(await ok(a,'chatCall',{game,kind:'video',hybrid:true,client:'web'})).callId
 await ok(b,'chatAccept',{game,call,hybrid:true,client:'android'})
 assert.equal((await ok(a,'chatRTC',{game,call})).iceTransportPolicy,'all')
 await ok(teacher,'chatPolicy',{school:cls.id,group:'2A',channels,directMedia:false})
 assert.equal((await view(a)).call,null)
 assert.equal((await view(b)).allowed.direct,false)
 await ok(teacher,'chatPolicy',{school:cls.id,group:'2A',channels,directMedia:true})
 assert.equal((await view(b)).allowed.direct,true)
 await legacyPolicy(p2,'chatPolicy',{school:cls.id,channels}) // Legacy save must preserve direct permission.
 assert.equal((await view(b)).allowed.direct,true)
 await legacyPolicy(p2,'chatPolicy',{school:cls.id,channels,directMedia:false})
 assert.equal((await view(b)).allowed.direct,false)
 await legacyPolicy(p2,'chatPolicy',{school:cls.id,channels})
 assert.equal((await view(b)).allowed.direct,false)
 await legacyPolicy(p2,'chatPolicy',{school:cls.id,channels,directMedia:true})
 assert.equal((await view(b)).allowed.direct,true)
 await ok(a,'friendRemove',{person:pb.id})
 assert.equal((await view(b)).allowed.direct,false)
})

test('Both updated call devices can safely restart hybrid once in relay mode without ringing again',{timeout:15000},async t=>{
 const keys=['CHAT_TURN_URLS','CHAT_TURN_SECRET','CHAT_STUN_URLS'],old=keys.map(k=>process.env[k])
 t.after(()=>keys.forEach((k,i)=>old[i]===undefined?delete process.env[k]:process.env[k]=old[i]))
 process.env.CHAT_TURN_URLS='turns:relay.example.invalid:5349?transport=tcp'
 process.env.CHAT_TURN_SECRET='synthetic-test-secret-only-used-for-signaling'
 process.env.CHAT_STUN_URLS='stun:stun.example.invalid:3478'
 const {account,ok,play}=await setup(t)
 const a=await account('retry-a'),b=await account('retry-b')
 const pa=(await ok(a,'lobby')).me,pb=(await ok(b,'lobby')).me
 await ok(a,'friendRequest',{code:pb.code});await ok(b,'friendAccept',{person:pa.id})
 await ok(a,'challenge',{person:pb.id,control:'free'})
 const game=(await ok(b,'accept',{id:(await ok(b,'lobby')).invites[0].id})).game
 const da='11111111-1111-4111-8111-111111111111',db='22222222-2222-4222-8222-222222222222',passive='33333333-3333-4333-8333-333333333333'
 const send=(u,op,extra={})=>play(u,op,{game,device:u===a?da:db,...extra}),good=(u,op,extra={})=>ok(u,op,{game,device:u===a?da:db,...extra})
 const view=async u=>(await good(u,'game')).game.communication
 const host='v=0\r\na=candidate:1 1 udp 100 203.0.113.1 1234 typ host\r\n'
 const relay=host.replace('typ host','typ relay')
 const start=async retry=>{
  const call=(await good(a,'chatCall',{kind:'video',client:'android',hybrid:true,retry:true})).callId
  await good(b,'chatAccept',{call,client:'web',hybrid:true,retry})
  return call
 }
 let call=await start(false)
 assert.equal((await send(b,'chatRetry',{call,attempt:0,reason:'gather'})).status,400)
 await good(a,'chatEnd',{call})
 call=await start(true)
 assert.equal((await view(a)).call.attempt,0)
 assert.equal((await view(a)).call.offerer,'theirs')
 assert.equal((await good(b,'chatRTC',{call,attempt:0})).iceTransportPolicy,'all')
 await good(b,'chatSDP',{call,attempt:0,type:'offer',sdp:host})
 assert.equal((await send(a,'chatRetry',{call,device:passive,attempt:0,reason:'gather'})).status,400)
 assert.equal((await send(a,'chatRetry',{call,attempt:0,reason:'not-allowed'})).status,400)
 await good(a,'chatRetry',{call,attempt:0,reason:'connect'})
 await good(b,'chatRetry',{call,attempt:0,reason:'gather'}) // race: idempotent
 const v=(await view(a)).call
 assert.equal(v.id,call);assert.equal(v.status,'accepted');assert.equal(v.attempt,1)
 assert.equal(v.mediaMode,'relay');assert.equal(v.offer,undefined);assert.equal(v.answer,undefined)
 assert.equal(v.retryReason,'connect')
 assert.equal((await send(b,'chatRTC',{call,attempt:0})).status,400)
 assert.equal((await send(b,'chatSDP',{call,attempt:0,type:'offer',sdp:relay})).status,400)
 await good(a,'chatEnd',{call,attempt:0,automatic:true})
 assert.equal((await view(a)).call.id,call)
 assert.equal((await good(b,'chatRTC',{call,attempt:1})).iceTransportPolicy,'relay')
 assert.equal((await send(b,'chatSDP',{call,attempt:1,type:'offer',sdp:host})).status,400)
 await good(b,'chatSDP',{call,attempt:1,type:'offer',sdp:relay})
 await good(a,'chatSDP',{call,attempt:1,type:'answer',sdp:relay})
 assert.equal((await send(a,'chatRetry',{call,attempt:1,reason:'connect'})).status,400)
 await good(a,'chatEnd',{call,attempt:1,automatic:true})
 assert.equal((await view(a)).call,null)
})

test('Trickle ICE exchanges candidates incrementally for current call devices; legacy and relay fallback stay full SDP',{timeout:15000},async t=>{
 const keys=['CHAT_TURN_URLS','CHAT_TURN_SECRET','CHAT_STUN_URLS'],old=keys.map(k=>process.env[k])
 t.after(()=>keys.forEach((k,i)=>old[i]===undefined?delete process.env[k]:process.env[k]=old[i]))
 process.env.CHAT_TURN_URLS='turns:relay.example.invalid:5349?transport=tcp'
 process.env.CHAT_TURN_SECRET='synthetic-test-secret-only-used-for-signaling'
 process.env.CHAT_STUN_URLS='stun:stun.example.invalid:3478'
 const {account,ok,play}=await setup(t),a=await account('trickle-a'),b=await account('trickle-b')
 const pa=(await ok(a,'lobby')).me,pb=(await ok(b,'lobby')).me
 await ok(a,'friendRequest',{code:pb.code});await ok(b,'friendAccept',{person:pa.id})
 await ok(a,'challenge',{person:pb.id,control:'free'})
 const game=(await ok(b,'accept',{id:(await ok(b,'lobby')).invites[0].id})).game
 const da='11111111-1111-4111-8111-111111111111',db='22222222-2222-4222-8222-222222222222',passive='33333333-3333-4333-8333-333333333333'
 const send=(u,op,extra={})=>play(u,op,{game,device:u===a?da:db,...extra}),good=(u,op,extra={})=>ok(u,op,{game,device:u===a?da:db,...extra})
 const view=async u=>(await good(u,'game')).game.communication.call
 const sdp='v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\na=ice-ufrag:demo\r\na=ice-pwd:synthetic-example\r\n'
 const host={candidate:'candidate:1 1 udp 100 203.0.113.1 1234 typ host',sdpMid:'0',sdpMLineIndex:0}
 const srflx={...host,candidate:'candidate:2 1 udp 100 203.0.113.2 4567 typ srflx raddr 192.0.2.2 rport 1234'}
 const relay={...host,candidate:host.candidate.replace('typ host','typ relay')}
 const start=async trickle=>{
  const call=(await good(a,'chatCall',{kind:'video',client:'android',hybrid:true,retry:true,trickle:true})).callId
  await good(b,'chatAccept',{call,client:'web',hybrid:true,retry:true,trickle})
  return call
 }
 let call=await start(false)
 assert.equal((await view(a)).trickleCapable,false)
 assert.equal((await send(b,'chatSDP',{call,type:'offer',sdp})).status,400)
 assert.equal((await send(b,'chatICE',{call,candidates:[]})).status,400)
 await good(a,'chatEnd',{call})
 call=await start(true)
 assert.equal((await view(a)).trickleCapable,true)
 assert.equal((await view(b)).offerer,'mine')
 assert.equal((await send(b,'chatICE',{call,candidates:[host]})).status,400)
 await good(b,'chatSDP',{call,type:'offer',sdp})
 assert.equal((await send(b,'chatSDP',{call,type:'offer',sdp:sdp+'a='+host.candidate+'\r\n'})).status,400)
 let res=await good(a,'chatICE',{call,candidates:[],after:0,wantSDP:true})
 assert.equal(res.remoteSDP,sdp);assert.deepEqual(res.candidates,[])
 await good(b,'chatICE',{call,candidates:[host]})
 res=await good(a,'chatICE',{call,after:0})
 assert.deepEqual(res.candidates,[host]);assert.equal(res.after,1)
 assert.equal(res.remoteComplete,false)
 assert.equal((await view(a)).iceOffer,undefined)
 assert.equal((await send(a,'chatICE',{call,device:passive})).status,400)
 assert.equal((await send(a,'chatICE',{call,after:64})).status,400)
 await good(a,'chatSDP',{call,type:'answer',sdp})
 await good(a,'chatICE',{call,candidates:[srflx],complete:true})
 await good(b,'chatICE',{call,candidates:[host,relay],complete:true}) // deduplicated
 res=await good(a,'chatICE',{call,after:1})
 assert.deepEqual(res.candidates,[relay]);assert.equal(res.after,2);assert.equal(res.remoteComplete,true)
 res=await good(b,'chatICE',{call,after:0,wantSDP:true})
 assert.equal(res.remoteSDP,sdp);assert.deepEqual(res.candidates,[srflx]);assert.equal(res.remoteComplete,true)
 assert.equal((await send(b,'chatICE',{call,candidates:[{...host,candidate:host.candidate+'\r\ninvalid'}]})).status,400)
 assert.equal((await send(b,'chatICE',{call,candidates:[srflx]})).status,400)
 await good(a,'chatRetry',{call,attempt:0,reason:'connect'})
 assert.equal((await view(a)).trickleCapable,false);assert.equal((await view(a)).offer,undefined)
 assert.equal((await send(b,'chatICE',{call,attempt:0})).status,400)
 assert.equal((await send(b,'chatICE',{call,attempt:1})).status,400)
 assert.equal((await send(b,'chatSDP',{call,attempt:1,type:'offer',sdp})).status,400)
 await good(b,'chatSDP',{call,attempt:1,type:'offer',sdp:sdp+'a='+relay.candidate+'\r\n'})
 await good(a,'chatEnd',{call})
 call=await start(true)
 await good(b,'chatSDP',{call,type:'offer',sdp})
 await good(b,'chatICE',{call,candidates:[host]})
 await ok(a,'chatPrefs',{channels:{text:true,voice:true,audio:true,video:true},directMedia:false})
 assert.equal(await view(a),null)
 assert.equal((await send(b,'chatICE',{call})).status,400)
})

test('Concurrent untimed games preserve invitations, independent boards, chat and exclusive timed play', {timeout:25000},async t=>{
 const names=['CHAT_TURN_URLS','CHAT_TURN_SECRET'],old=names.map(k=>process.env[k])
 t.after(()=>names.forEach((k,i)=>old[i]===undefined?delete process.env[k]:process.env[k]=old[i]))
 process.env.CHAT_TURN_URLS='turn:relay.example.invalid:3478';process.env.CHAT_TURN_SECRET='synthetic-test-secret-only-used-for-signaling'
 const {account,ok,play}=await setup(t)
 const a=await account('multi-a'),b=await account('multi-b'),c=await account('multi-c')
 const pa=(await ok(a,'lobby')).me,pb=(await ok(b,'lobby')).me,pc=(await ok(c,'lobby')).me
 for(const [u,p] of [[b,pb],[c,pc]]){await ok(a,'friendRequest',{code:p.code});await ok(u,'friendAccept',{person:pa.id});await ok(a,'challenge',{person:p.id,control:'free'})}
 const gb=(await ok(b,'accept',{id:(await ok(b,'lobby')).invites[0].id})).game
 assert.equal((await ok(c,'lobby')).invites.length,1)
 const gc=(await ok(c,'accept',{id:(await ok(c,'lobby')).invites[0].id})).game
 const lobby=await ok(a,'lobby')
 assert.equal(lobby.maxFreeGames,8);assert.deepEqual(new Set(lobby.activeGames.map(g=>g.id)),new Set([gb,gc]))
 assert.ok(lobby.activeGames.every(g=>g.time===null&&!g.rated))
 assert.equal((await play(a,'challenge',{person:pb.id,control:'free'})).status,400)
 assert.equal((await play(a,'queue',{control:'rapid',rated:true})).status,400)
 const board=(await ok(a,'game',{game:gb})).game
 await ok(board.side==='w'?a:b,'move',{game:gb,ply:0,from:'e2',to:'e4'})
 assert.equal((await ok(a,'game',{game:gc})).game.moves.length,0)
 await ok(a,'chatSend',{game:gc,kind:'text',text:'Güzel oyun!'})
 assert.equal((await ok(c,'game',{game:gc})).game.communication.messages.length,1)
 assert.equal((await ok(b,'game',{game:gb})).game.communication.messages.length,0)
 assert.equal((await play(b,'game',{game:gc})).status,400)
 const call=await ok(a,'chatCall',{game:gb,kind:'video'})
 assert.equal((await play(c,'chatCall',{game:gc,kind:'video'})).status,400)
 await ok(a,'chatEnd',{game:gb,call:call.callId})
 await ok(a,'resign',{game:gb})
 assert.deepEqual((await ok(a,'lobby')).activeGames.map(g=>g.id),[gc])
 await ok(a,'resign',{game:gc})
 assert.equal((await ok(a,'lobby')).activeGames.length,0)
 await ok(a,'challenge',{person:pb.id,control:'rapid'})
 const timed=(await ok(b,'accept',{id:(await ok(b,'lobby')).invites[0].id})).game
 assert.equal((await play(a,'challenge',{person:pc.id,control:'free'})).status,400)
 await ok(a,'resign',{game:timed})
})

test('Durable calls prefer STUN-only, fall back to TURN and retry P2P without ringing or reviving ended calls',{timeout:15000},async t=>{
 const keys=['CHAT_TURN_URLS','CHAT_TURN_SECRET','CHAT_STUN_URLS'],old=keys.map(k=>process.env[k])
 t.after(()=>keys.forEach((k,i)=>old[i]===undefined?delete process.env[k]:process.env[k]=old[i]))
 process.env.CHAT_TURN_URLS='turns:relay.example.invalid:5349?transport=tcp'
 process.env.CHAT_TURN_SECRET='synthetic-test-secret-only-used-for-signaling'
 process.env.CHAT_STUN_URLS='stun:stun.example.invalid:3478'
 const {account,ok,play,state}=await setup(t)
 const a=await account('continuity-a'),b=await account('continuity-b')
 const pa=(await ok(a,'lobby')).me,pb=(await ok(b,'lobby')).me
 await ok(a,'friendRequest',{code:pb.code});await ok(b,'friendAccept',{person:pa.id})
 await ok(a,'challenge',{person:pb.id,control:'free'})
 const game=(await ok(b,'accept',{id:(await ok(b,'lobby')).invites[0].id})).game
 const da='11111111-1111-4111-8111-111111111111',db='22222222-2222-4222-8222-222222222222',passive='33333333-3333-4333-8333-333333333333'
 const send=(u,op,extra={})=>play(u,op,{game,device:u===a?da:db,...extra}),good=(u,op,extra={})=>ok(u,op,{game,device:u===a?da:db,...extra})
 const view=async u=>(await good(u,'game')).game.communication.call
 const call=(await good(a,'chatCall',{kind:'video',client:'android',hybrid:true,retry:true,reconnect:true})).callId
 await good(b,'chatAccept',{call,client:'web',hybrid:true,retry:true,reconnect:true})
 assert.equal((await view(a)).reconnectCapable,true)
 assert.equal((await view(a)).directOnly,true)
 const stunOnly=async (attempt)=>{
  for(const u of [a,b]){
   const rtc=await good(u,'chatRTC',{call,attempt})
   assert.equal(rtc.iceTransportPolicy,'all')
   assert.deepEqual(rtc.iceServers,[{urls:['stun:stun.example.invalid:3478']}])
   assert.equal(rtc.iceServers.some(x=>x.credential),false)
  }
 }
 await stunOnly(0)
 const relaySDP='v=0\r\na=candidate:1 1 udp 100 203.0.113.1 1234 typ relay\r\n'
 const directSDP=relaySDP.replace('typ relay','typ srflx')
 assert.equal((await send(b,'chatSDP',{call,attempt:0,type:'offer',sdp:relaySDP})).status,400)
 await good(b,'chatSDP',{call,attempt:0,type:'offer',sdp:directSDP})
 const advanceCooldown=async()=>{
  const row=await state.stmt('SELECT data FROM chat_calls WHERE game=?').get(game)
  const data=JSON.parse(row.data);data.lastReconnect=Date.now()-5000
  await state.stmt('UPDATE chat_calls SET data=? WHERE game=?').run(JSON.stringify(data),game)
 }
 assert.equal((await send(a,'chatHeartbeat',{call,device:passive})).status,400)
 await good(a,'chatHeartbeat',{call,attempt:0,route:'direct'});await good(b,'chatHeartbeat',{call,attempt:0,route:'direct'})
 const observed=JSON.parse((await state.stmt('SELECT data FROM chat_calls WHERE game=?').get(game)).data)
 assert.equal(observed.callerRoute.path,'direct');assert.equal(observed.receiverRoute.path,'direct')
 assert.equal((await view(a)).callerSeen,undefined);assert.equal((await view(a)).callerRoute,undefined)
 await good(a,'chatHeartbeat',{call,attempt:0,route:'203.0.113.7'})
 assert.equal(JSON.parse((await state.stmt('SELECT data FROM chat_calls WHERE game=?').get(game)).data).callerRoute.path,'direct')
 assert.equal((await send(a,'chatReconnect',{call,attempt:0,reason:'disconnect',device:passive})).status,400)
 assert.equal((await good(a,'chatReconnect',{call,attempt:0,reason:'disconnect',wasConnected:true})).attempt,1)
 assert.equal((await good(b,'chatReconnect',{call,attempt:0,reason:'connect'})).attempt,1)
 assert.equal((await good(b,'chatReconnect',{call,attempt:1,reason:'connect'})).attempt,1)
 await stunOnly(1)
 await advanceCooldown()
 assert.equal((await good(b,'chatReconnect',{call,attempt:1,reason:'connect',wasConnected:false})).attempt,2)
 const v=await view(a);assert.equal(v.id,call);assert.equal(v.status,'accepted');assert.equal(v.attempt,2);assert.equal(v.mediaMode,'relay');assert.equal(v.directOnly,false)
 const rtc=await good(a,'chatRTC',{call,attempt:2})
 assert.equal(rtc.iceTransportPolicy,'relay');assert.ok(rtc.iceServers[0].credential)
 assert.equal((await send(b,'chatSDP',{call,attempt:2,type:'offer',sdp:directSDP})).status,400)
 await good(b,'chatSDP',{call,attempt:2,type:'offer',sdp:relaySDP})
 await advanceCooldown()
 assert.equal((await good(a,'chatReconnect',{call,attempt:2,reason:'disconnect',wasConnected:true})).attempt,3)
 await stunOnly(3)
 await good(a,'chatEnd',{call})
 assert.equal(await view(b),null)
 assert.equal((await send(b,'chatReconnect',{call,attempt:3,reason:'connect'})).status,400)
 // Revoked direct permission must never be bypassed by any reconnect hint.
 await ok(a,'chatPrefs',{channels:{text:true,voice:true,audio:true,video:true},directMedia:false})
 const locked=(await good(a,'chatCall',{kind:'video',client:'android',hybrid:true,retry:true,reconnect:true})).callId
 await good(b,'chatAccept',{call:locked,client:'web',hybrid:true,retry:true,reconnect:true})
 assert.equal((await good(a,'chatRTC',{call:locked,attempt:0})).iceTransportPolicy,'relay')
 await good(a,'chatReconnect',{call:locked,attempt:0,reason:'disconnect',wasConnected:true})
 assert.equal((await good(b,'chatRTC',{call:locked,attempt:1})).iceTransportPolicy,'relay')
 await good(b,'chatEnd',{call:locked})
})

test('Remember-device student sessions restore identity and expire; privileged sessions remain short',{timeout:15000},async t=>{
 const {account,post,state,root}=await setup(t)
 const student=await account('remember-student'),staff=await account('owner-remember')
 const login=async u=>post('/api/auth',{op:'login',handle:u.handle,password,rememberDevice:true},u.cookie)
 const a=await login(student),b=await login(staff)
 assert.equal(a.status,200);assert.equal(b.status,200)
 const latest=async u=>(await state.stmt('SELECT MAX(until) AS expiry FROM sessions WHERE account=?').get(u.id)).expiry
 assert.ok(Number(await latest(student))-Date.now()>29*86400000)
 assert.ok(Number(await latest(staff))-Date.now()<=43200000)
 const restored=await fetch(root+'/api/session',{headers:{cookie:a.cookie}}).then(r=>r.json())
 assert.equal(restored.logged,true);assert.equal(restored.handle,student.handle);assert.equal(restored.mode,'student')
 await state.stmt('UPDATE sessions SET until=? WHERE account=?').run(Date.now()-1000,student.id)
 const expired=await fetch(root+'/api/session',{headers:{cookie:a.cookie}}).then(r=>r.json())
 assert.equal(expired.logged,false)
})
