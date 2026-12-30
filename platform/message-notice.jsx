import {useEffect,useRef,useState} from 'react'
import {Bell,MessageCircle} from 'lucide-react'
import {createCallRinger} from './call-ringer.mjs'
import {createMessageCursor,messageNoticeTitle,showMessageNotice} from './message-notice.mjs'

export function MatchMessageNotice({game,matchOpen,openGame}){
 const cursor=useRef(null),sound=useRef(null),timer=useRef(null)
 if(!cursor.current)cursor.current=createMessageCursor()
 const [notice,N]=useState(null),[permission,P]=useState(()=>globalThis.Notification?.permission||'unsupported')
 useEffect(()=>{
  const r=createCallRinger();sound.current=r
  const unlock=()=>{void r.unlock()}
  document.addEventListener('pointerdown',unlock,true);document.addEventListener('click',unlock,true);document.addEventListener('keydown',unlock,true)
  if(navigator.userActivation?.hasBeenActive)unlock()
  return()=>{document.removeEventListener('pointerdown',unlock,true);document.removeEventListener('click',unlock,true);document.removeEventListener('keydown',unlock,true);r.dispose();sound.current=null;clearTimeout(timer.current)}
 },[])
 useEffect(()=>{
  const items=cursor.current(game)
  if(!items.length)return
  if(document.hidden)void showMessageNotice(game.id,items)
  else{
   // One short tone for a batch; distinct from a repeating call ringtone.
   sound.current?.start('message',350)
  }
  N({id:game.id,title:messageNoticeTitle(items)})
  clearTimeout(timer.current);timer.current=setTimeout(()=>N(null),4500)
 },[game])
 useEffect(()=>{
  if(!game?.id){N(null);return}
  const tag='kasif-message-'+game.id
  const clear=async()=>{if(!document.hidden)try{const r=await navigator.serviceWorker?.getRegistration();for(const n of await r?.getNotifications({tag})||[])n.close()}catch{}}
  document.addEventListener('visibilitychange',clear)
  void clear()
  return()=>document.removeEventListener('visibilitychange',clear)
 },[game?.id])
 async function enable(){try{P(await Notification.requestPermission())}catch{}}
 return <>{game?.id&&!game.result&&!matchOpen&&permission==='default'&&<button className="link" onClick={enable}><Bell/> Arama ve mesaj bildirimlerine izin ver</button>}
 {notice&&notice.id===game?.id&&!game.result&&<div className="match-message-notice" role="status"><MessageCircle aria-hidden="true"/><span>{notice.title}</span>{!matchOpen&&<button onClick={()=>{openGame(notice.id);N(null)}}>Maça dön</button>}<button aria-label="Mesaj bildirimini kapat" onClick={()=>N(null)}>×</button></div>}</>
}
