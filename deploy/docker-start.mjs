import {randomBytes,createHmac,randomUUID} from 'node:crypto'
import {existsSync,readFileSync,writeFileSync,statSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {parseEnv} from 'node:util'
import {resolve,dirname} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {connect} from 'node:net'
import {setTimeout as delay} from 'node:timers/promises'
import {turnConfig} from './turn-config.mjs'

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..')
export const localOrigin='http://127.0.0.1:8787'
const key=()=>randomBytes(36).toString('hex')
export function newEnv(origin,local=false){
 return {ORIGIN:origin,DB_PASSWORD:key(),REDIS_PASSWORD:key(),LICENSE_KEY:key(),REQUIRE_LICENSE:'0',...(local?{CHAT_TURN_SECRET:key()}:{})}
}
export function productionOrigin(value){
 const u=new URL(value)
 if(u.protocol!=='https:'||u.href!==u.origin+'/'||u.port||!/^([a-z0-9-]+\.)+[a-z]{2,63}$/i.test(u.hostname)||/\.(localhost|local|internal|test|invalid|example)$/i.test(u.hostname))throw Error('Üretim için geçerli HTTPS alan adı gerekli (port veya yol olmadan).')
 return u.origin
}
export function readOrCreate(file,data,check){
 // Never change an existing file or generate replacement database credentials.
 if(!existsSync(file)){
  if(!data)throw Error(file+' bulunamadı; önce kurulum parametrelerini girin.')
  check(data)
  writeFileSync(file,Object.entries(data).map(([k,v])=>k+'='+v).join('\n')+'\n',{flag:'wx',mode:0o600})
 }
 const v=parseEnv(readFileSync(file,'utf8'));check(v);return v
}
function validateApp(v,origin,local=false){
 if(v.ORIGIN!==origin)throw Error('Mevcut ortam dosyasının ORIGIN değeri uyuşmuyor. Dosyayı ezmedim.')
 for(const k of ['DB_PASSWORD','REDIS_PASSWORD','LICENSE_KEY'])if(!v[k]||!/^[a-zA-Z0-9_-]+$/.test(v[k]))throw Error(k+' eksik veya URL için uygun olmayan karakter içeriyor.')
 if(local&&(!/^[a-f0-9]{72}$/.test(v.CHAT_TURN_SECRET||'')||v.REQUIRE_LICENSE!=='0'))throw Error('Yerel ortam dosyası geçersiz.')
}
export function composeArgs(mode){
 return mode==='local'?['compose','-p','satranc-kasifi-local','--env-file','.env.local-docker','-f','compose.yaml','-f','compose.local.yaml']:['compose','--env-file','.env','--env-file','.env.turn','-f','compose.yaml','-f','compose.turn.yaml','-f','compose.proxy.yaml']
}
const configKeys=['ORIGIN','DB_PASSWORD','REDIS_PASSWORD','LICENSE_KEY','REQUIRE_LICENSE','PRO_ADMIN_ACCOUNT_ID','COMMUNICATION_PAUSED','CHAT_TURN_SECRET','TURN_HOST','TURN_PUBLIC_IP','TURN_CERT_DIR','LOCAL_DOCKER_TEST','COMPOSE_FILE','COMPOSE_PROJECT_NAME','COMPOSE_PROFILES','COMPOSE_ENV_FILES','CLASS_SFU_HOST','CLASS_SFU_KEY','CLASS_SFU_SECRET','CLASS_SFU_URL','CLASS_SFU_API']
export function cleanEnv(env){
 const out={...env};for(const k of configKeys)delete out[k];return out
}
function docker(args,{capture=false,withStderr=false}={}){
 const r=spawnSync('docker',args,{cwd:root,env:cleanEnv(process.env),stdio:capture?'pipe':'inherit',encoding:'utf8',windowsHide:true})
 if(r.error?.code==='ENOENT')throw Error('Docker bulunamadı. Docker Desktop veya Docker Engine ve Compose v2 kurun.')
 if(r.error||r.status!==0)throw Error('Docker komutu başarısız. Docker çalışıyor mu ve portlar boş mu? (çıkış '+(r.status??'yok')+')')
 return r.stdout+(withStderr?r.stderr:'')
}
// A published TCP port can accept connections while the Docker service is restarting.
// Require a matching STUN Binding response, not merely a TCP connection.
export function probeTurn(host,port,timeout=1500){
 return new Promise(resolve=>{
  const request=Buffer.alloc(20);request.writeUInt16BE(1);request.writeUInt32BE(0x2112a442,4);randomBytes(12).copy(request,8)
  const socket=connect({host,port});let data=Buffer.alloc(0),finished=false
  const timer=setTimeout(()=>done(false),timeout)
  function done(ok){if(finished)return;finished=true;clearTimeout(timer);socket.destroy();resolve(ok)}
  socket.once('connect',()=>socket.write(request))
  socket.on('data',chunk=>{
   data=Buffer.concat([data,chunk])
   if(data.length<20)return
   if(data.readUInt16BE(0)!==0x0101||data.readUInt32BE(4)!==0x2112a442||!data.subarray(8,20).equals(request.subarray(8,20)))return done(false)
   const length=data.readUInt16BE(2)
   if(length%4!==0)return done(false)
   if(data.length>=20+length)done(true)
  })
  socket.once('error',()=>done(false));socket.once('close',()=>done(false))
 })
}
async function waitTurn(host,port){
 let consecutive=0
 for(let n=0;n<20;n++){
  consecutive=await probeTurn(host,port)?consecutive+1:0
  if(consecutive>=2)return
  await delay(1000)
 }
 throw Error('TURN geçerli STUN yanıtı vermedi. node deploy/docker-start.mjs local logs ile turn kayıtlarını kontrol edin.')
}
async function main([mode,...args]){
 if(!['local','prod'].includes(mode))throw Error('Yerel veya üretim modunu seçin.')
 const action=['stop','status','logs','check'].includes(args[0])?args.shift():'start'
 if(args.length&&(mode==='local'||action!=='start'))throw Error('Geçersiz parametre.')
 docker(['compose','version'])
 if(docker(['info','--format','{{.OSType}}'],{capture:true}).trim()!=='linux')throw Error('Docker Linux container modunda olmalı.')
 const engine=docker(['version','--format','{{.Server.Version}}'],{capture:true}).trim()
 if(!/^\d+\./.test(engine)||Number(engine.split('.')[0])<28)throw Error('Loopback port yalıtımı için Docker Engine 28 veya üstü gerekli.')
 const base=composeArgs(mode)
 if(mode==='prod'&&existsSync(resolve(root,'.env.sfu')))base.push('--env-file','.env.sfu','-f','compose.sfu.yaml')
 let v
 if(mode==='local'){
  v=readOrCreate(resolve(root,'.env.local-docker'),action==='start'?newEnv(localOrigin,true):null,x=>validateApp(x,localOrigin,true))
 }else{
  if(process.platform!=='linux')throw Error('Üretim TURN host ağı için Linux sunucu kullanın; Windows/macOS için docker:local kullanın.')
  if(args.length!==0&&args.length!==4)throw Error('Kullanım: npm run docker:prod -- https://site.example.org turn.example.org GENEL_IPV4 /etc/turn-certs')
  const envFile=resolve(root,'.env'),turnFile=resolve(root,'.env.turn')
  const origin=productionOrigin(args[0]||(existsSync(envFile)?parseEnv(readFileSync(envFile,'utf8')).ORIGIN:''))
  const desired=args.length?turnConfig(args[1],args[2],args[3]):null
  const verifyTurn=x=>{
   turnConfig(x.TURN_HOST,x.TURN_PUBLIC_IP,x.TURN_CERT_DIR)
   if(!/^[a-f0-9]{72}$/.test(x.CHAT_TURN_SECRET||''))throw Error('TURN gizli anahtarı geçersiz.')
   if(desired&&['TURN_HOST','TURN_PUBLIC_IP','TURN_CERT_DIR'].some(k=>desired[k]!==x[k]))throw Error('Mevcut .env.turn ile parametreler uyuşmuyor. Dosyayı ezmedim.')
   if(action==='start')for(const name of ['fullchain.pem','privkey.pem'])if(!existsSync(resolve(x.TURN_CERT_DIR,name))||!statSync(resolve(x.TURN_CERT_DIR,name)).isFile())throw Error('TURN sertifika dosyası eksik: '+name)
  }
  // Check TURN prerequisites before creating database credentials.
  if(desired)verifyTurn(desired)
  const t=readOrCreate(turnFile,action==='start'?desired:null,verifyTurn)
  v={...readOrCreate(envFile,action==='start'&&args.length?newEnv(origin):null,x=>validateApp(x,origin)),...t}
 }
 if(action==='stop'){docker([...base,'down']);return}
 if(action==='status'){docker([...base,'ps']);return}
 if(action==='logs'){docker([...base,'logs','--tail','500','app','turn',...(base.includes('compose.sfu.yaml')?['livekit']:[])]);return}
 if(action==='start'){
  docker([...base,'config','--quiet'])
  docker([...base,'up','--build','-d','--wait','--wait-timeout','180'])
  if(mode==='local')await waitTurn('127.0.0.1',3478)
  console.log('Uygulama: '+v.ORIGIN+' (servis başlangıcı tamamlandı).')
  console.log('Gerçek medya aktarımı için docker:'+mode+' -- check ve iki tarayıcıyla görüşme testi yapın.')
  return
 }
 if(mode==='prod'){
  // Existing TLS/packet check needs coturn-utils on the trusted Linux host.
  const r=spawnSync(process.execPath,['deploy/media-check.mjs'],{cwd:root,env:{...cleanEnv(process.env),TURN_HOST:v.TURN_HOST,CHAT_TURN_SECRET:v.CHAT_TURN_SECRET},stdio:'inherit'})
  if(r.error||r.status!==0)throw Error('Üretim medya testi başarısız.')
 }else{
  await waitTurn('127.0.0.1',3478)
  const username=Math.floor(Date.now()/1000+120)+':local-probe-'+randomUUID(),credential=createHmac('sha1',v.CHAT_TURN_SECRET).update(username).digest('base64')
  // Both allocations are on this isolated Coturn container; no shared key in arguments.
  const out=docker([...base,'exec','-T','turn','turnutils_uclient','-t','-y','-c','-m','2','-n','5','-p','3478','-u',username,'-w',credential,'172.29.253.2'],{capture:true,withStderr:true})
  const sent=/tot_send_msgs\s*[:=]\s*(\d+)/i.exec(out),received=/tot_recv_msgs\s*[:=]\s*(\d+)/i.exec(out)
  if(!sent||!received||Number(sent[1])<1||sent[1]!==received[1])throw Error('Yerel TURN paket aktarımı doğrulanamadı.')
  console.log('Yerel TURN paket testi başarılı: '+received[1]+' paket. Gerçek kamera/mikrofon testi ayrıca yapılmalıdır.')
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1})
