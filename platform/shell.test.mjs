import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {readFileSync,readdirSync} from 'node:fs'
import {launch} from './server.mjs'
import {shellLinks,academyLinks,academyActive,isProgress,studyHref,rootHref,assignmentHref} from './shell.mjs'

const school='2d6a9deb-6397-4666-b64a-ec1c3c5e8d01'
test('Shared shell navigation is role-safe and preserves academy scope',()=>{
 const student=shellLinks({logged:true,role:'student',scope:school})
 assert.deepEqual(student.map(x=>x.name),['Ana Sayfa','Eğitimim','Maç Yap','Turnuvalar','Topluluklar','Gelişimim','Ayarlar'])
 assert.equal(student.find(x=>x.id==='academy').href,studyHref(school))
 assert.equal(student.find(x=>x.id==='progress').href,studyHref(school,'skills'))
 assert.equal(student.find(x=>x.id==='settings').href,studyHref(school,'settings'))
 assert.equal(new URL(student.find(x=>x.id==='tournaments').href,'http://localhost').searchParams.get('section'),'tournaments')
 assert.equal(new URL(student.find(x=>x.id==='tournaments').href,'http://localhost').searchParams.get('school'),school)
 const parent=shellLinks({logged:true,role:'parent'})
 assert.ok(!parent.some(x=>['academy','play','progress'].includes(x.id)))
 assert.deepEqual(parent.map(x=>x.id),['home'])
 assert.ok(shellLinks({logged:true,role:'staff'}).some(x=>x.name==='Topluluklar'))
 const guest=shellLinks({logged:false,role:'staff'})
 assert.deepEqual(guest.map(x=>x.id),student.filter(x=>x.id!=='school').map(x=>x.id))
 assert.equal(guest.find(x=>x.id==='academy').href,studyHref('guest'))
 assert.equal(guest.find(x=>x.id==='home').href,'/?guest=1')
 assert.equal(rootHref({view:'school',school:'../../secret'}),'/?view=school')
 const assignment='12345678-1234-4321-8123-123456789123'
 assert.equal(assignmentHref(school,assignment),'/?view=school&section=assignments&school='+school+'&assignment='+assignment)
 assert.match(assignmentHref(school,assignment,school),/return=/)
 assert.equal(assignmentHref(school,'../../secret'),'/?view=school&section=assignments&school='+school)
 assert.equal(studyHref('../staff'),' /learn/personal/coach6.html#learn'.trim())
 assert.equal(academyActive('film'),'library');assert.equal(academyActive('quest'),'library')
 assert.equal(isProgress('skills'),true)
 assert.equal(new Set(academyLinks.map(x=>x.id)).size,academyLinks.length)
 assert.ok(academyLinks.every(x=>!x.name.includes('Veli')))
 assert.deepEqual(academyLinks.map(x=>x.route),['learn','library'])
 assert.equal(academyActive('home'),'learn');assert.equal(academyActive('step'),'learn');assert.equal(academyActive('real'),'library')
})

test('Academy documents and root serve the same shell assets; original study routes remain protected', {timeout:12000},async t=>{
 const {server,sockets}=await launch({authTest:true})
 if(!server.listening)await once(server,'listening')
 t.after(()=>{for(const w of sockets.clients)w.terminate();server.close()})
 const url='http://127.0.0.1:'+server.address().port
 const get=(path,opts)=>fetch(url+path,opts)
 const main=await (await get('/')).text()
 assert.match(main,/href="\/shell\.css(?:\?v=2.3.0)?"/)
 const files=readdirSync('academy-v19').filter(f=>f.endsWith('.html'))
 assert.equal(files.length,7)
 for(const file of files){
  const r=await get('/learn/guest/'+file);assert.equal(r.status,200)
  const html=await r.text();assert.match(html,/src="\/shell\.mjs(?:\?v=2.3.0)?"/);assert.match(html,/href="\/shell\.css(?:\?v=2.3.0)?"/)
  assert.match(html,/src="profiles14\.js(?:\?v=2.3.0)?"/)
 }
 const module=await get('/shell.mjs');assert.equal(module.status,200);assert.match(await module.text(),/customElements\.define\('kasif-navigation'/)
 const css=await get('/shell.css');assert.equal(css.status,200);assert.match(await css.text(),/\.kasif-top-nav/)
 const guest=await (await get('/learn/guest/profiles14.js')).text();assert.match(guest,/"logged":false/);assert.match(guest,/"scope":"guest"/)
 assert.equal((await get('/learn/personal/profiles14.js')).status,401)
 assert.equal((await get('/learn/'+school+'/coach6.html',{redirect:'manual'})).status,302)
 const register=await get('/api/auth',{method:'POST',headers:{origin:url,'content-type':'application/json'},body:JSON.stringify({op:'register',handle:'shell-learner',password:'test-shell-2026-pass!'})})
 assert.equal(register.status,200);const cookie=register.headers.get('set-cookie').split(';')[0]
 const boot=await (await get('/learn/personal/profiles14.js',{headers:{cookie}})).text();assert.match(boot,/"mode":"student"/);assert.match(boot,/"logged":true/)
 assert.match(boot,/kasif-navigation/)
 for(const file of ['coach6.html','coach6-app.mjs?v=2.3.0','library-index.mjs?v=2.3.0','pro-training.css?v=2.3.0','profiles14.js?v=2.3.0']){
  const response=await get('/learn/guest/'+file);assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store',file)
 }
 const entry=await (await get('/learn/guest/coach6.html')).text()
 assert.match(entry,/coach6-app\.mjs\?v=2\.3\.0/)
 const library=await (await get('/learn/guest/library-index.mjs?v=2.3.0')).text()
 assert.match(library,/Temel kurallar/);assert.match(library,/Taktik ve mat/)
 const rootCSS=readFileSync('platform/shell.css','utf8');assert.match(rootCSS,/focus-visible/)
})
