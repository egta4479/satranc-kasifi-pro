import {test} from 'node:test'
import assert from 'node:assert/strict'
import {gatherMedia,mayRetryMedia} from './media-attempt.mjs'
const candidate='v=0\r\na=candidate:1 1 udp 100 203.0.113.1 1234 typ srflx\r\n'
function pc(sdp,state='gathering'){
 const target=new EventTarget()
 target.iceGatheringState=state;target.localDescription={sdp}
 return target
}
test('ICE completes or publishes already gathered candidates when another server is slow',async()=>{
 await gatherMedia(pc(candidate,'complete'),20)
 await gatherMedia(pc(candidate),5)
 await assert.rejects(gatherMedia(pc('v=0\r\n'),5),/ICE medya adresi/)
 await assert.rejects(gatherMedia(pc('v=0\r\n','complete'),5),/ICE medya adresi/)
 const p=pc('v=0\r\n'),pending=gatherMedia(p,100)
 p.localDescription.sdp=candidate;p.iceGatheringState='complete';p.dispatchEvent(new Event('icegatheringstatechange'))
 await pending
})
test('Only consenting compatible hybrid first attempts qualify for one relay retry',()=>{
 const call={mediaMode:'hybrid',retryCapable:true}
 assert.equal(mayRetryMedia(call,0),true)
 assert.equal(mayRetryMedia(call,1),false)
 assert.equal(mayRetryMedia({...call,retryCapable:false},0),false)
 assert.equal(mayRetryMedia({...call,mediaMode:'relay'},0),false)
})
