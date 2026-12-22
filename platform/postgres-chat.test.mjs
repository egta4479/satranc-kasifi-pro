import {test} from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import {store} from './store.mjs'
import {createPlay} from './play-store.mjs'
import {fixtureAccount} from './test-fixture.mjs'

test('PostgreSQL BIGINT string match status permits active communication and preserves opt-outs and closed matches',async t=>{
 const state=await store(':memory:');t.after(()=>state.db.close())
 // Exercise the play repository with the actual pg int8 decoder's output.
 // SQLite supplies storage; this is not a live PostgreSQL integration test.
 const int8=pg.types.getTypeParser(20)
 assert.equal(int8('0'),'0')
 const asPg=row=>row&&Object.hasOwn(row,'closed')?{...row,closed:int8(String(row.closed))}:row
 const play=await createPlay({...state.db,stmt(sql){
  const s=state.stmt(sql)
  return {...s,get:async(...args)=>asPg(await s.get(...args)),all:async(...args)=>(await s.all(...args)).map(asPg)}
 }})
 const names=['CHAT_TURN_URLS','CHAT_TURN_SECRET','COMMUNICATION_PAUSED'],original=names.map(k=>process.env[k])
 t.after(()=>names.forEach((k,i)=>original[i]===undefined?delete process.env[k]:process.env[k]=original[i]))
 process.env.CHAT_TURN_URLS='turn:127.0.0.1:3478?transport=tcp'
 process.env.CHAT_TURN_SECRET='synthetic-secret-not-for-production'.repeat(2)
 delete process.env.COMMUNICATION_PAUSED
 const now=Date.now(),a='pg-player-a',b='pg-player-b'
 const run=async(uid,op,args={},at=now)=>(await play.command(uid,{op,...args},at)).result
 for(const u of [a,b]){await fixtureAccount(state,u);await run(u,'settings',{enabled:true,cross:true,adultConfirmed:true})}
 await run(a,'queue',{control:'free',rated:false})
 const {game}=await run(b,'queue',{control:'free',rated:false});assert.ok(game)
 for(const u of [a,b]){
  const lobby=await run(u,'lobby')
  assert.deepEqual(lobby.active.communication.allowed.media,{audio:true,video:true})
  assert.equal(lobby.active.communication.allowed.text,true)
  assert.equal(lobby.active.communication.allowed.video,true)
 }
 await run(a,'chatSend',{game,kind:'text',text:'İyi oyunlar!'})
 assert.equal((await run(b,'lobby')).active.communication.messages[0].text,'İyi oyunlar!')
 await run(a,'chatCall',{game,kind:'video'})
 const call=(await run(b,'lobby')).active.communication.call
 await run(b,'chatAccept',{game,call:call.id})
 assert.equal((await run(a,'chatRTC',{game,call:call.id})).iceTransportPolicy,'relay')
 await run(b,'chatPrefs',{channels:{text:true,voice:true,audio:true,video:false}})
 assert.equal((await run(a,'lobby')).active.communication.call,null)
 await assert.rejects(run(a,'chatCall',{game,kind:'video'},now+31000))
 await run(a,'chatReport',{game,reason:'Diğer'})
 await run(b,'resign',{game},now+32000)
 assert.equal((await run(a,'game',{game},now+33000)).game.communication.allowed.video,false)
 await assert.rejects(run(a,'chatSend',{game,kind:'text',text:'Kapalı'},now+33000),/Maç sona erdi/)
 await assert.rejects(run(b,'chatReport',{game,reason:'Diğer'},now+86433000),/Bildirim süresi doldu/)
})
