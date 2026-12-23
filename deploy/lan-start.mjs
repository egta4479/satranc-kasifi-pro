import {spawnSync} from 'node:child_process'
import {existsSync,mkdirSync,readFileSync,writeFileSync,rmSync,renameSync} from 'node:fs'
import {resolve,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {parseEnv} from 'node:util'
import {X509Certificate} from 'node:crypto'
import {get} from 'node:https'
import {setTimeout as delay} from 'node:timers/promises'
import {newEnv,readOrCreate,cleanEnv,probeTurn} from './docker-start.mjs'
import {lanOrigin,lanInterfaces} from './lan-address.mjs'
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),envFile=resolve(root,'.env.lan-docker'),out=resolve(root,'.lan-test')
const base=['compose','-p','satranc-kasifi-lan','--env-file','.env.lan-docker','-f','compose.yaml','-f','compose.lan.yaml']
function docker(args,capture=false){
 const env=cleanEnv(process.env);delete env.LAN_IP
 const r=spawnSync('docker',args,{cwd:root,env,stdio:capture?'pipe':'inherit',encoding:'utf8',windowsHide:true})
 if(r.error?.code==='ENOENT')throw Error('Docker Desktop veya Docker Engine gerekli.')
 if(r.error||r.status!==0)throw Error('Docker işlemi başarısız. LAN IP, Docker ve portları kontrol edin.')
 return r.stdout
}
function ready(origin,ca){
 return new Promise(resolve=>{const r=get(origin+'/health/ready',{ca,timeout:4000},res=>{res.resume();resolve({ok:res.statusCode===200,detail:'HTTP '+res.statusCode})});r.on('error',e=>resolve({ok:false,detail:(e.code||'TLS')+': '+e.message}));r.on('timeout',()=>r.destroy(new Error('HTTPS bağlantı zaman aşımı')))})
}
async function main(){
 const [first,...rest]=process.argv.slice(2)
 if(rest.length)throw Error('Kullanım: node deploy/lan-start.mjs [IPv4|ips|status|stop|logs|check]')
 if(first==='ips'){for(const x of lanInterfaces())console.log(x.name+': '+x.ip);return}
 const action=['status','stop','logs','check'].includes(first)?first:'start'
 const prior=existsSync(envFile)?parseEnv(readFileSync(envFile,'utf8')):null
 const candidates=lanInterfaces(),ip=action==='start'?(first||prior?.LAN_IP||(candidates.length===1?candidates[0].ip:null)):prior?.LAN_IP
 if(!ip)throw Error('Wi-Fi IP adresini seçin: node deploy/lan-start.mjs ips')
 const origin=lanOrigin(ip)
 if(action==='start'&&!candidates.some(x=>x.ip===ip))throw Error('Belirtilen IPv4 bu bilgisayarda bulunamadı. ips komutunu kullanın.')
 readOrCreate(envFile,action==='start'?{...newEnv(origin,true),LAN_IP:ip}:null,v=>{
  if(v.LAN_IP!==ip||v.ORIGIN!==origin)throw Error('Mevcut LAN dosyası başka IP kullanıyor. Önce stop, sonra .env.lan-docker dosyasında yalnız LAN_IP ve ORIGIN değerlerini güncelleyin.')
  for(const k of ['DB_PASSWORD','REDIS_PASSWORD','LICENSE_KEY','CHAT_TURN_SECRET'])if(!/^[a-f0-9]{72}$/.test(v[k]||''))throw Error('LAN ortam dosyası geçersiz.')
  if(v.REQUIRE_LICENSE!=='0')throw Error('LAN test ortamı geçersiz.')
 })
 if(action==='stop'){docker([...base,'down']);return}
 if(action==='status'){docker([...base,'ps']);return}
 if(action==='logs'){docker([...base,'logs','--tail','100','proxy','app','turn']);return}
 if(action==='start'){
  docker(['compose','version'])
  const version=docker(['version','--format','{{.Server.Version}}'],true).trim()
  if(!/^\d+\./.test(version)||Number(version.split('.')[0])<28)throw Error('Docker Engine 28 veya üzeri gerekli.')
  docker([...base,'config','--quiet'])
  docker([...base,'up','--build','-d','--wait','--wait-timeout','180'])
 }
 mkdirSync(out,{recursive:true})
 const temp=resolve(out,'root.crt.tmp'),cert=resolve(out,'root.crt')
 try{
  let ca,ok=false,https={ok:false,detail:'Henüz denenmedi'},turnOK=false,certError=''
  for(let i=0;i<20;i++){
   try{docker([...base,'cp','proxy:/data/caddy/pki/authorities/local/root.crt',temp],true);ca=readFileSync(temp);const x=new X509Certificate(ca);if(!x.ca)throw Error('Kök CA değil');certError='';https=await ready(origin,ca)}catch(e){certError=e.message;https={ok:false,detail:'CA doğrulanamadı'}}
   turnOK=await probeTurn(ip,3479)
   if(https.ok&&turnOK){ok=true;break}
   await delay(1000)
  }
  if(!ok)throw Error('LAN doğrulaması başarısız. HTTPS: '+https.detail+(certError?' | CA: '+certError:'')+' | TURN/STUN: '+(turnOK?'başarılı':'başarısız')+'. logs komutunu çalıştırın.')
  renameSync(temp,cert)
  writeFileSync(resolve(out,'origin.txt'),origin+'\n')
  console.log('LAN test sunucusu: '+origin)
  console.log('Kök CA (yalnız açık sertifika): '+cert)
  console.log('SHA-256: '+new X509Certificate(ca).fingerprint256)
  console.log('APK: npm --prefix mobile ci; npm run android:lan')
  console.log('HTTPS ve TURN dinleyicisi doğrulandı; gerçek kamera/mikrofon aktarımı ayrıca test edilmeli.')
 }finally{rmSync(temp,{force:true})}
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
