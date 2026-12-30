// Local, original synthesized call tones; no recordings, network, or microphone.
export const callRingPattern={
 message:{period:1000,notes:[[0,.14,740],[.16,.14,990]]},
 incoming:{period:3200,notes:[[0,.24,660],[.30,.24,880],[.68,.24,660],[.98,.24,880]]},
 outgoing:{period:4000,notes:[[0,.38,440],[.48,.38,440]]}
}
export function createCallRinger({
 makeContext=()=>{const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;return Audio?new Audio():null},
 now=()=>Date.now(),schedule=setTimeout,cancel=clearTimeout,onReady=()=>{}
}={}){
 let context=null,active=null,disposed=false
 const voices=new Set()
 function stop(){
  if(active){cancel(active.timer);cancel(active.expiry);active=null}
  for(const v of voices){try{v.osc.stop()}catch{};v.osc.disconnect();v.gain.disconnect()}
  voices.clear()
 }
 function pulse(){
  const a=active
  if(!a||disposed||now()>=a.deadline||context?.state!=='running')return
  if(now()-a.lastPulse<500)return
  a.lastPulse=now()
  try{
   for(const [offset,duration,hz] of a.pattern.notes){
    if(now()+offset*1000>=a.deadline)break
    const osc=context.createOscillator(),gain=context.createGain(),start=context.currentTime+.025+offset,end=start+duration
    const v={osc,gain};voices.add(v)
    osc.type='sine';osc.frequency.value=hz
    gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(.085,start+.025)
    gain.gain.setValueAtTime(.085,end-.05);gain.gain.linearRampToValueAtTime(0,end)
    osc.connect(gain);gain.connect(context.destination)
    osc.onended=()=>{voices.delete(v);osc.disconnect();gain.disconnect()}
    osc.start(start);osc.stop(end)
   }
  }catch{stop()}
 }
 async function unlock(){
  if(disposed)return false
  try{
   context??=makeContext()
   if(!context){onReady(false);return false}
   const wasRunning=context.state==='running'
   if(!wasRunning)await context.resume()
   if(disposed)return false
   const ready=context.state==='running';onReady(ready)
   if(ready&&(!wasRunning||active?.lastPulse===-Infinity))pulse()
   return ready
  }catch{if(!disposed)onReady(false);return false}
 }
 function start(mode,remaining=45000){
  stop()
  if(disposed||!callRingPattern[mode]||!Number.isFinite(remaining)||remaining<=0)return
  const duration=Math.min(remaining,45000),a={pattern:callRingPattern[mode],deadline:now()+duration,lastPulse:-Infinity}
  active=a
  function tick(){if(active!==a)return;if(now()>=a.deadline){stop();return}pulse();a.timer=schedule(tick,a.pattern.period)}
  a.expiry=schedule(()=>{if(active===a)stop()},duration)
  tick()
 }
 function dispose(){disposed=true;stop();try{Promise.resolve(context?.close()).catch(()=>{})}catch{};context=null}
 return {start,stop,unlock,dispose}
}
