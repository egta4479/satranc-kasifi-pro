// A bounded ICE gathering window may expire with usable candidates already available.
// Do not discard them just because an unreachable STUN/TURN endpoint is still pending.
export function gatherMedia(pc,timeout=25000){
 return new Promise((resolve,reject)=>{
  let timer
  const done=()=>{
   clearTimeout(timer);pc.removeEventListener('icegatheringstatechange',change)
   if(/^a=candidate:/m.test(pc.localDescription?.sdp||''))resolve()
   else reject(Error('ICE medya adresi alınamadı.'))
  }
  const change=()=>{if(pc.iceGatheringState==='complete')done()}
  pc.addEventListener('icegatheringstatechange',change)
  timer=setTimeout(done,timeout);change()
 })
}
export const mayRetryMedia=(call,attempt)=>call?.retryCapable===true&&call?.mediaMode==='hybrid'&&attempt===0
