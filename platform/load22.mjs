// Disposable in-memory load scenario; never accepts a production URL or database.
import {launch} from './server.mjs'
import {fixtureAccount} from './test-fixture.mjs'
import {randomUUID,randomBytes,createHash} from 'node:crypto'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {WebSocket} from 'ws'
const cluster=process.argv.includes('--cluster'),n=Number(process.argv[2]||240)
if(cluster&&(process.env.KASIF_LOAD_ISOLATED!=='1'||process.env.TEST_DB!=='postgres://load:synthetic_only@db:5432/kasif_load'||process.env.TEST_REDIS!=='redis://redis:6379'))throw Error('Yalnızca izole Docker yük ortamı desteklenir.')
if(!Number.isInteger(n)||n<20||n>(cluster?1000:400)||n%2)throw Error('20–1000 (yerel 400) arası çift oyuncu sayısı gerekli.')
const apps=[];for(let i=0;i<(cluster?2:1);i++){const app=await launch(cluster?{file:process.env.TEST_DB,redisUrl:process.env.TEST_REDIS,authTest:true}:{authTest:true});apps.push(app);if(!app.server.listening)await once(app.server,'listening')}
const {state}=apps[0],roots=apps.map(a=>'http://127.0.0.1:'+serverPort(a.server)),users=[],ws=[],measure={},notifications=new Map()
function serverPort(server){return server.address().port}
const summary=times=>{times.sort((a,b)=>a-b);return {requests:times.length,p50:Math.round(times[Math.ceil(times.length*.5)-1]),p95:Math.round(times[Math.ceil(times.length*.95)-1]),max:Math.round(times.at(-1))}}
async function api(u,a){
 const root=roots[u.node],before=performance.now(),r=await fetch(root+'/api/play',{method:'POST',headers:{origin:root,cookie:'okul='+u.token,'content-type':'application/json'},body:JSON.stringify(a),signal:AbortSignal.timeout(45000)})
 const v=await r.json();assert.equal(r.status,200,JSON.stringify(v));return {v,ms:performance.now()-before}
}
async function phase(label,list,action){
 const results=[];for(let i=0;i<list.length;i+=64)results.push(...await Promise.all(list.slice(i,i+64).map(action)));measure[label]=summary(results.map(r=>r.ms));return results.map(r=>r.v)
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
   users.push({id,token,node:users.length%apps.length})
  }
 }
 await Promise.all(users.map(async u=>{
  const root=roots[(u.node+1)%apps.length],c=new WebSocket(root.replace('http','ws')+'/play-live',{headers:{origin:root,cookie:'okul='+u.token}});ws.push(c);notifications.set(u.id,0);c.on('message',m=>{if(String(m)==='refresh')notifications.set(u.id,notifications.get(u.id)+1)});c.on('error',()=>{});const [m]=await once(c,'message',{signal:AbortSignal.timeout(30000)});assert.equal(String(m),'refresh')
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
 const deadline=Date.now()+20000;while(users.some(u=>notifications.get(u.id)<2)&&Date.now()<deadline)await new Promise(r=>setTimeout(r,100));assert.ok(users.every(u=>notifications.get(u.id)>=2),'WebSocket güncellemesi eksik.')
 assert.ok((await stmt('SELECT data FROM play_games').all()).every(g=>JSON.parse(g.data).moves.length===4))
 console.log(JSON.stringify({syntheticUsers:n,openWebSockets:ws.length,clientsReceivingUpdates:users.filter(u=>notifications.get(u.id)>=2).length,games:games.length,moves:games.length*4,latencyMs:measure,errors:0,scope:cluster?'two application instances, isolated PostgreSQL/Redis, loopback; not production capacity':'single process, SQLite in memory, loopback; not production capacity'},null,2))
}finally{for(const c of ws)c.terminate();for(const {server,sockets} of apps){for(const c of sockets.clients)c.terminate();await new Promise(r=>server.close(r))}}
