// The SDP is published independently; candidates are exchanged only between the
// two acknowledged call devices. A single serial pump avoids racing requests.
export const withoutIceCandidates=sdp=>sdp.split(/\r?\n/).filter(line=>!/^a=(candidate:|end-of-candidates)/.test(line)).join('\r\n')
export function createTrickleExchange(pc,{exchange,onRemoteSDP,onFailure,interval=350}){
 let closed=false,timer,deadline,localReady=false,remoteReady=false,localDone=false,localDoneSent=false,remoteDone=false,after=0
 const outgoing=[],pending=[],seen=new Set()
 const candidate=e=>{
  if(closed)return
  if(!e.candidate){localDone=true;return}
  const {candidate,sdpMid,sdpMLineIndex}=e.candidate
  if(!candidate||!Number.isInteger(sdpMLineIndex))return
  const item={candidate,sdpMid:sdpMid??null,sdpMLineIndex},key=JSON.stringify(item)
  if(!seen.has(key)&&seen.size<64){seen.add(key);outgoing.push(item)}
 }
 const complete=()=>{if(pc.iceGatheringState==='complete')localDone=true}
 pc.addEventListener('icecandidate',candidate)
 pc.addEventListener('icegatheringstatechange',complete)
 function stop(){closed=true;clearTimeout(timer);clearTimeout(deadline);pc.removeEventListener('icecandidate',candidate);pc.removeEventListener('icegatheringstatechange',complete)}
 async function tick(){
  if(closed)return
  const batch=localReady?outgoing.slice(0,16):[]
  const done=localReady&&localDone&&outgoing.length===batch.length&&!localDoneSent
  try{
   const r=await exchange({candidates:batch,after,complete:done,wantSDP:!remoteReady})
   if(closed)return
   outgoing.splice(0,batch.length);if(done)localDoneSent=true
   after=r.after;remoteDone=r.remoteComplete===true;pending.push(...r.candidates)
   if(!remoteReady&&r.remoteSDP){await onRemoteSDP(r.remoteSDP);if(closed)return;remoteReady=true}
   if(remoteReady){
    for(const c of pending.splice(0)){if(closed)return;try{await pc.addIceCandidate(c)}catch{/* One unusable candidate must not suppress the others. */}}
   }
   if(localDoneSent&&remoteDone&&remoteReady){stop();return}
   if(!closed)timer=setTimeout(tick,pc.connectionState==='connected'?Math.max(interval,800):interval)
  }catch(e){if(!closed){stop();onFailure(e)}}
 }
 return {start(){if(!closed){deadline=setTimeout(stop,60000);void tick()}},published(){localReady=true;complete()},stop}
}
