import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {assignmentHref,studyHref} from './shell.mjs'

const school='2d6a9deb-6397-4666-b64a-ec1c3c5e8d01'
const id='8c406b02-a59e-43da-82e2-7a7f658f71f2'
const data={schools:[{id:school,name:'Örnek okul',live:true}],assignments:[{id,school,schoolName:'Örnek okul',title:'Mat ödevi',due:'2099-01-01',completed:false},{id:'be0ae177-e8bd-4e37-96d9-2279c999a2c6',school,schoolName:'Örnek okul',title:'Bitmiş ödev',due:'2099-01-01',completed:true}]}
class El{
 constructor(tag,cls='',text=''){this.tagName=tag;this.className=cls;this.textContent=text;this.children=[];this.isConnected=true}
 append(...c){this.children.push(...c.filter(Boolean))}
 replaceChildren(...c){this.children=c}
 setAttribute(k,v){this[k]=v}
 scrollIntoView(){this.scrolled=true}
}
const $=(...a)=>new El(...a),add=(e,...c)=>{e.append(...c);return e}
const txt=t=>$('p','',t),h=(t,n)=>$('h'+n,'',t),link=(t,href,cls)=>Object.assign($('a',cls,t),{href}),go=(t,to)=>link(t,'#'+to),btn=(t,fn)=>Object.assign($('button','',t),{onclick:fn}),row=(...a)=>add($('div'),...a)
function renderFixture(scope='personal',mode='student',guest=false){
 const source=readFileSync('academy-v19/coach6-app.mjs','utf8'),code=source.slice(source.indexOf('function studentHomework('),source.indexOf('function learningHome('))
 let calls=0
 const ctx={$,add,txt,h,link,go,btn,row,window:{proTraining:{scope,mode,guest}},assignmentHref,studyHref,queueMicrotask,fetch:async()=>{calls++;return {ok:true,json:async()=>data}}}
 runInNewContext(code+'\nthis.render=studentHomework;',ctx)
 return {render:ctx.render,calls:()=>calls}
}
const elements=e=>[e,...e.children.flatMap(elements)]
test('Education renders pending and finished teacher assignments, deep links and live class; no guest request',async()=>{
 const fixture=renderFixture(school),box=fixture.render(false,true)
 await new Promise(r=>setImmediate(r))
 assert.ok(box.scrolled)
 assert.ok(elements(box).some(x=>x.textContent==='1 ödev seni bekliyor.'))
 assert.ok(elements(box).some(x=>x.href===assignmentHref(school,id,school)))
 assert.ok(elements(box).some(x=>x.textContent==='Tamamlanan ödevler (1)'))
 assert.ok(elements(box).some(x=>x.textContent.includes('Canlı sınıf dersine katıl')))
 const guest=renderFixture('guest','student',true);assert.equal(guest.render(),null);assert.equal(guest.calls(),0)
})
test('Student progress integrates verified assignment completion without changing study records',async()=>{
 const box=renderFixture().render(true)
 await new Promise(r=>setImmediate(r))
 const nodes=elements(box)
 assert.ok(nodes.some(x=>x.textContent==='1 / 2 ödev tamamlandı.'))
 assert.ok(nodes.some(x=>x.tagName==='progress'&&x.max===2&&x.value===1))
 assert.ok(nodes.some(x=>x.href==='#learn:odevler'))
 assert.ok(nodes.some(x=>x.href===studyHref(school,'skills')))
})
