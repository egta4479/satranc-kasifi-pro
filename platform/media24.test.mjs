import {test} from 'node:test'
import assert from 'node:assert/strict'
import {summarizeMedia} from './media-diagnostics.mjs'
import {createClassSfu} from './class-sfu.mjs'
test('Media diagnostics redact network addresses and identify relay, byte counts and latency',()=>{
 const report=new Map([['t',{type:'transport',selectedCandidatePairId:'p'}],['p',{type:'candidate-pair',localCandidateId:'c',currentRoundTripTime:.123}],['c',{type:'local-candidate',address:'10.0.0.1',candidateType:'relay',relayProtocol:'tcp'}],['a',{type:'inbound-rtp',kind:'audio',bytesReceived:123,packetsLost:2}],['v',{type:'inbound-rtp',kind:'video',bytesReceived:456,packetsLost:1}]])
 assert.deepEqual(summarizeMedia(report),{route:'relay',protocol:'tcp',rttMs:123,audioBytes:123,videoBytes:456,packetsLost:3})
 assert.throws(()=>createClassSfu({CLASS_SFU_URL:'wss://example.org'}))
 assert.equal(createClassSfu({}),null)
})
