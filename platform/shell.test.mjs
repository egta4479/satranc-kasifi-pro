import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {readFileSync,readdirSync} from 'node:fs'
import {launch} from './server.mjs'
import {shellLinks,academyLinks,academyActive,isProgress,studyHref,rootHref} from './shell.mjs'

const school='2d6a9deb-6397-4666-b64a-ec1c3c5e8d01'
test('Shared shell navigation is role-safe and preserves academy scope',()=>{
 const student=shellLinks({logged:true,role:'student',scope:school})
 assert.deepEqual(student.map(x=>x.name),['Ana sayfa','Satranç öğren','Satranç oyna','Turnuvalar','Sınıfım','Gelişimim','Hesabım'])
 assert.equal(student.find(x=>x.id==='academy').href,studyHref(school))
 assert.equal(student.find(x=>x.id==='progress').href,studyHref(school,'skills'))
 assert.equal(new URL(student.find(x=>x.id==='tournaments').href,'http://localhost').searchParams.get('section'),'tournaments')
 assert.equal(new URL(student.find(x=>x.id==='school').href,'http://localhost').searchParams.get('school'),school)
 const parent=shellLinks({logged:true,role:'parent'})
 assert.ok(!parent.some(x=>['academy','play','progress'].includes(x.id)))
 assert.ok(parent.some(x=>x.name==='Çocuğum'))
 assert.ok(shellLinks({logged:true,role:'staff'}).some(x=>x.name==='Okul yönetimi'))
 const guest=shellLinks({logged:false,role:'staff'})
 assert.ok(!guest.some(x=>['school','tournaments','settings'].includes(x.id)))
 assert.equal(guest.find(x=>x.id==='academy').href,studyHref('guest'))
 assert.equal(guest.find(x=>x.id==='home').href,'/?guest=1')
 assert.equal(rootHref({view:'school',school:'../../secret'}),'/?view=school')
 assert.equal(studyHref('../staff'),' /learn/personal/coach6.html#learn'.trim())
 assert.equal(academyActive('film'),'library');assert.equal(academyActive('quest'),'library')
 assert.equal(isProgress('skills'),true)
 assert.equal(new Set(academyLinks.map(x=>x.id)).size,academyLinks.length)
 assert.ok(academyLinks.every(x=>!x.name.includes('Veli')))
 assert.deepEqual(academyLinks.map(x=>x.route),['learn','library','parent'])
 assert.equal(academyActive('home'),'learn');assert.equal(academyActive('step'),'learn');assert.equal(academyActive('real'),'library')
})

test('Academy documents and root serve the same shell assets; original study routes remain protected', {timeout:12000},async t=>{
 const {server,sockets}=await launch()
 if(!server.listening)await once(server,'listening')
 t.after(()=>{for(const w of sockets.clients)w.terminate();server.close()})
 const url='http://127.0.0.1:'+server.address().port
 const get=(path,opts)=>fetch(url+path,opts)
 const main=await (await get('/')).text()
 assert.match(main,/href="\/shell\.css"/)
 const files=readdirSync('academy-v19').filter(f=>f.endsWith('.html'))
 assert.equal(files.length,7)
 for(const file of files){
  const r=await get('/learn/guest/'+file);assert.equal(r.status,200)
  const html=await r.text();assert.match(html,/src="\/shell\.mjs"/);assert.match(html,/href="\/shell\.css"/)
  assert.match(html,/src="profiles14\.js"/)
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
 const rootCSS=readFileSync('platform/shell.css','utf8');assert.match(rootCSS,/focus-visible/)
})
