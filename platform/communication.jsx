import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {MessageCircle,Mic,MicOff,Video,VideoOff,Phone,PhoneOff,Send,Flag,Smile,Square,Bell} from 'lucide-react'
import {messages} from '../lib/play-rules.mjs'
import {chatScrollKey,scrollLatest} from './chat-scroll.mjs'
import {summarizeMedia,mediaPathLabel} from './media-diagnostics.mjs'
import {createCallRinger} from './call-ringer.mjs'
import {incomingNotice,watchIncomingNotice} from './call-notice.mjs'
import {acknowledgedCallConsent,mayAutoJoin} from './call-consent.mjs'
import {gatherMedia,mayRetryMedia} from './media-attempt.mjs'
import {withoutIceCandidates,createTrickleExchange} from './trickle-ice.mjs'
export const channelNames={text:'Yazışma ve emojiler',voice:'Sesli mesaj',audio:'Sesli görüşme',video:'Görüntülü görüşme'}
const emojis=['👍','👏','🙂','🤝','🎉','♟️','❤️','😮']
const reasons=['Uygunsuz mesaj','Rahatsız etme','Kişisel bilgi isteme','Uygunsuz ses veya görüntü','Diğer']
export function ChannelSettings({value,onSave,busy,title,directMedia}){
 const [v,V]=useState(value||{}),[direct,D]=useState(directMedia)
 const key=JSON.stringify(value)
 useEffect(()=>V(value||{}),[key])
 useEffect(()=>D(directMedia),[directMedia])
 return <div className="chat-permissions"><b>{title}</b>{Object.entries(channelNames).map(([k,name])=><label className="check" key={k}><input type="checkbox" checked={!!v[k]} onChange={e=>V(x=>({...x,[k]:e.target.checked}))}/>{name}</label>)}{typeof directMedia==='boolean'&&<label className="check"><input type="checkbox" checked={!!direct} onChange={e=>D(e.target.checked)}/> Onaylı arkadaşlarla doğrudan bağlantıya izin ver (ağ adresi rakibe görünebilir)</label>}<button disabled={busy||JSON.stringify(v)===key&&direct===directMedia} onClick={()=>onSave(Object.fromEntries(Object.keys(channelNames).map(k=>[k,!!v[k]])),direct)}>İletişim izinlerini kaydet</button>{Object.values(value||{}).some(Boolean)&&<button type="button" disabled={busy} onClick={()=>onSave(Object.fromEntries(Object.keys(channelNames).map(k=>[k,false])),typeof directMedia==='boolean'?false:undefined)}>Tüm iletişimi kapat</button>}</div>
}
async function req(a){
 const r=await fetch('/api/play',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(a),keepalive:a.op==='chatEnd'})
 const v=await r.json();if(!r.ok)throw Error(v.error||'İletişim işlemi tamamlanamadı.');return v
}
const mediaDevice=globalThis.crypto?.randomUUID?.()
const stopStream=s=>s?.getTracks().forEach(t=>t.stop())
const blob64=b=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]);r.onerror=reject;r.readAsDataURL(b)})
function VoiceMessage({m,send}){
 const [url,U]=useState(''),[err,E]=useState(''),[busy,B]=useState(false)
 const ref=useRef(''),alive=useRef(true)
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;if(ref.current)URL.revokeObjectURL(ref.current)}},[m.id])
 async function listen(){B(true);try{const r=await send('chatVoice',{id:m.id});if(!r?.audio)throw Error('Ses kaydı yüklenemedi.');if(!alive.current)return;const b=Uint8Array.from(atob(r.audio),c=>c.charCodeAt(0));ref.current=URL.createObjectURL(new Blob([b],{type:r.mime}));U(ref.current)}catch(e){if(alive.current)E(e.message)}finally{if(alive.current)B(false)}}
 return <>{url?<audio controls src={url} preload="none"/>:<button disabled={busy} onClick={listen}><Mic/> {busy?'Yükleniyor…':'Sesli mesajı aç'}</button>}{err&&<small role="alert">{err}</small>}</>
}
function Recorder({send}){
 const [state,S]=useState('idle'),[preview,P]=useState(''),[err,E]=useState('')
 const ref=useRef({}),alive=useRef(true)
 function clear(){const r=ref.current;r.cancel=true;clearTimeout(r.timer);if(r.rec?.state==='recording')r.rec.stop();stopStream(r.stream);if(r.url)URL.revokeObjectURL(r.url);ref.current={};if(alive.current){P('');S('idle')}}
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;clear()}},[])
 async function start(){
  E('');S('request');const r={};ref.current=r
  try{
   if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw Error('Bu tarayıcı ses kaydını desteklemiyor veya güvenli bağlantı yok.')
   const stream=await navigator.mediaDevices.getUserMedia({audio:true});if(r.cancel||!alive.current){stopStream(stream);return}
   r.stream=stream;const mime=['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4'].find(m=>MediaRecorder.isTypeSupported(m))
   if(!mime)throw Error('Desteklenen ses biçimi bulunamadı.')
   const rec=new MediaRecorder(stream,{mimeType:mime,audioBitsPerSecond:24000});r.rec=rec;const chunks=[]
   rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
   rec.onerror=()=>{clear();E('Ses kaydı alınamadı.')}
   rec.onstop=()=>{clearTimeout(r.timer);stopStream(stream);if(r.cancel||!alive.current)return;const b=new Blob(chunks,{type:rec.mimeType.split(';')[0]});if(b.size>196608||b.size<16){clear();E('Ses kaydı boyut sınırı aşıldı veya kayıt boş.');return}r.blob=b;r.url=URL.createObjectURL(b);P(r.url);S('preview')}
   rec.start();S('recording');r.timer=setTimeout(()=>{if(rec.state==='recording')rec.stop()},12000)
  }catch(e){if(!r.cancel&&alive.current){clear();E(e.message)}}
 }
 async function submit(){S('sending');try{const b=ref.current.blob;await send('chatSend',{kind:'voice',mime:b.type,audio:await blob64(b)});clear()}catch(e){E(e.message);if(alive.current)S('preview')}}
 return <div className="chat-recorder">{state==='idle'?<button onClick={start}><Mic/> Ses kaydet (12 sn)</button>:state==='request'?<button onClick={clear}>İptal</button>:state==='recording'?<><button className="chat-danger" onClick={()=>ref.current.rec?.stop()}><Square/> Kaydı bitir</button><button onClick={clear}>İptal</button></>:<><audio controls src={preview}/><button disabled={state==='sending'} onClick={submit}><Send/> Gönder</button><button disabled={state==='sending'} onClick={clear}>Sil</button></>}{err&&<small role="alert">{err}</small>}</div>
}
function Call({call,send,gameNow,onFailure,consent,actionPending,directAllowed}){
 const offerer=call.offerer||call.caller,attempt=call.attempt||0,trickle=call.trickleCapable===true&&attempt===0
 const latestAttempt=useRef(attempt);latestAttempt.current=attempt
 const ref=useRef({}),local=useRef(null),remote=useRef(null),alive=useRef(true),attempted=useRef(null),ended=useRef(false)
 const autoJoin=!ended.current&&mayAutoJoin(call,consent)
 const [status,S]=useState('idle'),[error,E]=useState(''),[mic,M]=useState(true),[camera,C]=useState(true)
 const [diagnostic,J]=useState(null)
 const choices=useRef({mic:true,camera:true}),carry=useRef(null)
 useEffect(()=>{if(status!=='connected'){J(null);return}let active=true;async function read(){try{const pc=ref.current.pc;if(pc){const stats=summarizeMedia(await pc.getStats());if(active){J(stats);if(ref.current.pc===pc)ref.current.route=stats.path}}}catch{}}read();const timer=setInterval(read,2000);return()=>{active=false;clearInterval(timer)}},[status])
 const fail=message=>{if(alive.current){E(message);onFailure(message)}}
 const fresh=useRef(Date.now()),now=useRef(gameNow);if(now.current!==gameNow){now.current=gameNow;fresh.current=Date.now()}
 function close(keepStream=false){const x=ref.current;x.cancel=true;clearTimeout(x.timer);clearTimeout(x.directTimer);clearTimeout(x.disconnectTimer);x.trickle?.stop();x.pc?.close();if(keepStream&&x.stream){carry.current=x.stream}else if(!keepStream){stopStream(x.stream);stopStream(carry.current);carry.current=null}if(local.current)local.current.srcObject=null;if(remote.current)remote.current.srcObject=null;ref.current={};if(alive.current)S('idle')}
 const autoEnd=(generation)=>send('chatEnd',{call:call.id,attempt:generation,automatic:true}).catch(()=>{})
 // A fresh server snapshot is required to keep camera/mic active. A network
 // outage pauses local capture rather than deleting the two-party consent.
 useEffect(()=>{alive.current=true;const t=setInterval(()=>{
  if(Date.now()-fresh.current>15000&&(ref.current.pc||ref.current.stream||carry.current)){
   const x=ref.current
   if(call.reconnectCapable===true)void recover(x,'disconnect','Bağlantı kesildi.')
   else {close();fail('İzin denetimi bağlantısı kesildi. Görüşme durduruldu.');autoEnd(x.attempt)}
  }
 },1000);return()=>{alive.current=false;clearInterval(t);const x=ref.current;close();if(call.reconnectCapable!==true&&(x.ownsMedia||x.pc||x.stream||x.retrying))autoEnd(x.attempt??latestAttempt.current)}},[call.reconnectCapable])
 useEffect(()=>{
  if(!autoJoin||call.reconnectCapable!==true||call.status!=='accepted')return
  const heartbeat=()=>{if(!ended.current&&Date.now()-fresh.current<15000)send('chatHeartbeat',{call:call.id,attempt:latestAttempt.current,route:ref.current.wasConnected?ref.current.route||'unknown':'unknown'}).catch(()=>{})}
  heartbeat();const timer=setInterval(heartbeat,30000);return()=>clearInterval(timer)
 },[autoJoin,call.reconnectCapable,call.status,call.id])
 const end=async()=>{
  ended.current=true;close();S('idle')
  for(let i=0;i<8;i++){
   try{await send('chatEnd',{call:call.id});return}catch(e){if(!alive.current)return;E('Görüşme cihazında kapatıldı. Sunucuya bitirme bilgisi yeniden gönderiliyor.')}
   await new Promise(resolve=>setTimeout(resolve,Math.min(30000,2000*2**Math.min(i,4))))
   if(!alive.current)return
  }
 }
 async function recover(x,reason,message){
  if(ended.current||x.cancel||!alive.current||x.attempt!==latestAttempt.current||x.retrying)return
  const durable=call.reconnectCapable===true&&autoJoin&&(x.ownsMedia||x.stale)
  const retry=durable||((x.ownsMedia||x.stale)&&mayRetryMedia(call,x.attempt))
  close(retry&&Date.now()-fresh.current<15000)
  if(durable){
   const pending={attempt:x.attempt,retrying:true};ref.current=pending;S('retrying')
   let tries=0
   while(alive.current&&ref.current===pending&&latestAttempt.current===x.attempt){
    await new Promise(resolve=>setTimeout(resolve,Math.min(30000,2000*2**Math.min(tries++,4))))
    if(!alive.current||ref.current!==pending||latestAttempt.current!==x.attempt)return
    if(Date.now()-fresh.current>=15000){stopStream(carry.current);carry.current=null;continue}
    try{
     const result=await send('chatReconnect',{call:call.id,attempt:x.attempt,reason,wasConnected:x.wasConnected===true})
     if(result.attempt>x.attempt)await new Promise(resolve=>setTimeout(resolve,5000))
    }catch{}
   }
   return
  }
  if(retry){
   ref.current={attempt:x.attempt,retrying:true};S('retrying')
   try{await send('chatRetry',{call:call.id,attempt:x.attempt,reason});if(latestAttempt.current===x.attempt&&ref.current.retrying)ref.current.timer=setTimeout(()=>{if(latestAttempt.current===x.attempt&&ref.current.retrying){close();fail('Yeniden bağlantı bilgisi alınamadı.');autoEnd(x.attempt)}},15000);return}
   catch(e){if(!alive.current||latestAttempt.current!==x.attempt)return;close();fail(e.message||message)}
  }else fail(message)
  if(x.ownsMedia)autoEnd(x.attempt)
 }
 async function join(){
  if(ended.current||!autoJoin||attempted.current===attempt)return
  attempted.current=attempt
  S('connecting');E('');const x={attempt};ref.current=x
  try{
   if((offerer==='mine'&&call.offer)||(offerer==='theirs'&&call.answer))throw Error('Eski görüşme yeniden bağlanamaz; yeni görüşme isteği gönder.')
   if(!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection)throw Error('Görüşme için HTTPS ve uyumlu tarayıcı gerekir.')
   const cfg=await send('chatRTC',{call:call.id,attempt});x.ownsMedia=true
   if(x.cancel||!alive.current)return
   const saved=carry.current;carry.current=null
   const stream=saved||await navigator.mediaDevices.getUserMedia({audio:true,video:call.kind==='video'?{width:{ideal:480},height:{ideal:360},frameRate:{ideal:15,max:20}}:false})
   if(x.cancel||!alive.current){stopStream(stream);return}
   x.stream=stream;local.current.srcObject=stream
   for(const t of stream.getTracks())t.enabled=t.kind==='audio'?choices.current.mic:choices.current.camera
   x.mediaReady=true;const pc=new RTCPeerConnection(cfg);x.pc=pc
   pc.onicecandidateerror=e=>{x.iceError=e.errorCode}
   for(const t of stream.getTracks())pc.addTrack(t,stream)
   const signal=(reason,message)=>void recover(x,reason,message)
   x.timer=setTimeout(()=>signal('connect','Medya bağlantısı zaman aşımına uğradı.'),65000)
   // Wait for both SDP descriptions before starting the short P2P-only
   // connectivity deadline; slow ringing or device permission prompts do not count.
   pc.onsignalingstatechange=()=>{
    if(call.directOnly===true&&!x.cancel&&!x.wasConnected&&!x.directTimer&&pc.signalingState==='stable'&&pc.localDescription&&pc.remoteDescription)
     x.directTimer=setTimeout(()=>{if(!x.cancel&&!x.wasConnected)signal('connect','Doğrudan bağlantı kurulamadı. TURN deneniyor.')},12000)
   }
   pc.ontrack=e=>{if(!x.cancel&&remote.current){remote.current.srcObject=e.streams[0]||new MediaStream([e.track]);remote.current.play().catch(()=>{})}}
   pc.onconnectionstatechange=()=>{if(x.cancel)return
    if(pc.connectionState==='connected'){x.wasConnected=true;clearTimeout(x.timer);clearTimeout(x.directTimer);clearTimeout(x.disconnectTimer);S('connected')}
    if(pc.connectionState==='disconnected'){clearTimeout(x.disconnectTimer);x.disconnectTimer=setTimeout(()=>{if(pc.connectionState==='disconnected')signal('disconnect','Medya bağlantısı kesildi.')},12000)}
    if(['failed','closed'].includes(pc.connectionState))signal('connect','Görüşme bağlantısı kurulamadı.')
   }
   if(trickle){
    const publish=async type=>{
     await pc.setLocalDescription(await (type==='offer'?pc.createOffer():pc.createAnswer()))
     if(x.cancel)return
     await send('chatSDP',{call:call.id,attempt,type,sdp:withoutIceCandidates(pc.localDescription.sdp)})
     if(!x.cancel)x.trickle.published()
    }
    x.trickle=createTrickleExchange(pc,{
     exchange:data=>send('chatICE',{call:call.id,attempt,...data}),
     onRemoteSDP:async sdp=>{
      await pc.setRemoteDescription({type:offerer==='mine'?'answer':'offer',sdp})
      if(!x.cancel&&offerer==='theirs')await publish('answer')
     },
     onFailure:e=>{if(pc.connectionState!=='connected')signal('signaling',e.message||'ICE aday aktarımı başarısız.')}
    })
    if(offerer==='mine')await publish('offer')
    if(!x.cancel)x.trickle.start()
   }else if(offerer==='mine'){
    await pc.setLocalDescription(await pc.createOffer());await gatherMedia(pc);if(x.cancel)return
    await send('chatSDP',{call:call.id,attempt,type:'offer',sdp:pc.localDescription.sdp})
   }
   if(!x.cancel)S(pc.connectionState==='connected'?'connected':'waiting')
  }catch(e){if(!x.cancel&&alive.current){if(x.mediaReady||e.message==='Medya bağlantısı yenilendi.'||call.reconnectCapable===true&&autoJoin&&e.name!=='NotAllowedError'&&e.name!=='NotFoundError'){x.stale=e.message==='Medya bağlantısı yenilendi.'||!x.ownsMedia;await recover(x,'gather',e.message+(x.iceError?' (ICE '+x.iceError+')':''))}else{const own=x.ownsMedia;close();fail(e.message);if(own&&call.reconnectCapable!==true)autoEnd(attempt)}}}
 }
 useEffect(()=>{
  if(ref.current.attempt!==undefined&&ref.current.attempt!==attempt)close(attempt>0&&autoJoin)
  if(autoJoin)void join()
 },[autoJoin,attempt])
 useEffect(()=>{
  const x=ref.current,pc=x.pc;if(trickle||!pc||x.cancel||x.attempt!==attempt||status==='idle'||status==='connecting'||status==='retrying')return
  async function signal(){
   try{
    if(offerer==='theirs'&&call.offer&&!x.answered){x.answered=true;await pc.setRemoteDescription({type:'offer',sdp:call.offer});await pc.setLocalDescription(await pc.createAnswer());await gatherMedia(pc);if(x.cancel)return;await send('chatSDP',{call:call.id,attempt,type:'answer',sdp:pc.localDescription.sdp})}
    if(offerer==='mine'&&call.answer&&!x.answered){x.answered=true;await pc.setRemoteDescription({type:'answer',sdp:call.answer})}
   }catch(e){if(!x.cancel)await recover(x,'signaling',e.message)}
  }
  signal()
 },[status,call.offer,call.answer,offerer,attempt,trickle])
 const toggle=(kind,on,set)=>{choices.current[kind==='audio'?'mic':'camera']=!on;ref.current.stream?.getTracks().filter(t=>t.kind===kind).forEach(t=>t.enabled=!on);set(!on)}
 return <div className="chat-call">
  {call.status==='ringing'?<>
   {call.caller==='mine'?<p role="status">Rakibinin onayı bekleniyor…</p>:<>
    <p>Rakibin görüşmek istiyor. Kabul ettiğinde {call.kind==='video'?'kameran ve mikrofonun':'mikrofonun'} açılır. Kişisel bilgilerini paylaşma.{directAllowed?' Onaylı doğrudan bağlantıda ağ adresin rakibe görünebilir.':''}</p>
    <button className="primary" disabled={actionPending} onClick={()=>send('chatAccept',{call:call.id}).catch(e=>E(e.message))}>Kabul et ve {call.kind==='video'?'kamerayı aç':'mikrofonu aç'}</button>
   </>}
   <button onClick={end}><PhoneOff/> {call.caller==='mine'?'İptal':'Reddet'}</button>
  </>:<>
   <div className={'chat-video '+(call.kind==='audio'?'audio-only':'')} hidden={status==='idle'}>
    <div className="chat-remote"><video ref={remote} playsInline autoPlay controls aria-label="Rakibin görüşme akışı"/>{call.kind==='video'&&<span className="chat-video-name">Rakip</span>}</div>
    <div className={'chat-self'+(!camera?' camera-off':'')}><video ref={local} muted playsInline autoPlay aria-label="Kendi kameram"/>{call.kind==='video'&&<span className="chat-video-name">{camera?'Sen':'Kameran kapalı'}</span>}</div>
   </div>
   {status==='idle'?<p className="chat-connection" role="status">{autoJoin?(error?'Görüşme başlatılamadı.':'Bağlantı hazırlanıyor…'):'Görüşme bu cihazda başlatılmadı veya kabul edilmedi.'}</p>:<>
    <p className="chat-connection" role="status">{status==='connected'?'Görüşme açık':status==='retrying'?'Yeniden bağlanılıyor…':call.directOnly===true?'Doğrudan bağlantı kuruluyor…':attempt>0?'TURN aktarımı deneniyor…':'Bağlantı kuruluyor…'}</p>
    {status==='connected'&&<p className="chat-media-route" role="status">{mediaPathLabel(diagnostic?.path)}</p>}
    {status!=='connecting'&&status!=='retrying'&&<div className="chat-call-controls">
     <button aria-pressed={!mic} onClick={()=>toggle('audio',mic,M)}>{mic?<Mic/>:<MicOff/>}{mic?'Mikrofonu kapat':'Mikrofonu aç'}</button>
     {call.kind==='video'&&<button aria-pressed={!camera} onClick={()=>toggle('video',camera,C)}>{camera?<Video/>:<VideoOff/>}{camera?'Kamerayı kapat':'Kamerayı aç'}</button>}
    </div>}
   </>}
   {diagnostic&&<details><summary>Bağlantı tanılama</summary><p>Aktarım: {diagnostic.route} · {diagnostic.protocol} · Gecikme: {diagnostic.rttMs??'—'} ms</p><p>Alınan ses: {diagnostic.audioBytes} bayt · görüntü: {diagnostic.videoBytes} bayt · kayıp paket: {diagnostic.packetsLost}</p><button onClick={()=>navigator.clipboard?.writeText(JSON.stringify(diagnostic)).catch(()=>{})}>Tanılama verisini kopyala</button></details>}
   <button className="chat-danger chat-end" onClick={end}><PhoneOff/> Görüşmeyi bitir</button>
  </>}
  {error&&<p role="alert">{error}</p>}
 </div>
}
export function MatchLiveCall({game}){
 const c=game.communication||{allowed:{},messages:[]},r=c.allowed
 const [error,E]=useState(''),[soundReady,SoundReady]=useState(false),[consent,Consent]=useState(null),[actionPending,Pending]=useState(false)
 const pending=useRef(false),consentEpoch=useRef(0)
 const ringer=useRef(null)
 const [noticePermission,NoticePermission]=useState(()=>globalThis.Notification?.permission||'unsupported')
 const incoming=incomingNotice(game)
 useEffect(()=>watchIncomingNotice(incoming),[game.id,incoming?.id,noticePermission])
 async function enableNotice(){
   try{if(globalThis.Notification)NoticePermission(await Notification.requestPermission())}catch{}
 }
 const ringing=!game.result&&c.call?.status==='ringing'?c.call:null
 useEffect(()=>{if(c.call?.id)E('')},[c.call?.id])
 const lastCall=useRef(null)
 useEffect(()=>{
  const previous=lastCall.current;lastCall.current=c.call?.id||null
  if(previous&&previous!==lastCall.current)Consent(current=>current===previous?null:current)
 },[c.call?.id])
 const ringId=ringing?.id,ringCaller=ringing?.caller,ringExpires=ringing?.expires
 useEffect(()=>{
  const sound=createCallRinger({onReady:SoundReady});ringer.current=sound
  // Browsers can require a gesture before any audible playback.
  const unlock=()=>{void sound.unlock()}
  document.addEventListener('pointerdown',unlock,true);document.addEventListener('click',unlock,true);document.addEventListener('keydown',unlock,true)
  if(navigator.userActivation?.hasBeenActive)unlock()
  return()=>{document.removeEventListener('pointerdown',unlock,true);document.removeEventListener('click',unlock,true);document.removeEventListener('keydown',unlock,true);sound.dispose();ringer.current=null}
 },[game.id])
 useEffect(()=>{
  const sound=ringer.current
  if(ringId)sound?.start(ringCaller==='mine'?'outgoing':'incoming',Math.max(0,Number(ringExpires)-game.now))
  else sound?.stop()
  return()=>sound?.stop()
 },[game.id,ringId,ringCaller,ringExpires])
 const send=async(op,data={})=>{
  const isConsent=op==='chatCall'||op==='chatAccept'
  if(op==='chatCall')void ringer.current?.unlock()
  if(op==='chatAccept'||op==='chatEnd')ringer.current?.stop()
  if(op==='chatEnd'&&!data.automatic){consentEpoch.current++;Consent(current=>current===data.call?null:current)}
  if(isConsent){
   if(pending.current)return
   pending.current=true;Pending(true);E('')
  }
  const epoch=consentEpoch.current
  try{
   const result=await req({op,game:game.id,...data,device:mediaDevice,...(isConsent?{client:'web',hybrid:true,retry:true,trickle:true,reconnect:true}:{})})
   const acknowledged=acknowledgedCallConsent(op,result)
   if(isConsent&&!acknowledged)throw Error('Görüşme için sunucuyu güncelleyin.')
   if(acknowledged&&epoch===consentEpoch.current)Consent(acknowledged)
   return result
  }finally{if(isConsent){pending.current=false;Pending(false)}}
 }
 if(game.result)return null
 return <section className="match-live-panel" aria-label="Canlı görüşme">
  <h2>{c.call?.kind==='video'?<Video/>:<Phone/>}{c.call?c.call.kind==='video'?'Görüntülü görüşme':'Sesli görüşme':'Canlı görüşme'}</h2>
  {incoming&&<aside className="chat-incoming-banner" aria-label={incoming.title}><div role="alert"><strong><Bell/> {incoming.title}</strong><p>Rakibin seni arıyor. Kabul etmeden kamera veya mikrofon açılmaz.</p></div><div className="chat-incoming-actions"><button className="primary" disabled={actionPending} onClick={()=>send('chatAccept',{call:incoming.id}).catch(e=>E(e.message))}>Kabul et</button><button disabled={actionPending} onClick={()=>send('chatEnd',{call:incoming.id}).catch(e=>E(e.message))}>Reddet</button></div>{error&&<p role="alert">{error}</p>}</aside>}
  {noticePermission==='default'&&<button onClick={enableNotice}><Bell/> Arama ve mesaj bildirimlerine izin ver</button>}
  {noticePermission==='denied'&&<small>Arka plan bildirimi kapalı. Tarayıcının site bildirim izinlerinden açabilirsin.</small>}
  {ringing&&!soundReady&&<button className="chat-ring-unlock" onClick={()=>void ringer.current?.unlock()}><Bell/> Zil sesini etkinleştir</button>}
  {c.call?<Call key={c.call.id} call={c.call} send={send} gameNow={game.now} onFailure={E} consent={consent} actionPending={actionPending} directAllowed={r.direct}/>:<>
   <div className="chat-call-buttons">
    <button disabled={actionPending||!r.audio} onClick={()=>{E('');send('chatCall',{kind:'audio'}).catch(e=>E(e.message))}}><Phone/> Sesli görüşme</button>
    <button disabled={actionPending||!r.video} onClick={()=>{E('');send('chatCall',{kind:'video'}).catch(e=>E(e.message))}}><Video/> Görüntülü görüşme</button>
   </div>
   {(!r.media?.audio&&!r.media?.video)?<small>Görüşme izni kapalı. Oyun ve iletişim izinlerini kontrol edin.</small>:!c.relay?<small role="status">Görüşme izni açık. Sunucuda TURN medya hizmeti kurulmadığı için görüşme başlatılamıyor.</small>:<small>Aradığında rakibin kabul ederse mikrofonun, görüntülü görüşmede kameran da açılır.{r.direct?' Onaylı doğrudan bağlantıda ağ adresin rakibe görünebilir.':''}</small>}
   {error&&<p role="alert">{error}</p>}
  </>}
 </section>
}

