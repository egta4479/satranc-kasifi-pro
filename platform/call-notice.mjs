// Only the server-authorized, unexpired incoming call may trigger a notification.
export function incomingNotice(game){
 const c=game?.communication,call=c?.call
 if(!game||game.result||!call||call.status!=='ringing'||call.caller!=='theirs'||!['audio','video'].includes(call.kind)||c.allowed?.[call.kind]!==true)return null
 const remaining=Math.min(45000,Number(call.expires)-Number(game.now))
 if(!Number.isFinite(remaining)||remaining<=0||!call.id||!game.id)return null
 return {gameId:game.id,id:call.id,tag:'kasif-call-'+call.id,remaining,title:call.kind==='video'?'Gelen görüntülü arama':'Gelen sesli arama'}
}
export function watchIncomingNotice(notice,{doc=document,notification=globalThis.Notification,serviceWorker=globalThis.navigator?.serviceWorker,now=()=>Date.now(),schedule=setTimeout,cancel=clearTimeout}={}){
 if(!notice||notification?.permission!=='granted')return ()=>{}
 let disposed=false,shown=false,local=null,registration=null
 const deadline=now()+notice.remaining
 async function clear(){
  local?.close();local=null
  try{const r=registration||(await serviceWorker?.getRegistration());for(const n of await r?.getNotifications({tag:notice.tag})||[])n.close()}catch{}
 }
 async function update(){
  if(disposed||now()>=deadline||!doc.hidden){await clear();return}
  if(shown)return
  shown=true
  try{
   registration=await serviceWorker?.getRegistration()
   if(disposed||!doc.hidden||now()>=deadline)return
   const options={body:'Satranç maçında rakibin seni arıyor. Açmak için bildirime dokun.',tag:notice.tag,icon:'/favicon.svg',data:{url:'/?view=play',gameId:notice.gameId},renotify:false}
   if(registration){await registration.showNotification(notice.title,options);if(disposed||!doc.hidden||now()>=deadline)await clear()}
   else if(notification){local=new notification(notice.title,options);local.onclick=()=>{globalThis.window?.focus();local?.close()}}
  }catch{ /* permission, platform or browser policy may suppress notifications */ }
 }
 doc.addEventListener('visibilitychange',update)
 const timer=schedule(clear,notice.remaining)
 void update()
 return ()=>{disposed=true;cancel(timer);doc.removeEventListener('visibilitychange',update);void clear()}
}
