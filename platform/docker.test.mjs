import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {newEnv,readOrCreate,localOrigin,composeArgs,cleanEnv,productionOrigin,probeTurn} from '../deploy/docker-start.mjs'
import {validateBind,launch} from './server.mjs'
import {once} from 'node:events'
import {createServer} from 'node:net'

test('Docker test mode generates distinct secrets and never overwrites an existing environment',t=>{
 const dir=mkdtempSync(join(tmpdir(),'kasif-docker-'));t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const file=join(dir,'.env.local-docker'),v=newEnv(localOrigin,true),check=x=>assert.equal(x.ORIGIN,localOrigin)
 assert.equal(new Set([v.DB_PASSWORD,v.REDIS_PASSWORD,v.LICENSE_KEY,v.CHAT_TURN_SECRET]).size,4)
 assert.ok(Object.entries(v).filter(([k])=>k.endsWith('PASSWORD')||k.endsWith('KEY')||k.endsWith('SECRET')).every(([,x])=>/^[a-f0-9]{72}$/.test(x)))
 const a=readOrCreate(file,v,check),bytes=readFileSync(file,'utf8')
 assert.deepEqual(readOrCreate(file,newEnv(localOrigin,true),check),a)
 assert.equal(readFileSync(file,'utf8'),bytes)
 assert.throws(()=>readOrCreate(file,null,()=>{throw Error('different configuration')}))
 assert.equal(readFileSync(file,'utf8'),bytes)
 assert.throws(()=>readOrCreate(join(dir,'missing'),null,check))
})
test('Local Docker has isolated project and loopback media; production keeps TLS and durable volumes',()=>{
 const local=readFileSync('compose.local.yaml','utf8'),base=readFileSync('compose.yaml','utf8'),prod=readFileSync('compose.turn.yaml','utf8'),proxy=readFileSync('compose.proxy.yaml','utf8')
 assert.ok(composeArgs('local').includes('satranc-kasifi-local'));assert.ok(!composeArgs('prod').includes('-p'))
 assert.match(base,/127\.0\.0\.1:8787:8787/);assert.match(local,/127\.0\.0\.1:3478:3478\/tcp/)
 assert.match(local,/turn:127\.0\.0\.1:3478\?transport=tcp/);assert.match(local,/--denied-peer-ip=0\.0\.0\.0-255\.255\.255\.255/)
 assert.match(local,/--allowed-peer-ip=172\.29\.253\.2/);assert.doesNotMatch(local,/network_mode: host/)
 for(const config of [local,prod]){
  assert.doesNotMatch(config,/--(?:no-dtls|dtls|no-cli|cli|no-tlsv1(?:_1)?|tlsv1(?:_1)?)(?:[=\s]|$)/)
  assert.match(config,/--use-auth-secret/);assert.match(config,/--no-udp/)
 }
 assert.match(local,/--no-tls/);assert.match(prod,/--no-tcp/);assert.match(prod,/--cert=/)
 assert.match(prod,/turns:\$\{TURN_HOST/);assert.match(proxy,/caddy-data:\/data/);assert.match(base,/db-data:\/var\/lib\/postgresql\/data/)
 assert.equal(productionOrigin('https://chess.example.org/'),'https://chess.example.org')
 for(const value of ['http://chess.example.org','https://localhost','https://chess.example.org/path','https://chess.example.org:8080'])assert.throws(()=>productionOrigin(value))
 assert.deepEqual(cleanEnv({PATH:'x',ORIGIN:'bad',CHAT_TURN_SECRET:'bad',COMPOSE_FILE:'bad'}),{PATH:'x'})
})
test('HTTP external bind is rejected except explicit loopback-only Docker test configuration',async t=>{
 assert.throws(()=>validateBind('0.0.0.0',8787,localOrigin))
 assert.throws(()=>validateBind('0.0.0.0',8787,'http://192.168.0.2:8787',true))
 assert.doesNotThrow(()=>validateBind('0.0.0.0',8787,localOrigin,true))
 assert.doesNotThrow(()=>validateBind('0.0.0.0',8787,'https://chess.example.org'))
 const {server,sockets}=await launch({origin:localOrigin,localTest:true,authTest:true})
 if(!server.listening)await once(server,'listening')
 t.after(()=>{for(const w of sockets.clients)w.terminate();server.close()})
 const url='http://127.0.0.1:'+server.address().port+'/health/live'
 assert.equal((await fetch(url)).status,403)
 // Node fetch protects Host; raw node HTTP lets us exercise the exact local host header.
 const {get}=await import('node:http')
 assert.equal(await new Promise((resolve,reject)=>{get(url,{headers:{Host:'127.0.0.1:8787'}},r=>{r.resume();resolve(r.statusCode)}).on('error',reject)}),200)
})

test('TURN readiness requires a full STUN response matching the request, not only a TCP listener',async t=>{
 async function withServer(respond,expected){
  const server=createServer(socket=>socket.once('data',request=>respond(socket,request)))
  server.listen(0,'127.0.0.1');await once(server,'listening')
  try{assert.equal(await probeTurn('127.0.0.1',server.address().port,300),expected)}
  finally{await new Promise(resolve=>server.close(resolve))}
 }
 const reply=request=>{const response=Buffer.alloc(24);request.copy(response,0,0,20);response.writeUInt16BE(0x0101);response.writeUInt16BE(4,2);return response}
 await withServer((socket,request)=>{const r=reply(request);socket.write(r.subarray(0,12));setTimeout(()=>socket.end(r.subarray(12)),10)},true)
 await withServer(socket=>socket.end(),false)
 await withServer((socket,request)=>{const r=reply(request);r[8]^=1;socket.end(r)},false)
 await withServer((socket,request)=>socket.end(reply(request).subarray(0,20)),false)
 await withServer(()=>{},false)
})


test('Runtime image normalizes a private root checkout for the unprivileged node user',()=>{
 const docker=readFileSync('Dockerfile','utf8')
 const runtime=docker.slice(docker.lastIndexOf('FROM node:'))
 assert.match(runtime,/COPY --from=build --chown=root:node /)
 assert.match(runtime,/chmod -R g\+rX,go-w \/srv\/kasif/)
 assert.match(runtime,/chown node:node school-data && chmod 700 school-data/)
 assert.match(runtime,/USER node\s+[^]*RUN test -r platform\/server\.mjs && node --check platform\/server\.mjs/)
 assert.doesNotMatch(runtime,/USER root/)
})