export function MatchChat({game,act,busy}){
 const c=game.communication||{allowed:{},messages:[]},r=c.allowed
 const [text,T]=useState(''),[err,E]=useState(''),[report,R]=useState(''),[reason,Q]=useState(reasons[0]),[reported,D]=useState(''),[pending,B]=useState(false)
 const send=(op,data={})=>req({op,game:game.id,...data})
 async function transmit(kind,value){B(true);E('');try{await send('chatSend',{kind,text:value});if(kind==='text')T('')}catch(e){E(e.message)}finally{B(false)}}
 const items=[...game.messages.map((m,i)=>({...m,id:'preset-'+i+'-'+m.at,kind:'preset'})),...c.messages].sort((a,b)=>a.at-b.at)
 const log=useRef(null),visible=!!(r.basic&&(r.preset||r.text||r.voice||r.audio||r.video))
 // Depend on message content, not the polling response or clock. Scroll only this container.
 const messageKey=chatScrollKey(items)
 useLayoutEffect(()=>scrollLatest(log.current),[game.id,visible,messageKey])
 return <section className="match-chat"><h2><MessageCircle/> Maç sohbeti</h2>{!visible?<p>{game.result?'Maç sona erdi.':'İletişim izinleri kapalı.'}</p>:<><div ref={log} className="chat-log" role="log" aria-label="Maç mesajları" tabIndex={0}>{!items.length&&<small>Henüz mesaj yok.</small>}{items.map(m=><div className={'chat-bubble '+m.side} key={m.id}><small>{m.side==='mine'?'Sen':'Rakip'}</small>{m.kind==='voice'?<VoiceMessage m={m} send={send}/>:<span>{m.text}</span>}{m.side==='theirs'&&m.kind!=='preset'&&<button className="chat-report" aria-label="Mesajı bildir" onClick={()=>{R(m.id);D('')}}><Flag/></button>}</div>)}</div>{r.preset&&<><div className="chat-emojis" aria-label="Emoji gönder">{emojis.map(e=><button key={e} disabled={pending} onClick={()=>transmit('emoji',e)} aria-label={e+' gönder'}>{e}</button>)}</div><div className="chat-presets">{messages.map(message=><button key={message} disabled={busy} onClick={()=>act({op:'message',game:game.id,message})}>{message}</button>)}</div></>}
 {r.text&&<form className="chat-compose" onSubmit={e=>{e.preventDefault();transmit('text',text)}}><input aria-label="Mesaj" placeholder="Mesaj yaz…" maxLength={240} autoComplete="off" value={text} onChange={e=>T(e.target.value)}/><button className="primary" disabled={!text.trim()||pending} aria-label="Gönder"><Send/></button></form>}
 {r.voice&&!c.call&&<Recorder send={send}/>}
 <small>Kişisel bilgilerini, adresini veya telefonunu paylaşma.</small></>}

 <button className="link" onClick={()=>{R('player');D('')}}><Flag/> Oyuncuyu bildir</button>{report&&<form onSubmit={async e=>{e.preventDefault();try{const result=await send('chatReport',{reason,messageId:report==='player'?undefined:report});R('');D(result.destination||'school')}catch(e){E(e.message)}}}><label>Bildirim nedeni<select value={reason} onChange={e=>Q(e.target.value)}>{reasons.map(r=><option key={r}>{r}</option>)}</select></label><button>Bildirimi gönder</button><button type="button" onClick={()=>R('')}>Vazgeç</button></form>}{reported&&<p role="status">{reported==='platform'?'Bildirim platform inceleme kuyruğuna kaydedildi.':'Bildirim okul yönetimine iletildi.'}</p>}{err&&<p role="alert">{err}</p>}</section>
}

