import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {FOUNDATION,ROADMAP,learningPath,repeatTargets,REPEAT_MS,guidedHref} from '../academy-v19/roadmap.mjs'
import {curriculum} from '../academy-v19/coach6-data.mjs'
import {films} from '../academy-v19/lessons12.mjs'
import {realPuzzles} from '../academy-v19/real-puzzles.mjs'
import {academyLinks,academyActive} from './shell.mjs'
const empty=()=>({attempts:[],exams:[],theory:{}})
const basics=FOUNDATION.map(t=>({id:t.id,cat:t.id,clean:true}))
const now=Date.now()
test('A new student starts at the first actual piece exercise; no guessed progress',()=>{
 const p=learningPath(empty())
 assert.equal(p.index,0);assert.equal(p.completed,0);assert.equal(p.stages.length,7)
 assert.equal(p.next.href,'basics.html?puzzle=moves-1&road=1')
 assert.equal(p.stages[0].state,'current')
 assert.ok(p.stages.slice(1).every(s=>s.state==='later'))
 const hinted=learningPath(empty(),[{id:'moves-1',clean:false}]);assert.equal(hinted.next.href,p.next.href)
 const p2=learningPath(empty(),[{id:'moves-1',clean:true}]);assert.equal(p2.next.href,'basics.html?puzzle=moves-2&road=1')
 // Multiple solves of one task do not satisfy other skills.
 assert.equal(learningPath(empty(),Array(20).fill({id:'moves-1',clean:true})).stage.foundation.count,1)
})
test('Foundation exercises, curated films and six graded curriculum levels all exist',()=>{
 const root={};runInNewContext(readFileSync('academy-v19/puzzles.js','utf8'),{window:root})
 for(const t of FOUNDATION.filter(t=>t.exact))assert.ok(root.PuzzleData.puzzles.some(p=>p.id===t.id),t.id)
 for(const stage of ROADMAP.slice(1))for(const id of stage.films)assert.ok(films[id],String(id))
 assert.equal(ROADMAP.length,curriculum.length+1)
 assert.ok(curriculum.every((c,i)=>c.id===i&&(!i||c.min>curriculum[i-1].min)))
 assert.equal(academyLinks[0].route,'learn');assert.equal(academyActive('curriculum'),'learn');assert.equal(academyActive('theory'),'learn')
})
test('Guided path moves through lessons, theory, clean practice, spaced review and exam',()=>{
 const s=empty(),c=curriculum[0]
 const initial=learningPath(s,basics,now);assert.equal(initial.index,1);assert.equal(initial.next.href,'#film:4')
 for(const id of ROADMAP[1].films)s.attempts.push({kind:'film',id:String(id),ok:true,ts:now})
 assert.equal(learningPath(s,basics,now).next.href,'#theory:0')
 s.theory[0]={score:2};assert.equal(learningPath(s,basics,now).next.href,'#guided:0')
 const pool=realPuzzles.filter(p=>p.band===0&&!p.exam).slice(0,c.min)
 for(const p of pool)s.attempts.push({kind:'real',id:p.id,ok:true,band:0,ts:now})
 // A failed exam and same-day repetitions don't advance the learner.
 s.exams.push({band:0,passed:false})
 for(const p of pool.slice(0,2))s.attempts.push({kind:'real',id:p.id,ok:true,band:0,ts:now+1000})
 const waiting=learningPath(s,basics,now+1000);assert.equal(waiting.index,1);assert.equal(waiting.stage.status.remembered,0);assert.equal(waiting.next.at,now+REPEAT_MS)
 const available=new Set([pool[1].id]);assert.equal(repeatTargets(s,0,now+REPEAT_MS,available).ready[0].id,pool[1].id)
 assert.equal(learningPath(s,basics,now+REPEAT_MS).next.href,'#real:'+pool[0].id)
 for(const p of pool.slice(0,2))s.attempts.push({kind:'real',id:p.id,ok:true,band:0,ts:now+REPEAT_MS})
 assert.equal(learningPath(s,basics,now+REPEAT_MS).next.href,'#exam:0')
 s.exams.push({band:0,passed:true})
 assert.equal(learningPath(s,basics,now+REPEAT_MS).index,2)
})
test('Legacy exam progress survives upgrade without skipping missing earlier exams',()=>{
 const s=empty();s.exams=[{band:0,passed:true},{band:2,passed:true}]
 const p=learningPath(s);assert.equal(p.stage.course.id,1);assert.equal(p.stages[0].foundation.recognized,true)
 assert.equal(p.stages[3].state,'later')
 s.exams.push({band:1,passed:true});assert.equal(learningPath(s).stage.course.id,3)
 s.exams=curriculum.map(c=>({band:c.id,passed:true}))
 const all=learningPath(s);assert.equal(all.complete,true);assert.equal(all.completed,7);assert.equal(all.next.href,'#camp')
})

test('Single education entry gives a clear explanation and one ordered action; other modules remain available',()=>{
 const p=learningPath(empty())
 assert.equal(p.next.label,'İlk derse başla')
 assert.match(p.next.detail,/L şeklini/)
 assert.equal(p.next.guidedHref,p.next.href)
 const fromLesson=learningPath(empty(),basics)
 assert.equal(fromLesson.next.guidedHref,'#step:film:4')
 assert.equal(guidedHref('#theory:0'),'#step:theory:0')
 assert.equal(guidedHref('#real:abc'),'#step:real:abc')
 assert.equal(guidedHref('#exam:1'),'#step:exam:1')
 assert.equal(guidedHref('play.html?bot=1'),'play.html?bot=1')
 assert.equal(guidedHref('#camp'),'#camp')
 // Regression: legacy educational URL and direct no-hash entry both open
 // the one-action home rather than the catalogue (only library is a catalogue).
 const ui=readFileSync('academy-v19/coach6-app.mjs','utf8')
 assert.match(ui,/page==='home'\|\|page==='learn'\)learningHome\(param\)/)
 assert.match(ui,/page==='library'\)learn10\(param\)/)
 assert.match(ui,/function nextGuided\(\)\{const href=roadmapModel\(\).next.guidedHref/)
 const basic=readFileSync('academy-v19/app.js','utf8')
 assert.match(basic,/back.href=clean&&!libraryBasic\?'coach6.html#next':basicReturn/)
})
