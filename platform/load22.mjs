// Disposable in-memory load scenario; never accepts a production URL or database.
import {launch} from './server.mjs'
import {fixtureAccount} from './test-fixture.mjs'
import {randomUUID,randomBytes,createHash} from 'node:crypto'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {WebSocket} from 'ws'
const n=Number(process.argv[2]||240)
if(!Number.isInteger(n)||n<20||n>400||n%2)throw Error('20–400 arası çift oyuncu sayısı gerekli.')
const {server,state,sockets}=await launch()
if(!server.listening)await once(server,'listening')
const root='http://127.0.0.1:'+server.address().port,users=[],ws=[],measure={}
const summary=times=>{times.sort((a,b)=>a-b);return {requests:times.length,p50:Math.round(times[Math.ceil(times.length*.5)-1]),p95:Math.round(times[Math.ceil(times.length*.95)-1]),max:Math.round(times.at(-1))}}
async function api(u,a){
 const before=performance.now(),r=await fetch(root+'/api/play',{method:'POST',headers:{origin:root,cookie:'okul='+u.token,'content-type':'application/json'},body:JSON.stringify(a),signal:AbortSignal.timeout(45000)})
 const v=await r.json();assert.equal(r.status,200,JSON.stringify(v));return {v,ms:performance.now()-before}
}
async function phase(label,list,action){
 const results=await Promise.all(list.map(action));measure[label]=summary(results.map(r=>r.ms));return results.map(r=>r.v)
}
try{
 const {stmt,command}=state
 for(let start=0;start<n;start+=80){
  const owner=randomUUID();await fixtureAccount(state,owner,'staff',true)
  let s=await command(owner,{op:'create',name:'Synthetic '+start,nick:'Synthetic'})
  s=await command(owner,{school:s.id,rev:s.rev,op:'group',name:'TEST'})
  s=await command(owner,{school:s.id,rev:s.rev,op:'kid',group:'TEST',name:Array.from({length:Math.min(80,n-start)},(_,i)=>'Synthetic '+i).join('\n')})
  for(const k of s.kids){
   const id=randomUUID(),token=randomBytes(32).toString('hex')
   await fixtureAccount(state,id)
   await stmt('INSERT INTO members(school,k,data) VALUES(?,?,?)').run(s.id,id,JSON.stringify({uid:id,id:randomUUID(),role:'Oyuncu',kid:k.id,name:k.name}))
   await stmt('INSERT INTO sessions VALUES(?,?,?)').run(createHash('sha256').update(token).digest('hex'),id,Date.now()+600000)
   users.push({id,token})
  }
 }
 await Promise.all(users.map(async u=>{
  const c=new WebSocket(root.replace('http','ws')+'/play-live',{headers:{origin:root,cookie:'okul='+u.token}});ws.push(c);c.on('error',()=>{});const [m]=await once(c,'message',{signal:AbortSignal.timeout(30000)});assert.equal(String(m),'refresh')
 }))
 await phase('lobby',users,u=>api(u,{op:'lobby'}))
 // Submit per school in one wave; all users must be matched once.
 await phase('queue',users,u=>api(u,{op:'queue',control:'rapid',rated:false}))
 const games=await stmt('SELECT * FROM play_games WHERE closed=0').all()
 assert.equal(games.length,n/2)
 assert.equal(new Set(games.flatMap(g=>[g.white,g.black])).size,n)
 const byId=new Map(users.map(u=>[u.id,u]))
 for(const [ply,m] of ['e2e4','e7e5','g1f3','b8c6'].entries()){
  await phase('move'+(ply+1),games,g=>api(byId.get(ply%2?g.black:g.white),{op:'move',game:g.id,ply,from:m.slice(0,2),to:m.slice(2)}))
 }
 await phase('activeLobby',users,u=>api(u,{op:'lobby'}))
 assert.ok((await stmt('SELECT data FROM play_games').all()).every(g=>JSON.parse(g.data).moves.length===4))
 console.log(JSON.stringify({syntheticUsers:n,openWebSockets:ws.length,games:games.length,moves:games.length*4,latencyMs:measure,errors:0,scope:'single process, SQLite in memory, loopback; not production capacity'},null,2))
}finally{for(const c of ws)c.terminate();for(const c of sockets.clients)c.terminate();await new Promise(r=>server.close(r))}
