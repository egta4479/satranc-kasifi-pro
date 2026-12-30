import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {DatabaseSync} from 'node:sqlite'
import {mkdtemp,rm,stat} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {personalPractice} from '../academy-v19/personal-practice.mjs'
import {moveText,squareIndex} from './board-access.mjs'
import {snapshot} from './backup.mjs'
import {launch} from './server.mjs'
import {fixtureAccount} from './test-fixture.mjs'
const now=Date.now()
test('Adaptive study picks weak topics from distinct recent attempts without leaking reserved positions or crossing level',()=>{
 const bank=[{id:'a',band:0,group:'mate',rating:100},{id:'b',band:0,group:'mate',rating:200},{id:'c',band:0,group:'mate',rating:300},{id:'d',band:0,group:'mate',rating:120},{id:'e',band:0,group:'mate',rating:150,exam:true},{id:'f',band:0,group:'mate',rating:160},{id:'g',band:0,group:'tactic',rating:100},{id:'h',band:1,group:'mate',rating:100}]
 const failed=['a','b','c'].map(id=>({id,band:0,group:'mate',kind:'real',ok:false,ts:now-100}))
 const options=(rows)=>personalPractice(rows,bank,0,now,new Set(['d']))
 assert.equal(options(failed).puzzle.id,'f')
 assert.equal(options(failed).topic,'mate')
 assert.equal(options(Array(30).fill(failed[0])).topic,null)
 assert.equal(options(failed.map(a=>({...a,exam:true}))).topic,null)
 assert.equal(options(failed.map(a=>({...a,ts:now-31*86400000}))).topic,null)
 assert.equal(options([...failed,...failed.map(a=>({...a,ts:now,ok:true}))]).topic,null)
 assert.notEqual(options([]).puzzle.id,'e')
})
test('Keyboard board boundaries and Turkish readable move notifications (including promotion and check)',()=>{
 assert.equal(squareIndex(7,'ArrowRight'),7);assert.equal(squareIndex(8,'ArrowLeft'),8)
 assert.equal(squareIndex(8,'ArrowUp'),0);assert.equal(squareIndex(55,'ArrowDown'),63)
 assert.equal(moveText({color:'w',piece:'p',from:'e7',to:'e8',promotion:'q',san:'e8=Q+'}),'Beyaz piyon, e7 karesinden e8 karesine, vezir oldu, şah çekti.')
})
test('Teacher assigns several tasks atomically to one class; invalid IDs, duplicates and student roles rejected',async t=>{
 const {server,state}=await launch({authTest:true});if(!server.listening)await once(server,'listening');t.after(()=>server.close())
 await fixtureAccount(state,'teacher','staff',true)
 await fixtureAccount(state,'learner','student')
 let s=await state.command('teacher',{op:'create',name:'Örnek okul',nick:'Öğretmen'})
 const send=async(op,extra={},uid='teacher')=>{const r=await state.command(uid,{op,school:s.id,rev:s.rev,...extra});s=await state.command('teacher',{op:'read',school:s.id});return r}
 await send('group',{name:'2A'});await send('group',{name:'2B'})
 await send('kid',{name:'Ada',group:'2A'});await send('kid',{name:'Bora',group:'2B'})
 const a=s.kids.find(k=>k.group==='2A')
 const invite=(await send('invite',{role:'Oyuncu',kid:a.id})).invites[0].code
 await send('join',{code:invite,name:'Ada'},'learner')
 const spec={taskIds:['film-0','film-1'],group:'2A',due:'2099-01-01'}
 await assert.rejects(send('assign',{...spec,taskIds:['film-0','bogus']}))
 await assert.rejects(send('assign',{...spec,taskIds:['film-0','film-0']}))
 await assert.rejects(send('assign',{...spec,group:'9Z'}))
 await assert.rejects(send('assign',spec,'learner'))
 assert.equal((await state.command('teacher',{op:'read',school:s.id})).assignments.length,0)
 await send('assign',spec)
 assert.deepEqual(new Set(s.assignments.map(x=>x.task)),new Set(spec.taskIds))
 assert.ok(s.assignments.every(x=>x.ids.length===1&&x.ids[0]===a.id))
 const own=await state.command('learner',{op:'read',school:s.id});assert.equal(own.assignments.length,2)
 const origin='http://127.0.0.1:'+server.address().port
 for(const [path,status] of [['live','ok'],['ready','ready']]){
  const r=await fetch(origin+'/health/'+path);assert.equal(r.status,200);assert.deepEqual(await r.json(),{status});assert.equal(r.headers.get('cache-control'),'no-store')
 }
})
test('SQLite backup includes committed WAL changes and never overwrites an existing snapshot',async t=>{
 const base=await mkdtemp(join(tmpdir(),'kasif-backup-'));t.after(()=>rm(base,{recursive:true,force:true}))
 const source=join(base,'original.sqlite'),db=new DatabaseSync(source)
 try{
  db.exec("PRAGMA journal_mode=WAL; CREATE TABLE demo(v TEXT); INSERT INTO demo VALUES('test-only');")
  const dir=join(base,'backup'),dest=await snapshot(source,dir)
  const copied=new DatabaseSync(dest,{readOnly:true});try{assert.equal(copied.prepare('SELECT v FROM demo').get().v,'test-only')}finally{copied.close()}
  assert.equal((await stat(dest)).mode&0o777,0o600)
  await assert.rejects(snapshot(source,dir))
 }finally{db.close()}
})
