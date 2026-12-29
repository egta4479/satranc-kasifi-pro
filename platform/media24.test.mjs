import {test} from 'node:test'
import assert from 'node:assert/strict'
import {summarizeMedia} from './media-diagnostics.mjs'
import {createClassSfu} from './class-sfu.mjs'
test('Media diagnostics redact network addresses and identify relay, byte counts and latency',()=>{
 const report=new Map([['t',{type:'transport',selectedCandidatePairId:'p'}],['p',{type:'candidate-pair',localCandidateId:'c',currentRoundTripTime:.123}],['c',{type:'local-candidate',address:'10.0.0.1',candidateType:'relay',relayProtocol:'tcp'}],['a',{type:'inbound-rtp',kind:'audio',bytesReceived:123,packetsLost:2}],['v',{type:'inbound-rtp',kind:'video',bytesReceived:456,packetsLost:1}]])
 assert.deepEqual(summarizeMedia(report),{path:'relay',route:'relay',protocol:'tcp',rttMs:123,audioBytes:123,videoBytes:456,packetsLost:3})
 assert.throws(()=>createClassSfu({CLASS_SFU_URL:'wss://example.org'}))
 assert.equal(createClassSfu({}),null)
})

test('Selected path is direct only if both candidates are direct; unused relay is ignored',()=>{
 const report=new Map([
  ['t',{type:'transport',selectedCandidatePairId:'p'}],
  ['p',{type:'candidate-pair',localCandidateId:'l',remoteCandidateId:'r'}],
  ['l',{type:'local-candidate',candidateType:'srflx'}],
  ['r',{type:'remote-candidate',candidateType:'host'}],
  ['unused',{type:'local-candidate',candidateType:'relay'}]
 ])
 assert.equal(summarizeMedia(report).path,'direct')
 report.set('r',{type:'remote-candidate',candidateType:'relay'})
 assert.equal(summarizeMedia(report).path,'relay')
 report.delete('r')
 assert.equal(summarizeMedia(report).path,'unknown')
})
