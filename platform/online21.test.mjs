import {test} from 'node:test'
import assert from 'node:assert/strict'
import {store} from './store.mjs'
import {fixtureAccount} from './test-fixture.mjs'
import {createClassMedia,classroomSDP,LEAVE} from './class-media.mjs'
import {turnConfig} from '../deploy/turn-config.mjs'
import {readFileSync} from 'node:fs'
import {launch} from './server.mjs'
import {once} from 'node:events'
async function school(db,owner,students,parents=[]){
 await fixtureAccount(db,owner,'staff',true)
 let s=await db.command(owner,{op:'create',name:'Okul '+owner,nick:'Yönetici'})
 async function act(op,extra={},uid=owner){const data=await db.command(uid,{op,school:s.id,rev:s.rev,...extra});s=await db.command(owner,{op:'read',school:s.id});return data}
 await act('group',{name:'2A'});await act('kid',{name:students.map((x,i)=>'Öğrenci '+i).join('\n'),group:'2A'})
 for(const [i,uid] of students.entries()){
  await fixtureAccount(db,uid,'student')
  const code=(await act('invite',{role:'Oyuncu',kid:s.kids[i].id})).invites[0].code
  await act('join',{code,name:'Oyuncu '+i},uid)
  if(parents[i]){await fixtureAccount(db,parents[i],'parent');await db.stmt('INSERT INTO members(school,k,data) VALUES(?,?,?)').run(s.id,parents[i],JSON.stringify({uid:parents[i],id:crypto.randomUUID(),role:'Veli',name:'Eski veli',kid:s.kids[i].id}))}
 }
 return {get s(){return s},act}
}
test('Online school league guest uses only own tournament board; account membership is rechecked',async t=>{
 const db=await store(':memory:');t.after(()=>db.db.close())
 const h=await school(db,'host',['h1','h2']),g=await school(db,'guest',['g1','g2'])
 await fixtureAccount(db,'outsider')
 const ev=(await h.act('event',{name:'Çevrimiçi lig',type:'Lig',ids:h.s.kids.map(k=>k.id),online:true,minutes:5,increment:0})).events[0]
 const pass=(await h.act('pass',{event:ev.id})).passes[0].code
 await g.act('team',{code:pass,ids:g.s.kids.map(k=>k.id)})
 // host revision advanced when guest team joined
 let current=await db.command('host',{op:'read',school:h.s.id})
 assert.equal(current.events[0].players.length,4)
 assert.ok(current.events[0].players.filter(p=>p.team).every(p=>!p.uid&&!p.account&&!p.kid))
 await db.command('host',{op:'start',school:h.s.id,rev:current.rev,event:ev.id})
 const guest=(await db.guestLeagues('g1'))[0];assert.equal(guest.title,'Çevrimiçi lig');assert.ok(guest.game)
 assert.equal((await db.guestLeagues('outsider')).length,0)
 await assert.rejects(db.command('g1',{op:'read',school:h.s.id}))
 const args={op:'move',school:h.s.id,event:ev.id,game:guest.game.id,index:guest.index,round:guest.round,previous:'',replay:0,ply:0,from:'e2',to:'e4'}
 await assert.rejects(db.liveMove('outsider',args))
 if(guest.side==='w')await db.liveMove('g1',args)
 else{
  current=await db.command('host',{op:'read',school:h.s.id})
  const white=current.events[0].rounds.at(-1)[guest.index].a
  const local=(await db.stmt('SELECT k,data FROM members WHERE school=?').all(h.s.id)).find(r=>JSON.parse(r.data).kid===white)
  const remote=await db.stmt('SELECT account FROM guest_league WHERE host=? AND event=? AND player=?').get(h.s.id,ev.id,white)
  await db.liveMove(local?.k||remote.account,args)
  await db.liveMove('g1',{...args,ply:1,from:'e7',to:'e5'})
 }
 assert.ok((await db.guestLeagues('g1'))[0].game.moves.length>=1)
 // Revocation prevents future access to the host without giving host membership.
 await g.act('revoke',{id:g.s.members.find(m=>m.kid===g.s.kids[0].id&&m.role==='Oyuncu').id})
 assert.equal((await db.guestLeagues('g1')).length,0)
})
test('Class broadcast requires school consent and honors historical denials; one-way relay signaling, scope and revocation',async t=>{
 const db=await store(':memory:');t.after(()=>db.db.close())
 const old=[process.env.CHAT_TURN_URLS,process.env.CHAT_TURN_SECRET]
 process.env.CHAT_TURN_URLS='turns:turn.example.test:5349?transport=tcp';process.env.CHAT_TURN_SECRET='synthetic-'.repeat(8)
 t.after(()=>{for(const [i,k] of ['CHAT_TURN_URLS','CHAT_TURN_SECRET'].entries())if(old[i]===undefined)delete process.env[k];else process.env[k]=old[i]})
 const s=await school(db,'teacher',['child','other'],['guardian'])
 const media=await createClassMedia(db.db),now=Date.now(),base={school:s.s.id,group:'2A'}
 const call=(uid,op,extra={},ts=now)=>media.command(uid,{...base,op,...extra},ts)
 await s.act('classroom',{group:'2A',task:'film-0',step:0})
 await assert.rejects(call('teacher','start',{kind:'video'}))
 await call('teacher','setPolicy',{enabled:true})
 const room=(await call('teacher','start',{kind:'video'})).id
 await assert.rejects(call('child','setPolicy',{enabled:true}))
 await assert.rejects(call('guardian','setPolicy',{enabled:true}))
 const viewer=(await call('child','join',{room})).id
 assert.ok((await call('other','join',{room})).id)
 await call('other','leave',{room})
 assert.equal((await call('child','rtc',{room,viewer})).iceTransportPolicy,'relay')
 const sdp=direction=>'v=0\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\na='+direction+'\r\na=candidate:1 1 UDP 1 203.0.113.9 49160 typ relay\r\n'
 assert.equal(classroomSDP(sdp('sendrecv'),true),false)
 assert.equal(classroomSDP(sdp('sendonly')+'m=audio 9 UDP/TLS/RTP/SAVPF 0\r\n',true),false)
 await assert.rejects(call('child','offer',{room,viewer,sdp:sdp('sendonly')}))
 await call('teacher','offer',{room,viewer,sdp:sdp('sendonly')})
 await assert.rejects(call('child','answer',{room,viewer,sdp:sdp('sendonly')}))
 await call('child','answer',{room,viewer,sdp:sdp('recvonly')})
 assert.equal((await call('teacher','status')).room.viewers[0].answer,sdp('recvonly'))
 await db.stmt('INSERT INTO class_media_policy VALUES(?,?,?,?)').run(s.s.id,'guardian','kid:'+s.s.kids[0].id,0)
 assert.equal((await call('child','status')).room,null)
 assert.equal((await call('teacher','status')).room.viewers.length,0)
 await assert.rejects(call('child','rtc',{room,viewer}))
 await media.sweep(now+LEAVE+1);assert.equal((await call('teacher','status',{},now+LEAVE+1)).room,null)
})
test('TURN configuration uses a strong generated secret and rejects private IPs/invalid host; compose uses TLS relay',()=>{
 const conf=turnConfig('turn.example.org','203.0.113.10','/etc/turn-certs')
 assert.equal(conf.CHAT_TURN_SECRET.length,72);assert.notEqual(conf.CHAT_TURN_SECRET,turnConfig('turn.example.org','203.0.113.10','/etc/turn-certs').CHAT_TURN_SECRET)
 for(const ip of ['127.0.0.1','10.1.2.3','192.168.1.1','169.254.169.254','172.16.0.1'])assert.throws(()=>turnConfig('turn.example.org',ip,'/etc/turn-certs'))
 assert.throws(()=>turnConfig('turn.example.org\nBAD=1','203.0.113.10','/etc/turn-certs'))
 const file=readFileSync('compose.turn.yaml','utf8');assert.match(file,/turns:\$\{TURN_HOST/);assert.match(file,/--use-auth-secret/);assert.doesNotMatch(file,/--(?:no-)?cli(?:[=\s]|$)/)
})

test('New media and guest league APIs require an authenticated session; concurrent local readiness',async t=>{
 const {server}=await launch({authTest:true});if(!server.listening)await once(server,'listening');t.after(()=>server.close())
 const base='http://127.0.0.1:'+server.address().port
 for(const path of ['/api/class-media','/api/guest-league','/api/quality']){
  const r=await fetch(base+path,{method:'POST',headers:{origin:base,'Content-Type':'application/json'},body:JSON.stringify({op:'list'})})
  assert.equal(r.status,401)
 }
 const rs=await Promise.all(Array.from({length:20},()=>fetch(base+'/health/ready')))
 assert.ok(rs.every(r=>r.status===200))
})
test('Central classroom permits more than six consented students; revocation removes remote participant and stop deletes room',async t=>{
 const db=await store(':memory:');t.after(()=>db.db.close())
 const {createClassSfu}=await import('./class-sfu.mjs'),remote=new Map(),removed=[]
 const sfu=createClassSfu({CLASS_SFU_URL:'wss://sfu.example.test',CLASS_SFU_API:'http://livekit:7880',CLASS_SFU_KEY:'fixture',CLASS_SFU_SECRET:'x'.repeat(48)},{
  createRoom:async v=>{assert.equal(v.maxParticipants,101);remote.set(v.name,new Set())},
  listParticipants:async name=>[...(remote.get(name)||[])].map(identity=>({identity})),
  removeParticipant:async(name,id)=>{remote.get(name)?.delete(id);removed.push(id)},
  deleteRoom:async name=>remote.delete(name)
 })
 const children=Array.from({length:8},(_,i)=>'sfu-kid-'+i),parents=children.map(x=>x+'-parent')
 const s=await school(db,'sfu-teacher',children,parents)
 const media=await createClassMedia(db.db,sfu),now=Date.now(),base={school:s.s.id,group:'2A'}
 const call=(uid,op,extra={})=>media.command(uid,{...base,op,...extra},now)
 await s.act('classroom',{group:'2A',task:'film-0',step:0})
 await call('sfu-teacher','setPolicy',{enabled:true})
 const start=await call('sfu-teacher','start',{kind:'video'}),room=start.id
 assert.equal(start.transport,'sfu')
 const claims=x=>JSON.parse(Buffer.from(x.token.split('.')[1],'base64url'))
 const teacher=claims(await call('sfu-teacher','sfuToken',{room}))
 assert.equal(teacher.video.canPublish,true);assert.equal(teacher.video.canSubscribe,false);assert.equal(teacher.video.canPublishData,false)
 const ids=[]
 for(let i=0;i<8;i++){
  const {id}=await call(children[i],'join',{room});ids.push(id)
  const student=claims(await call(children[i],'sfuToken',{room,viewer:id}))
  assert.equal(student.video.canPublish,false);assert.equal(student.video.canSubscribe,true);assert.equal(student.video.canPublishData,false)
  assert.equal(student.video.room,'class-'+room)
  remote.get('class-'+room).add(id)
 }
 await assert.rejects(call(children[0],'sfuToken',{room,viewer:ids[1]}))
 await assert.rejects(call(children[0],'rtc',{room,viewer:ids[0]}))
 assert.equal((await call('sfu-teacher','status')).room.viewers.length,8)
 await db.stmt('INSERT INTO class_media_policy VALUES(?,?,?,?)').run(s.s.id,parents[0],'kid:'+s.s.kids[0].id,0)
 await media.sweep(now)
 assert.ok(removed.includes(ids[0]))
 await assert.rejects(call(children[0],'sfuToken',{room,viewer:ids[0]}))
 await call('sfu-teacher','stop',{room});await media.sweep(now);assert.equal(remote.size,0)
})
