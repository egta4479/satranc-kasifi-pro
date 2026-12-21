// Run from a trusted staging host with coturn-utils installed. No student data.
import {connect} from 'node:tls'
import {pathToFileURL} from 'node:url'
import {createHmac,randomUUID} from 'node:crypto'
import {spawnSync} from 'node:child_process'
export function validateMediaConfig(host,secret){
 if(!/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(host||'')||typeof secret!=='string'||secret.length<32)throw Error('TURN_HOST ve CHAT_TURN_SECRET gerekli.')
}
export async function tlsCheck(host,port=5349){
 await new Promise((resolve,reject)=>{
  const s=connect({host,port,servername:host,rejectUnauthorized:true,minVersion:'TLSv1.2'})
  const timeout=setTimeout(()=>s.destroy(Error('TLS bağlantısı zaman aşımı.')),10000)
  s.once('secureConnect',()=>{clearTimeout(timeout);s.end();resolve()});s.once('error',e=>{clearTimeout(timeout);reject(e)})
 })
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const {TURN_HOST:host,CHAT_TURN_SECRET:secret}=process.env
  validateMediaConfig(host,secret)
  await tlsCheck(host)
  console.log('TURN TLS sertifikası ve TCP bağlantısı doğrulandı.')
  const username=Math.floor(Date.now()/1000+120)+':probe-'+randomUUID(),credential=createHmac('sha1',secret).update(username).digest('base64')
  // Only a two-minute generated credential is passed, never the shared secret.
  const result=spawnSync('turnutils_uclient',['-t','-S','-y','-c','-m','2','-n','5','-p','5349','-u',username,'-w',credential,host],{encoding:'utf8',timeout:30000,maxBuffer:1024*1024})
  if(result.error||result.status!==0)throw Error('Relay denemesi çalışmadı. coturn-utils, DNS ve güvenlik duvarını kontrol edin.')
  const output=result.stdout+'\n'+result.stderr
  // Fail closed unless a useful result with actual packet count and zero loss was emitted.
  const sent=/tot_send_msgs\s*[:=]\s*(\d+)/i.exec(output),received=/tot_recv_msgs\s*[:=]\s*(\d+)/i.exec(output)
  if(!sent||!received||Number(sent[1])<1||sent[1]!==received[1])throw Error('Paket denemesi doğrulanamadı; aracı güvenli terminalde inceleyin.')
  console.log('TURN relay paket testi başarılı:',Number(received[1]),'paket. Kamera/mikrofon testi ayrıca yapılmalıdır.')
 }catch(e){console.error(e.message);process.exitCode=1}
}
