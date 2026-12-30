import {useEffect,useRef,useState} from 'react'
import {Bell,MessageCircle} from 'lucide-react'
import {createCallRinger} from './call-ringer.mjs'
import {createMessageCursor,messageNoticeTitle,showMessageNotice} from './message-notice.mjs'
import {incomingNotice,watchIncomingNotice} from './call-notice.mjs'

export function MatchMessageNotice({games,selectedId,openGame}){
 const cursor=useRef(new Map()),sound=useRef(null),timer=useRef(null)

 const [notice,N]=useState(null),[permission,P]=useState(()=>globalThis.Notification?.permission||'unsupported')
 useEffect(()=>{
  const r=createCallRinger();sound.current=r
  const unlock=()=>{void r.unlock()}
  document.addEventListener('pointerdown',unlock,true);document.addEventListener('click',unlock,true);document.addEventListener('keydown',unlock,true)
  if(navigator.userActivation?.hasBeenActive)unlock()
  return()=>{document.removeEventListener('pointerdown',unlock,true);document.removeEventListener('click',unlock,true);document.removeEventListener('keydown',unlock,true);r.dispose();sound.current=null;clearTimeout(timer.current)}
 },[])
 useEffect(()=>{
  const ids=new Set(games.map(g=>g.id))
  for(const id of cursor.current.keys())if(!ids.has(id))cursor.current.delete(id)
  for(const game of games){
   if(!cursor.current.has(game.id))cursor.current.set(game.id,createMessageCursor())
   const items=cursor.current.get(game.id)(game)
   if(!items.length)continue
   if(document.hidden)void showMessageNotice(game.id,items)
   else sound.current?.start('message',350)
   N({id:game.id,title:messageNoticeTitle(items)})
   clearTimeout(timer.current);timer.current=setTimeout(()=>N(null),4500)
  }
 },[games])
 const ids=games.map(g=>g.id).join(',')
 useEffect(()=>{
  const clear=async()=>{if(!document.hidden)try{const r=await navigator.serviceWorker?.getRegistration();for(const n of await r?.getNotifications()||[])if(n.tag?.startsWith('kasif-message-'))n.close()}catch{}}
  document.addEventListener('visibilitychange',clear);void clear()
  return()=>document.removeEventListener('visibilitychange',clear)
 },[ids])
 async function enable(){try{P(await Notification.requestPermission())}catch{}}
 return <>{games.length>0&&!selectedId&&permission==='default'&&<button className="link" onClick={enable}><Bell/> Arama ve mesaj bildirimlerine izin ver</button>}
 {notice&&games.some(g=>g.id===notice.id)&&<div className="match-message-notice" role="status"><MessageCircle aria-hidden="true"/><span>{notice.title}</span>{selectedId!==notice.id&&<button onClick={()=>{openGame(notice.id);N(null)}}>Maça dön</button>}<button aria-label="Mesaj bildirimini kapat" onClick={()=>N(null)}>×</button></div>}</>
}

// Calls from a different board must still ring and identify the correct match.
// The player opens that board before explicitly accepting the call.
export function OtherMatchCall({games,selectedId,openGame}){
 const game=games.find(g=>g.id!==selectedId&&incomingNotice(g))
 const notice=incomingNotice(game),ringer=useRef(null)
 useEffect(()=>{
  const r=createCallRinger();ringer.current=r
  const unlock=()=>void r.unlock()
  document.addEventListener('pointerdown',unlock,true);document.addEventListener('keydown',unlock,true)
  if(navigator.userActivation?.hasBeenActive)unlock()
  return()=>{document.removeEventListener('pointerdown',unlock,true);document.removeEventListener('keydown',unlock,true);r.dispose()}
 },[])
 useEffect(()=>{if(!notice)return;ringer.current?.start('incoming',notice.remaining);const stop=watchIncomingNotice(notice);return()=>{stop();ringer.current?.stop()}},[notice?.id])
 return notice?<div className="play-active line" role="status"><b>{(game.side==='w'?game.black:game.white)?.alias} seni arıyor.</b><button onClick={()=>openGame(game.id)}>Arama yapılan maçı aç</button></div>:null
}
