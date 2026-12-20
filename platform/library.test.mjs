import {test} from 'node:test'
import assert from 'node:assert/strict'
import {LIBRARY,libraryPage,libraryChildPath,libraryLeaves,searchLibrary,libraryParentForRoute,filmLibraryPath,pageSize} from '../academy-v19/library-index.mjs'
import {films} from '../academy-v19/lessons12.mjs'
import {lessons} from '../academy-v19/mastery-lessons.mjs'
import {FOUNDATION} from '../academy-v19/roadmap.mjs'
import {readFileSync} from 'node:fs'

test('Library landing shows only six distinct topics with bounded folder navigation',()=>{
 assert.deepEqual(LIBRARY.map(n=>n.id),['temel','taktik','acilis','final','strateji','antrenman'])
 assert.equal(libraryPage('').children.length,6);assert.equal(pageSize,8)
 const traverse=(path='')=>{
  const page=libraryPage(path);assert.ok(page,path)
  for(const item of page.children){
   if(!item.children)continue
   const child=libraryChildPath(path,item)
   assert.equal(libraryPage(child).parent,path)
   traverse(child)
  }
  if(page.children.some(i=>i.children))assert.ok(page.children.length<=pageSize,path)
 }
 traverse()
 assert.equal(libraryPage('does-not-exist'),null)
})

test('All 103 films, 57 questions, 13 basic skills and every previous study tool remain reachable',()=>{
 const leaves=libraryLeaves()
 assert.equal(new Set(leaves.map(l=>l.to)).size,leaves.length)
 assert.deepEqual(leaves.filter(l=>l.type==='film').map(l=>l.film).sort((a,b)=>a-b),films.map((_,i)=>i))
 assert.deepEqual(leaves.filter(l=>l.type==='question').map(l=>l.question).sort(),lessons.map(l=>l.id).sort())
 assert.deepEqual(leaves.filter(l=>l.type==='basic').map(l=>l.to).sort(),FOUNDATION.map(t=>t.href+'&free=1').sort())
 const oldTools=['daily','adventure','camp','depth','stories','mylesson','think','plans16','predict','insights','academy.html','adaptive','basics.html','real','vision','strategy','finals','repertoire','deviation','room','errors','mastery.html','review','progress','tools']
 for(const to of oldTools)assert.ok(libraryParentForRoute(to),to)
 for(const category of ['', 'temel','acilis','taktik','usta','konu'])assert.ok(libraryPage(filmLibraryPath(category)),category)
 assert.ok(libraryPage('sorular').children.every(i=>libraryPage(i.to.slice('library:'.length))))
})

test('Turkish library search finds titles, topics and exercises without showing every item by default',()=>{
 assert.equal(searchLibrary('').length,0)
 assert.equal(searchLibrary('   ').length,0)
 assert.ok(searchLibrary('catal').some(x=>x.title==='At çatalı'))
 assert.ok(searchLibrary('SICILYA').some(x=>x.title==='Sicilya Savunması'))
 assert.equal(searchLibrary('lucena')[0].to,'listen:lucena')
 assert.ok(searchLibrary('oyun sonu').some(x=>x.to==='finals'))
 assert.equal(searchLibrary('xyz-no-match').length,0)
 assert.equal(libraryParentForRoute('film:18'),'acilis:dersler:yariacik')
})

test('New catalogue routing, pagination and basic lesson return are connected to the student UI',()=>{
 const ui=readFileSync('academy-v19/coach6-app.mjs','utf8')
 assert.match(ui,/page==='library'\)learn10\(param\)/)
 assert.match(ui,/items.slice\(page\*pageSize,\(page\+1\)\*pageSize\)/)
 assert.match(ui,/function library12\(param\)\{learn10\(filmLibraryPath\(param\)\)\}/)
 assert.match(ui,/libraryReturn\('film:'\+i\)/)
 const basic=readFileSync('academy-v19/app.js','utf8')
 assert.match(basic,/libraryBasic=guidedBasics&&studyParams.get\('free'\)==='1'/)
 assert.match(basic,/back.href=clean&&!libraryBasic\?'coach6.html#next':basicReturn/)
})

test('Rendering actual catalogue entry and interaction code exposes only selected topics and eight lesson cards at once',async()=>{
 const {runInNewContext}=await import('node:vm')
 const ui=readFileSync('academy-v19/coach6-app.mjs','utf8')
 const code=ui.slice(ui.indexOf('function libraryHref('),ui.indexOf('function parent10('))
 class El{
  constructor(tag,cls='',text=''){this.tagName=tag;this.className=cls;this.textContent=text;this.children=[];this.events={};this.value='';this.disabled=false}
  append(...items){this.children.push(...items)}
  replaceChildren(...items){this.children=items}
  setAttribute(k,v){this[k]=v}
  addEventListener(event,handler){this.events[event]=handler}
  scrollIntoView(){}
 }
 const V=new El('main'),$=(...args)=>new El(...args)
 const add=(parent,...items)=>{parent.append(...items.filter(Boolean));return parent}
 const link=(title,href,cls='btn')=>Object.assign($('a',cls,title),{href})
 const btn=(title,fn,cls='btn')=>Object.assign($('button',cls,title),{onclick:fn})
 const txt=t=>$('p','',t),h=(t,l=2)=>$('h'+l,'',t)
 const ctx={V,$,add,link,btn,txt,h,go:(t,to)=>link(t,'#'+to),intro:(t,d)=>add(V,h(t,1),txt(d)),icon10:()=>'',S:{get:()=>({})},libraryPage,libraryChildPath,libraryParentForRoute,searchLibrary,pageSize}
 runInNewContext(code+'\nthis.open=learn10;',ctx)
 const find=(node,cls)=>node.className===cls?node:node.children.map(x=>find(x,cls)).find(Boolean)
 ctx.open('');const root=find(V,'library-grid library-root-grid')
 assert.equal(root.children.length,6)
 assert.ok(root.children.every(x=>x.href.startsWith('#library:')))
 V.replaceChildren();ctx.open('acilis')
 const open=find(V,'library-grid')
 assert.equal(open.children.length,4)
 assert.ok(open.children.every(x=>/acilis|repertoire|deviation/.test(x.href)))
 V.replaceChildren();ctx.open('taktik:mat')
 const pages=find(V,'library-grid'),nav=find(V,'library-pager')
 assert.equal(pages.children.length,8);assert.equal(nav.children[0].disabled,true)
 const first=pages.children[0].href
 nav.children[2].onclick();assert.equal(pages.children.length,8)
 assert.notEqual(pages.children[0].href,first);assert.equal(nav.children[0].disabled,false)
 V.replaceChildren();ctx.open('ara')
 const input=find(V,'library-search'),results=find(V,'library-results')
 assert.equal(results.children.length,0)
 input.value='lucena';input.events.input()
 assert.equal(find(results,'library-grid').children[0].href,'#listen:lucena')
})
