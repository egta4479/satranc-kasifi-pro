import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {store} from './store.mjs'
import {fixtureAccount} from './test-fixture.mjs'
import {createQuality} from './quality22.mjs'
import {timingReview} from '../lib/ratings.mjs'
import {Chess} from '../lib/chess.mjs'
test('Institutional requests: school scope, manual confirmation, duplicate payment rejection and content revision hashes',async t=>{
 const s=await store(':memory:'),q=await createQuality(s.db),op=randomUUID(),owner=randomUUID(),other=randomUUID(),student=randomUUID()
 t.after(()=>s.db.close())
 const prev=process.env.PRO_ADMIN_ACCOUNT_ID;process.env.PRO_ADMIN_ACCOUNT_ID=op;t.after(()=>{if(prev===undefined)delete process.env.PRO_ADMIN_ACCOUNT_ID;else process.env.PRO_ADMIN_ACCOUNT_ID=prev})
 await fixtureAccount(s,op,'staff',true);await fixtureAccount(s,owner,'staff',true);await fixtureAccount(s,other,'staff',true);await fixtureAccount(s,student)
 const school=(await s.command(owner,{op:'create',name:'Test okul',nick:'Admin'})).id
 const school2=(await s.command(other,{op:'create',name:'Other okul',nick:'Admin'})).id
 let snapshot=await s.command(owner,{op:'read',school})
 await s.command(owner,{op:'group',school,rev:snapshot.rev,name:'2A'})
 const pilot={op:'pilotSave',school,group:'2A',phase:'baseline',n:10,correct:60}
 await assert.rejects(q.command(student,pilot));await assert.rejects(q.command(other,pilot))
 await assert.rejects(q.command(owner,{...pilot,phase:'followup'}))
 await q.command(owner,pilot)
 await assert.rejects(q.command(owner,{...pilot,phase:'followup',n:9,correct:65}))
 await q.command(owner,{...pilot,phase:'followup',correct:80})
 assert.equal((await q.command(owner,{op:'pilotList',school})).rows.length,2)
 await assert.rejects(q.command(other,{op:'pilotList',school}))

 const request={op:'request',school,plan:'Okul',seats:30,days:365}
 await assert.rejects(q.command(student,request));await assert.rejects(q.command(other,request))
 const order=await q.command(owner,request)
 await assert.rejects(q.command(owner,request))
 await assert.rejects(q.command(other,{op:'orders',school}))
 await assert.rejects(q.command(owner,{op:'confirm',id:order.id,amountMinor:50000,reference:'TEST-001'}))
 await assert.rejects(q.command(op,{op:'confirm',id:order.id,amountMinor:0,reference:'TEST-001'}))
 const paid=await q.command(op,{op:'confirm',id:order.id,amountMinor:50000,reference:'TEST-001'})
 assert.ok(paid.expires);assert.equal((await s.stmt('SELECT seats FROM licenses WHERE school=?').get(school)).seats,30)
 assert.equal((await q.command(owner,{op:'orders',school})).rows[0].status,'paid')
 await assert.rejects(q.command(op,{op:'confirm',id:order.id,amountMinor:50000,reference:'TEST-001'}))
 const second=await q.command(other,{...request,school:school2})
 await assert.rejects(q.command(op,{op:'confirm',id:second.id,amountMinor:50000,reference:'TEST-001'}))
 await q.command(op,{op:'cancel',id:second.id})
 assert.equal((await q.command(other,{op:'orders',school:school2})).rows[0].status,'cancelled')
 assert.equal(await s.stmt('SELECT seats FROM licenses WHERE school=?').get(school2),undefined)
 await assert.rejects(q.command(student,{op:'catalog'}))
 const catalog=await q.command(op,{op:'catalog',kind:'lesson'})
 assert.equal(catalog.summary.pending,6103);assert.equal(catalog.total,103)
 const item=catalog.items[0],review={op:'review',id:item.id,hash:item.hash,status:'approved',note:'Synthetic test; no real coach review'}
 await assert.rejects(q.command(owner,review));await assert.rejects(q.command(op,{...review,hash:'old'}))
 await q.command(op,review)
 assert.equal((await q.command(op,{op:'catalog',kind:'lesson'})).summary.approved,1)
 await s.stmt('UPDATE content_reviews SET hash=? WHERE item=?').run('old',item.id)
 assert.equal((await q.command(op,{op:'catalog',kind:'lesson'})).summary.pending,6103)
})
test('Fair-play timing screening excludes incomplete, invalid and short games; descriptive only',()=>{
 const c=new Chess(),moves=[]
 // Use legal repetitive moves for a synthetic timing fixture, not a real game.
 for(let i=0;i<48;i++){const m=['Nf3','Nf6','Ng1','Ng8'][i%4];c.move(m);moves.push(m)}
 const g={a:'a',b:'b',moves,spent:moves.map(()=>2000),result:'½'}
 assert.ok(timingReview(g).every(r=>r.count===16&&r.inspect))
 assert.ok(timingReview({...g,spent:g.spent.map((x,i)=>i%3?x:8000)}).every(r=>!r.inspect))
 assert.deepEqual(timingReview({...g,result:''}),[])
 assert.deepEqual(timingReview({...g,moves:['invalid']}),[])
})

test('Mobile permission additions are idempotent and media probe rejects missing configuration',async()=>{
 const {androidPermissions,iosPermissions}=await import('../mobile/permissions.mjs')
 const {validateMediaConfig}=await import('../deploy/media-check.mjs')
 const android=androidPermissions('<manifest></manifest>'),ios=iosPermissions('<plist><dict></dict></plist>')
 assert.equal(androidPermissions(android),android);assert.equal(iosPermissions(ios),ios)
 assert.match(android,/android.permission.RECORD_AUDIO/);assert.match(ios,/NSMicrophoneUsageDescription/)
 assert.throws(()=>validateMediaConfig('localhost','x'.repeat(40)))
 assert.throws(()=>validateMediaConfig('turn.example.invalid','short'))
 assert.doesNotThrow(()=>validateMediaConfig('turn.example.invalid','x'.repeat(40)))
})