export function PlatformChatReports(){
 const [rows,R]=useState(null),[err,E]=useState(''),[busy,B]=useState(false)
 async function act(a){B(true);E('');try{R((await req({...a,school:null})).rows)}catch(e){E(e.message)}finally{B(false)}}
 return <section className="pro-account"><h2>Bireysel ve okullar arası iletişim bildirimleri</h2><p>Yalnız platform yöneticisi görebilir. İletişim kısıtı öğrencinin maç yapmasını engellemez.</p><button disabled={busy} onClick={()=>act({op:'chatReports'})}>Bildirimleri yükle</button>{err&&<p role="alert">{err}</p>}{rows&&(!rows.length?<p>Bildirim yok.</p>:rows.map(r=><div className="play-policy" key={r.id}><b>{r.reason}</b><p>{r.reporter} → {r.target} · {new Date(r.at).toLocaleString('tr-TR')}</p>{r.excerpt&&<p>{r.excerpt}</p>}<small>{r.status==='new'?'Yeni bildirim':r.status==='dismissed'?'İşlem gerekmiyor':'İncelendi'}{r.holdUntil>Date.now()?' · İletişim kısıtlı: '+new Date(r.holdUntil).toLocaleString('tr-TR'):''}</small><div className="play-actions">{[['reviewed','İncelendi'],['dismissed','İşlem gerekmiyor'],['hold24','24 saat durdur'],['hold7','7 gün durdur'],...(r.holdUntil>Date.now()?[['release','Kısıtı kaldır']]:[])].map(([action,label])=><button key={action} disabled={busy} onClick={()=>{if(action.startsWith('hold')&&!window.confirm('Bu hesabın tüm maç iletişimi geçici olarak kapatılsın mı?'))return;act({op:'chatModerate',id:r.id,action})}}>{label}</button>)}</div></div>))}</section>
}
