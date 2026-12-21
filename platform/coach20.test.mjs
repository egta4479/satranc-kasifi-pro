import {test} from 'node:test'
import assert from 'node:assert/strict'
import {placementPool,placementDecision,coachPlan,coachPuzzle,styleFor,validPlacement} from '../academy-v19/coach20.mjs'
import {learningPath,FOUNDATION} from '../academy-v19/roadmap.mjs'
import {realPuzzles} from '../academy-v19/real-puzzles.mjs'
import {teacherPlan,parentSummary} from '../lib/teacher-plan.mjs'
import {leagueSeason} from '../lib/progress.mjs'
import {library} from './tasks.mjs'
import {academyActive} from './shell.mjs'
const now=Date.now(),empty=()=>({attempts:[],exams:[],theory:{},errors:[]})
test('Placement samples fresh non-exam positions across bands and does not certify mastery',()=>{
 for(let band=0;band<6;band++){
  const p=placementPool(realPuzzles,[],band,new Set(),17)
  assert.equal(p.length,3);assert.ok(p.every(x=>x.band===band&&!x.exam));assert.equal(new Set(p.map(x=>x.id)).size,3)
  assert.ok(placementPool(realPuzzles,[{id:p[0].id}],band,new Set([p[1].id]),17).every(x=>![p[0].id,p[1].id].includes(x.id)))
 }
 assert.equal(placementDecision(0,[false,false,true]).band,-1)
 assert.equal(placementDecision(0,[true,false,true]).next,1)
 assert.equal(placementDecision(2,[true,false,false]).next,null)
 assert.equal(placementDecision(5,[true,true,true]).next,null)
 assert.throws(()=>placementDecision(0,[true]))
 const state=empty(),path=learningPath(state)
 const model=coachPlan({path,state,placement:{band:3,ts:now,mode:'practice'},now})
 assert.equal(model.fast,true);assert.equal(model.band,3);assert.match(model.next.href,/^#film:/)
 assert.equal(path.index,0);assert.deepEqual(state.exams,[]);assert.equal(validPlacement({band:99,ts:now,mode:'practice'}),false)
 assert.equal(coachPlan({path,state,placement:{band:-1,ts:now,mode:'practice'},now}).next.href,path.next.href)
 assert.equal(academyActive('placement20'),'learn');assert.equal(styleFor('short').minutes,10)
})
test('One daily coach action combines scoped course, engine-confirmed errors, spaced review and puzzle evidence',()=>{
 const state=empty(),events=FOUNDATION.map(t=>({id:t.id,cat:t.id,clean:true}))
 const path=learningPath(state,events,now)
 state.errors=[{id:'demo',demo:true,depth:9,ts:now},{id:'real',demo:false,depth:6,ts:now,theme:'Kaçırılan mat'}]
 const options={path,state,now,bank:realPuzzles,due:[{href:'#real:abc'}]}
 assert.equal(coachPlan(options).next.href,'#errors:real')
 const selected=coachPuzzle(state,realPuzzles,0,now,new Set())
 assert.equal(selected.source,'match');assert.equal(selected.puzzle.group,'mate');assert.equal(selected.puzzle.band,0);assert.equal(selected.puzzle.exam,false)
 state.attempts.push({kind:'error',id:'real',ok:false,ts:now})
 assert.equal(coachPlan(options).next.href,path.next.href)
 state.attempts[0].ts=now-86400000*2;state.attempts[0].ok=true
 assert.equal(coachPlan(options).next.href,'#real:abc')
 assert.equal(coachPlan({...options,path:{...path,next:{href:'#exam:0'}}}).next.href,'#exam:0')
})
test('Class plan uses only selected school class evidence, omits pending and exam tasks; parent summary handles no data',()=>{
 const sample=library.filter(t=>t.group==='mate'&&!t.exam).slice(0,3)
 const school={kids:[{id:'a',group:'A'},{id:'b',group:'B'}],attempts:sample.map((p,i)=>({kid:'a',task:p.id,ok:false,stamp:now+i})),assignments:[{id:'job',ids:['a'],task:'film-11'}]}
 const a=teacherPlan(school,library,'A'),b=teacherPlan(school,library,'B')
 assert.equal(a.topic,'mate');assert.ok(a.ids.length);assert.ok(a.ids.every(id=>id!=='film-11'&&!library.find(x=>x.id===id).exam))
 assert.match(a.reason,/destek/);assert.match(b.reason,/Yeterli/);assert.deepEqual(teacherPlan(school,library,'C').ids,[])
 assert.equal(parentSummary({topics:[]}).accuracy,null)
 assert.equal(parentSummary({periods:[{days:7,activeDays:2,attempts:5,accuracy:60}],topics:[{topic:'mate',attempts:3,correct:1}]},{mate:'Mat'}).days,2)
})
test('Host league aggregate counts completed inter-school matches only',()=>{
 const event={type:'Lig',closed:1,players:[{id:'a'},{id:'b'},{id:'c',team:'Misafir'}],rounds:[[{a:'a',b:'b',result:'1-0'},{a:'a',b:'c',result:'½'}]]}
 const rows=leagueSeason([event,{...event,closed:0}],'Ev sahibi')
 assert.equal(rows.length,2);assert.ok(rows.every(r=>r.played===1&&r.pts===0.5&&r.events===1))
})
