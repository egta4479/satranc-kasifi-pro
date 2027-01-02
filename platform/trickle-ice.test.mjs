import {test} from 'node:test'
import assert from 'node:assert/strict'
import {withoutIceCandidates,createTrickleExchange} from './trickle-ice.mjs'
import {validTrickleCandidate,cleanMediaSDP} from './communication.mjs'
const cand={candidate:'candidate:1 1 udp 100 203.0.113.1 1234 typ srflx',sdpMid:'0',sdpMLineIndex:0}
const sdp='v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\na=ice-ufrag:test\r\na=ice-pwd:synthetic\r\n'
test('Trickle SDP excludes all candidate and end markers; negotiated mode is required',()=>{
 const full=sdp+'a='+cand.candidate+'\r\na=end-of-candidates\r\n'
 assert.equal(withoutIceCandidates(full),sdp)
 assert.equal(cleanMediaSDP(sdp,true,true),true)
 assert.equal(cleanMediaSDP(sdp,true),false)
 assert.equal(cleanMediaSDP(full,true,true),false)
 assert.equal(validTrickleCandidate(cand,true),true)
 assert.equal(validTrickleCandidate(cand,false),false)
 const relay={...cand,candidate:cand.candidate.replace('typ srflx','typ relay')}
 assert.equal(validTrickleCandidate(cand,true,true),true)
 assert.equal(validTrickleCandidate(relay,true,true),false)
 assert.equal(validTrickleCandidate(relay,true,false),true)
 assert.equal(cleanMediaSDP(full,true,false,true),true)
 assert.equal(cleanMediaSDP(full.replace('typ srflx','typ relay'),true,false,true),false)
 assert.equal(validTrickleCandidate({...cand,sdpMLineIndex:-1},true),false)
 assert.equal(validTrickleCandidate({...cand,candidate:cand.candidate+'\r\n'},true),false)
})
test('Candidate pump publishes before gathering ends and queues remote candidates until SDP is applied',async()=>{
 const pc=new EventTarget();pc.iceGatheringState='gathering';pc.connectionState='new';const calls=[],applied=[]
 pc.addIceCandidate=async c=>{assert.ok(applied.includes('remote'));applied.push(c)}
 let resolveEnd,rejectEnd
 const done=new Promise((r,j)=>{resolveEnd=r;rejectEnd=j})
 const x=createTrickleExchange(pc,{interval:5,
  exchange:async data=>{
   calls.push(data)
   if(calls.length===1)return {candidates:[cand],after:1,remoteComplete:false,remoteSDP:null}
   if(calls.length===2){assert.deepEqual(data.candidates,[cand]);assert.equal(data.complete,false);return {candidates:[],after:1,remoteComplete:false,remoteSDP:sdp}}
   assert.equal(data.complete,true);resolveEnd();return {candidates:[],after:1,remoteComplete:true}
  },
  onRemoteSDP:async desc=>{assert.equal(desc,sdp);applied.push('remote');pc.iceGatheringState='complete';pc.dispatchEvent(new Event('icegatheringstatechange'))},
  onFailure:rejectEnd
 })
 try{
  x.published()
  const event=new Event('icecandidate');event.candidate=cand
  // First poll sees no local candidate; next sends it while gathering continues.
  x.start();pc.dispatchEvent(event)
  await done;await new Promise(r=>setTimeout(r,15));assert.deepEqual(applied,['remote',cand]);assert.equal(calls.length,3)
 }finally{x.stop()}
})
