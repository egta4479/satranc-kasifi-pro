// A snapshot cursor, not unread history. Preserve privacy and don't replay old messages
// on initial load, lost/reordered polling responses, or when a permission is reopened.
export function incomingMessages(game){
 const c=game?.communication,a=c?.allowed
 if(!game?.id||game.result||!a?.basic)return []
 const modern=(c.messages||[]).filter(m=>m.side==='theirs'&&m.id&&((m.kind==='emoji'&&a.preset)||(m.kind==='text'&&a.text)||(m.kind==='voice'&&a.voice)))
 const presets=a.preset?(game.messages||[]).filter(m=>m.side==='theirs').map(m=>({...m,id:'preset-'+m.at+'-'+m.side+'-'+m.text,kind:'preset'})):[]
 return [...modern,...presets].map(({id,at,kind})=>({id,at:Number(at),kind}))
}
export function createMessageCursor(){
 let id='',time=0,seen=new Set()
 return game=>{
  const now=Number(game?.now)
  if(!game?.id||game.result||!Number.isFinite(now)||now<=0)return []
  const items=incomingMessages(game)
  if(game.id!==id){id=game.id;time=now;seen=new Set(items.map(m=>m.id));return []}
  if(now<time)return []
  const fresh=items.filter(m=>!seen.has(m.id)&&m.at>=time&&m.at<=now)
  time=now;seen=new Set(items.map(m=>m.id))
  return [...new Map(fresh.map(m=>[m.id,m])).values()]
 }
}
export function messageNoticeTitle(items){
 return items.length>1?items.length+' yeni maç mesajı':items[0]?.kind==='voice'?'Yeni sesli mesaj':items[0]?.kind==='emoji'?'Yeni emoji':'Yeni maç mesajı'
}
export async function showMessageNotice(gameId,items,{doc=document,notification=globalThis.Notification,serviceWorker=globalThis.navigator?.serviceWorker}={}){
 if(!items.length||!doc.hidden||notification?.permission!=='granted')return false
 const options={body:'Rakibinden mesaj geldi. Maçı açmak için dokun.',tag:'kasif-message-'+gameId,icon:'/favicon.svg',data:{url:'/?view=play',gameId},renotify:true}
 try{
  const registration=await serviceWorker?.getRegistration()
  if(!doc.hidden)return false
  if(registration)await registration.showNotification(messageNoticeTitle(items),options)
  else{const n=new notification(messageNoticeTitle(items),options);n.onclick=()=>{globalThis.window?.focus();n.close()}}
  return true
 }catch{return false}
}
