import {test} from 'node:test'
import assert from 'node:assert/strict'
import {acknowledgedCallConsent,mayAutoJoin} from './call-consent.mjs'
test('Only successful local start or accept creates consent for that call',()=>{
 for(const op of ['chatCall','chatAccept']) {
  assert.equal(acknowledgedCallConsent(op,{ok:true,callId:'c1'}),'c1')
  assert.equal(acknowledgedCallConsent(op,{ok:false,callId:'c1'}),null)
  assert.equal(acknowledgedCallConsent(op,{ok:true}),null)
 }
 for(const op of ['chatRTC','chatEnd','chatSDP','game'])assert.equal(acknowledgedCallConsent(op,{ok:true,callId:'c1'}),null)
})
test('Auto-join waits for acceptance and refuses a different call or passive tab',()=>{
 for(const kind of ['audio','video']){
  const accepted={id:'c1',kind,status:'accepted'}
  assert.equal(mayAutoJoin(accepted,'c1'),true)
  assert.equal(mayAutoJoin({...accepted,status:'ringing'},'c1'),false)
  assert.equal(mayAutoJoin({...accepted,status:'closed'},'c1'),false)
  assert.equal(mayAutoJoin(accepted,'c2'),false)
  assert.equal(mayAutoJoin(accepted,null),false)
  assert.equal(mayAutoJoin(null,'c1'),false)
 }
})
