import {Room,RoomEvent,Track} from 'livekit-client'
import {useEffect,useRef,useState} from 'react'
async function req(body){
 const r=await fetch('/api/class-media',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),keepalive:['stop','leave'].includes(body.op)})
 const v=await r.json();if(!r.ok)throw Error(v.error||'Yayın işlemi tamamlanamadı.');return v
}
function gather(pc){return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pc.removeEventListener('icegatheringstatechange',check);reject(Error('TURN bağlantısı kurulamadı.'))},15000);function check(){if(pc.iceGatheringState==='complete'){clearTimeout(timer);pc.removeEventListener('icegatheringstatechange',check);resolve()}}pc.addEventListener('icegatheringstatechange',check);check()})}
export function ClassMediaPolicy({school}){
 const [enabled,S]=useState(null),[error,E]=useState(''),[busy,B]=useState(false)
 useEffect(()=>{let active=true;req({op:'policy',school}).then(v=>active&&S(v.enabled)).catch(e=>active&&E(e.message));return()=>{active=false}},[school])
 async function save(){B(true);try{S((await req({op:'setPolicy',school,enabled:!enabled})).enabled);E('')}catch(e){E(e.message)}finally{B(false)}}
 return <section><h3>Canlı sınıf yayını izni</h3><p>Yalnız öğretmenin sesini ve isteğe bağlı kamerasını izlemeye izin verir. Öğrenci kamerası/mikrofonu açılmaz. Bu izin maç görüşmelerinden ayrıdır.</p>{enabled!==null&&<button disabled={busy} aria-pressed={enabled} onClick={save}>{enabled?'İzin açık · Kapat':'İzin kapalı · Aç'}</button>}{error&&<p role="alert">{error}</p>}</section>
}
export function ClassMedia({school,group,staff}){
 const [data,D]=useState(null),[error,E]=useState(''),[mode,M]=useState('idle'),[muted,Q]=useState(false),[camera,C]=useState(true),[busy,B]=useState(false)
 const box=useRef(null),preview=useRef(null),ctx=useRef({peers:new Map(),alive:true,seen:Date.now()}),current=useRef(null)
 const send=(op,extra={})=>req({op,school,group,...extra})
 function cleanup(){const x=ctx.current;x.generation=(x.generation||0)+1;for(const p of x.peers.values())p.pc?.close();x.peers.clear();const lk=x.sfu;x.sfu=null;lk?.disconnect().catch(()=>{});x.stream?.getTracks().forEach(t=>t.stop());x.stream=null;x.viewer=null;x.room=null;if(box.current)box.current.srcObject=null;if(preview.current)preview.current.srcObject=null;if(x.alive)M('idle')}
 async function end(){const room=ctx.current.room||current.current?.id;cleanup();if(room)try{await send(staff?'stop':'leave',{room})}catch(e){if(ctx.current.alive)E(e.message)}}
 async function connectCentral(room,viewer){
  const x=ctx.current,gen=x.generation||0
  const grant=await send('sfuToken',{room,viewer})
  if(!x.alive||gen!==(x.generation||0))return
  const lk=new Room({adaptiveStream:true,dynacast:true}),media=new MediaStream();x.sfu=lk
  const valid=()=>x.alive&&x.sfu===lk&&gen===(x.generation||0)
  lk.on(RoomEvent.TrackSubscribed,track=>{if(valid()&&!staff){media.addTrack(track.mediaStreamTrack);if(box.current){box.current.srcObject=media;box.current.play().catch(()=>{});M('watching')}}})
  lk.on(RoomEvent.TrackUnsubscribed,track=>media.removeTrack(track.mediaStreamTrack))
  lk.on(RoomEvent.Disconnected,()=>{if(valid()){E('Yayın bağlantısı kapandı.');end()}})
  await lk.connect(grant.url,grant.token,{autoSubscribe:!staff})
  if(!valid()){await lk.disconnect();return}
  if(staff)for(const track of x.stream.getTracks())await lk.localParticipant.publishTrack(track,{source:track.kind==='audio'?Track.Source.Microphone:Track.Source.Camera})
 }
 async function offer(room,v){
  const x=ctx.current,gen=x.generation||0,p={};x.peers.set(v.id,p)
  try{
   const cfg=await send('rtc',{room:room.id,viewer:v.id});if(gen!==(x.generation||0)||!x.stream)return
   const pc=new RTCPeerConnection(cfg);p.pc=pc
   for(const track of x.stream.getTracks())pc.addTransceiver(track,{direction:'sendonly',streams:[x.stream]})
   await pc.setLocalDescription(await pc.createOffer());await gather(pc)
   if(gen!==(x.generation||0)||!x.peers.has(v.id))return
   await send('offer',{room:room.id,viewer:v.id,sdp:pc.localDescription.sdp})
  }catch(e){p.pc?.close();if(x.alive&&gen===(x.generation||0))E(e.message)}
 }
 async function answer(room,v){
  const x=ctx.current,gen=x.generation||0,p={};x.peers.set(v.id,p)
  try{
   const cfg=await send('rtc',{room:room.id,viewer:v.id});if(gen!==(x.generation||0))return
   const pc=new RTCPeerConnection(cfg);p.pc=pc
   pc.ontrack=e=>{if(gen===(x.generation||0)&&box.current){box.current.srcObject=e.streams[0];box.current.play().catch(()=>{});M('watching')}}
   await pc.setRemoteDescription({type:'offer',sdp:v.offer})
   for(const t of pc.getTransceivers())t.direction='recvonly'
   await pc.setLocalDescription(await pc.createAnswer());await gather(pc)
   if(gen!==(x.generation||0))return
   await send('answer',{room:room.id,viewer:v.id,sdp:pc.localDescription.sdp})
  }catch(e){p.pc?.close();if(x.alive&&gen===(x.generation||0)){E(e.message);end()}}
 }
 useEffect(()=>{
  const x=ctx.current;x.alive=true;x.seen=Date.now();let running=false
  async function poll(){if(running||x.action)return;running=true;try{
   const data=await send('status');if(!x.alive||x.action)return;x.seen=Date.now();D(data);const room=data.room;current.current=room
   if(x.room&&(!room||room.id!==x.room||!room.owner&&x.viewer&&room.viewer?.id!==x.viewer)){cleanup();E('Yayın kapandı veya izin değişti.');return}
   if(!room||room.transport==='sfu')return
   if(room.owner&&x.stream){for(const [id,p] of x.peers)if(!room.viewers.some(v=>v.id===id)){p.pc?.close();x.peers.delete(id)}
    for(const v of room.viewers){if(!x.peers.has(v.id)&&!v.offer)offer(room,v);const p=x.peers.get(v.id);if(v.answer&&p?.pc&&!p.answered){p.answered=true;p.pc.setRemoteDescription({type:'answer',sdp:v.answer}).catch(e=>{p.pc.close();E(e.message)})}}
   }else if(x.viewer&&room.viewer?.offer&&!x.peers.has(x.viewer))answer(room,room.viewer)
  }catch(e){if(x.alive){E(e.message);if(Date.now()-x.seen>12000)cleanup()}}finally{running=false}}
  poll();const timer=setInterval(poll,2500),watch=setInterval(()=>{if(x.room&&Date.now()-x.seen>12000){cleanup();E('İzin denetimi kesildi. Yayın durduruldu.')}},1000)
  return()=>{x.alive=false;clearInterval(timer);clearInterval(watch);const room=x.room;cleanup();if(room)send(staff?'stop':'leave',{room}).catch(()=>{})}
 },[school,group,staff])
 async function start(kind){
  B(true);E('');const x=ctx.current,gen=x.generation||0;x.action=true
  try{
   if(!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection)throw Error('Güvenli bağlantı ve uyumlu tarayıcı gerekir.')
   const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:kind==='video'?{width:{ideal:480},height:{ideal:360},frameRate:{ideal:15,max:20}}:false})
   if(!x.alive||gen!==(x.generation||0)){stream.getTracks().forEach(t=>t.stop());return}
   x.stream=stream
   const v=await send('start',{kind})
   if(!x.alive||gen!==(x.generation||0)){send('stop',{room:v.id}).catch(()=>{});cleanup();return}
   x.room=v.id;x.seen=Date.now();M(kind);Q(false);C(true);if(preview.current)preview.current.srcObject=stream
   if(v.transport==='sfu')await connectCentral(v.id)
  }catch(e){await end();if(x.alive)E(e.message)}finally{x.action=false;if(x.alive)B(false)}
 }
 async function join(){B(true);E('');const x=ctx.current,room=data.room;x.action=true;try{if(!window.RTCPeerConnection)throw Error('Tarayıcın yayını desteklemiyor.');const v=await send('join',{room:room.id});if(!x.alive){send('leave',{room:room.id}).catch(()=>{});return}x.room=room.id;x.viewer=v.id;x.seen=Date.now();M('connecting');if(room.transport==='sfu')await connectCentral(room.id,v.id)}catch(e){await end();if(x.alive)E(e.message)}finally{x.action=false;if(x.alive)B(false)}}
 return <div className="class-media"><h3>Öğretmen yayını</h3>{data&&!data.configured?<p>Canlı yayın için medya sunucusu kurulumu gerekli.</p>:data&&!data.enabled?<p>Canlı yayın için okul ve öğrenciye bağlı veli izni gerekli.</p>:staff?<>{mode==='idle'?<><button disabled={busy||!data?.enabled||!!data.room} onClick={()=>start('audio')}>Sesli yayın başlat</button><button disabled={busy||!data?.enabled||!!data.room} onClick={()=>start('video')}>Görüntülü yayın başlat</button>{data?.room?.owner&&<button onClick={end}>Önceki yayını bitir</button>}</>:<><p role="status">Yayın açık · {data?.room?.viewers?.length||0}/{data?.room?.maxViewers||6} izleyici</p><button onClick={()=>{ctx.current.stream?.getAudioTracks().forEach(t=>t.enabled=muted);Q(!muted)}}>{muted?'Mikrofonu aç':'Mikrofonu kapat'}</button>{mode==='video'&&<button onClick={()=>{ctx.current.stream?.getVideoTracks().forEach(t=>t.enabled=!camera);C(!camera)}}>{camera?'Kamerayı kapat':'Kamerayı aç'}</button>}<button onClick={end}>Yayını bitir</button></>}<video ref={preview} hidden={mode!=='video'} muted autoPlay playsInline aria-label="Öğretmen kamera önizlemesi"/></>:<>{mode==='idle'?<button disabled={busy||!data?.room} onClick={join}>{data?.room?'Yayını izle':'Yayın henüz başlamadı'}</button>:<><p role="status">{mode==='connecting'?'Bağlanıyor…':'Öğretmeni izliyorsun'}</p><button onClick={end}>Yayından ayrıl</button></>}<video ref={box} hidden={mode==='idle'} autoPlay playsInline controls aria-label="Öğretmenin canlı yayını"/></>}
 {error&&<p role="alert">{error}</p>}<small>Öğrenci kamerası ve mikrofonu açılmaz. En fazla {data?.room?.maxViewers||data?.maxViewers||6} eşzamanlı izleyici, 30 dakika.</small></div>
}
