import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createCallRinger,callRingPattern} from './call-ringer.mjs'
function fixture({running=false,blocked=false}={}){
 let time=0,id=0,closed=false
 const jobs=new Map(),notes=[],ready=[]
 const context={state:running?'running':'suspended',get currentTime(){return time/1000},destination:{},
  async resume(){if(blocked)throw Error('autoplay blocked');this.state='running'},
  async close(){closed=true;this.state='closed'},
  createOscillator(){const osc={frequency:{},connect(){},disconnect(){this.disconnected=true},start(at){this.at=at;notes.push(this)},stop(at){this.until=at;this.stopped=true}};return osc},
  createGain(){return {gain:{setValueAtTime(){},linearRampToValueAtTime(){}},connect(){},disconnect(){}}}
 }
 const schedule=(fn,ms)=>{jobs.set(++id,{fn,at:time+ms});return id}
 const advance=ms=>{const target=time+ms;while(true){const next=[...jobs.entries()].sort((a,b)=>a[1].at-b[1].at)[0];if(!next||next[1].at>target)break;time=next[1].at;jobs.delete(next[0]);next[1].fn()}time=target}
 const r=createCallRinger({makeContext:()=>context,now:()=>time,schedule,cancel:id=>jobs.delete(id),onReady:v=>ready.push(v)})
 return {r,context,notes,ready,advance,jobs,closed:()=>closed}
}
test('Incoming and outgoing tones differ and repeat until stopped; simultaneous gestures do not duplicate playback',async()=>{
 const f=fixture();await f.r.unlock();f.r.start('outgoing')
 assert.deepEqual(f.notes.map(x=>x.frequency.value),[440,440])
 f.advance(4000);assert.equal(f.notes.length,4)
 f.r.stop();assert.equal(f.jobs.size,0);assert.ok(f.notes.every(x=>x.disconnected))
 f.r.start('incoming');assert.deepEqual(f.notes.slice(4).map(x=>x.frequency.value),[660,880,660,880])
 await Promise.all([f.r.unlock(),f.r.unlock()]);assert.equal(f.notes.length,8)
 f.advance(callRingPattern.incoming.period);assert.equal(f.notes.length,12)
 f.r.dispose();assert.equal(f.jobs.size,0);assert.equal(f.closed(),true)
 f.advance(60000);assert.equal(f.notes.length,12)
})
test('Browser gesture unlocks an already ringing call immediately; timeout stops the loop',async()=>{
 const f=fixture({running:true});f.r.start('incoming',5200)
 assert.equal(f.notes.length,0);await f.r.unlock();assert.equal(f.notes.length,4)
 f.advance(3200);assert.equal(f.notes.length,8)
 f.advance(2000);assert.equal(f.jobs.size,0)
 f.advance(10000);assert.equal(f.notes.length,8)
 f.r.dispose()
})
test('Autoplay failure is recoverable, expired calls never sound, and late unlock cannot restart a disposed call',async()=>{
 const f=fixture({blocked:true});f.r.start('incoming',500)
 assert.equal(await f.r.unlock(),false);assert.deepEqual(f.ready,[false]);assert.equal(f.notes.length,0)
 f.advance(500);f.context.state='running';await f.r.unlock();assert.equal(f.notes.length,0)
 f.r.start('outgoing',0);assert.equal(f.notes.length,0)
 f.r.dispose();assert.equal(await f.r.unlock(),false);assert.equal(f.jobs.size,0)
})
