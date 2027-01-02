import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {launch} from './server.mjs'
import {store} from './store.mjs'
import {access,setupAccess,migrateCommunities} from './access.mjs'
import {issue} from './license.mjs'
const password='synthetic-role-isolation-test!'
const create={kind:'create',name:'Yönetici Takma Adı',schoolName:'Rol Test Okulu',adultConfirmed:true}
const personal={kind:'personal',adultConfirmed:true}
const join=(role,code)=>({kind:'join',role,code,name:'Takma Ad',adultConfirmed:true})
test('Unified players manage only their own communities; invite, membership and license isolation',{timeout:25000},async t=>{
 const {server,state}=await launch({authTest:true})
 if(!server.listening)await once(server,'listening')
 t.after(()=>server.close())
 const origin='http://127.0.0.1:'+server.address().port
 const priorOp=process.env.PRO_ADMIN_ACCOUNT_ID,priorKey=process.env.LICENSE_KEY
 t.after(()=>{if(priorOp==null)delete process.env.PRO_ADMIN_ACCOUNT_ID;else process.env.PRO_ADMIN_ACCOUNT_ID=priorOp;if(priorKey==null)delete process.env.LICENSE_KEY;else process.env.LICENSE_KEY=priorKey})
 async function post(path,a,cookie=''){
  const res=await fetch(origin+path,{method:'POST',headers:{origin,cookie,'Content-Type':'application/json'},body:JSON.stringify(a)})
  return {status:res.status,data:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]}
 }
 const auth=(handle,admission,op='register',extra={})=>post('/api/auth',{op,handle,password,admission,...extra})
 const owner=await auth('auth-owner',create);assert.equal(owner.status,200);assert.equal(owner.data.mode,'student');assert.equal(owner.data.canCreate,true)
 const school=owner.data.school.id
 let s=(await post('/api/school',{op:'read',school},owner.cookie)).data
 async function act(op,x={},u=owner,status=200){
  const r=await post('/api/school',{op,school,rev:s.rev,...x},u.cookie);assert.equal(r.status,status,JSON.stringify(r.data))
  s=(await post('/api/school',{op:'read',school},owner.cookie)).data
  return r.data
 }
 await act('invite',{role:'Öğretmen'});const teacherCode=s.invites[0].code
 const learner=await auth('auth-student',personal);assert.equal(learner.data.mode,'student');assert.equal(learner.data.canCreate,true)
 const learnerId=(await state.stmt('SELECT id FROM accounts WHERE handle=?').get('auth-student')).id
 // A player cannot claim management rights without an actual invitation.
 assert.equal((await auth('auth-student',undefined,'login',{expectedMode:'staff'})).status,400)
 assert.deepEqual((await post('/api/school',{op:'list'},learner.cookie)).data.list,[])
 assert.equal((await post('/api/school',{op:'read',school},learner.cookie)).status,400)
 assert.equal((await post('/api/school',{op:'join',code:school+'.invalid',name:'Sahte'},learner.cookie)).status,400)
 const own=await post('/api/school',{op:'create',name:'Oyuncunun Kulübü',nick:'Takma Ad'},learner.cookie)
 assert.equal(own.status,200);assert.equal(own.data.me.role,'Yönetici')
 const teacher=await auth('auth-teacher',personal)
 assert.equal(teacher.data.mode,'student');assert.equal(teacher.data.canCreate,true)
 assert.equal((await post('/api/school',{op:'join',code:teacherCode,name:'Yönetici'},teacher.cookie)).status,200)
 assert.equal((await post('/api/school',{op:'join',code:teacherCode,name:'Tekrar'},learner.cookie)).status,400)
 s=(await post('/api/school',{op:'read',school},owner.cookie)).data
 await act('invite',{role:'Öğretmen'},teacher,400)
 // Teacher can create a class, add all students, and get student invite links (legacy withParent is ignored) atomically.
 const enrolled=await act('enroll',{newGroup:true,group:'2A',name:'Mavi At\nBeyaz Kale',withParent:true},teacher)
 assert.equal(enrolled.enrollment.kids.length,2)
 assert.equal(enrolled.enrollment.invites.length,2)
 assert.equal(enrolled.members.length,0)
 const kid=enrolled.enrollment.kids[0].id
 const studentCode=enrolled.enrollment.invites.find(i=>i.kid===kid&&i.role==='Oyuncu').code
 const parentCode=school+'.'+crypto.randomUUID()
 await state.stmt('INSERT INTO invites(school,k,data) VALUES(?,?,?)').run(school,parentCode,JSON.stringify({code:parentCode,role:'Veli',kid,until:Date.now()+60000}))
 assert.equal((await auth('auth-teacher',join('Oyuncu',studentCode),'login')).status,400)
 assert.equal((await post('/api/school',{op:'join',code:parentCode,name:'Sahte Veli'},learner.cookie)).status,400)
 assert.equal((await post('/api/school',{op:'join',code:studentCode,name:'Mavi At'},learner.cookie)).status,200)
 assert.equal((await auth('auth-parent',join('Veli',parentCode))).status,400)
 assert.equal(await state.stmt('SELECT id FROM accounts WHERE handle=?').get('auth-parent'),undefined)
 const parent=await auth('legacy-parent',personal)
 const parentId=(await state.stmt('SELECT id FROM accounts WHERE handle=?').get('legacy-parent')).id
 await state.stmt('UPDATE account_modes SET mode=? WHERE account=?').run('parent',parentId)
 assert.equal((await auth('legacy-parent',undefined,'login')).status,403)
 assert.equal((await post('/api/school',{op:'list'},parent.cookie)).status,401)
 assert.ok(await state.stmt('SELECT id FROM accounts WHERE id=?').get(parentId))
 s=(await post('/api/school',{op:'read',school},owner.cookie)).data
 const learnerView=await act('read',{},learner)
 assert.equal(learnerView.me.role,'Oyuncu');assert.equal(learnerView.members.length,0);assert.equal(learnerView.invites.length,0);assert.equal(learnerView.audit.length,0);assert.equal(learnerView.license,null);assert.equal(learnerView.kids.length,1);assert.equal(learnerView.groups.length,0)
 await act('enroll',{newGroup:true,group:'Yasak',name:'Sahte'},learner,400)
 await act('batchInvite',{group:'2A',role:'Veli'},learner,400)
 await act('invite',{role:'Öğretmen'},learner,400)
 // Same account owns one community and plays as a member of another.
 const other=(await auth('auth-other-owner',{...create,schoolName:'Diğer Okul'})).data.school.id
 assert.equal((await post('/api/school',{op:'list'},learner.cookie)).data.list.length,2)
 assert.equal((await post('/api/school',{op:'read',school:other},learner.cookie)).status,400)
 assert.equal((await post('/api/pro/report',{scope:other},learner.cookie)).status,403)
 assert.equal((await post('/api/play',{op:'schoolPolicy',school:other,enabled:true,cross:true},learner.cookie)).status,400)
 process.env.PRO_ADMIN_ACCOUNT_ID=learnerId
 assert.equal((await (await fetch(origin+'/api/session',{headers:{cookie:learner.cookie}})).json()).operator,false)
 assert.equal((await post('/api/pro/admin',{op:'overview'},learner.cookie)).status,403)
 await act('quickInvite',{group:'2A'},teacher)
 const quick=s.invites.find(i=>i.role==='Oyuncu'&&!i.kid)
 const guest=await auth('auth-quick',personal)
 assert.equal((await post('/api/school',{op:'join',code:quick.code,name:'Yeni Oyuncu'},guest.cookie)).status,200)
 assert.equal((await post('/api/school',{op:'join',code:quick.code,name:'Tekrar'},learner.cookie)).status,400)
 s=(await post('/api/school',{op:'read',school},owner.cookie)).data
 // License failure must roll back new class, students AND invites.
 process.env.LICENSE_KEY=crypto.randomUUID()+crypto.randomUUID()
 await act('license',{code:issue(school,3,'2099-12-31')})
 const before={groups:s.groups.length,kids:s.kids.length,invites:s.invites.length}
 await act('enroll',{newGroup:true,group:'2B',name:'Kırmızı Fil',withParent:true},teacher,400)
 assert.deepEqual({groups:s.groups.length,kids:s.kids.length,invites:s.invites.length},before)
 // Revoking the student's school affiliation may not unlock a different account role.
 const member=s.members.find(m=>m.kid===kid&&m.role==='Oyuncu')
 await act('revoke',{id:member.id})
 assert.equal((await access(state.db,learnerId)).mode,'student')
 assert.equal((await post('/api/school',{op:'create',name:'Yeni Kulüp',nick:'Oyuncu'},learner.cookie)).status,200)
})
test('Migration pins existing accounts at least privilege and preserves mixed-role data',async t=>{
 const state=await store(':memory:')
 t.after(()=>state.db.close())
 const db=state.db
 for(const id of ['old-student','old-admin','old-parent','old-unlinked','old-mixed'])await state.stmt('INSERT INTO accounts VALUES(?,?,?,?)').run(id,id,'x','x')
 for(const school of ['school-a','school-b'])await state.stmt('INSERT INTO schools VALUES(?,?,?,?)').run(school,school,'[]',1)
 for(const [id,school,role] of [['old-student','school-a','Oyuncu'],['old-admin','school-a','Yönetici'],['old-parent','school-a','Veli'],['old-mixed','school-a','Oyuncu'],['old-mixed','school-b','Öğretmen']])await state.stmt('INSERT INTO members(school,k,data) VALUES(?,?,?)').run(school,id,JSON.stringify({uid:id,id:crypto.randomUUID(),role,name:id}))
 await setupAccess(db)
 await db.stmt('DELETE FROM community_migrations').run()
 await migrateCommunities(db)
 await migrateCommunities(db)
 assert.equal((await access(db,'old-student')).mode,'student')
 assert.deepEqual(await access(db,'old-admin'),{mode:'staff',canCreate:true,accountType:'player'})
 assert.equal((await access(db,'old-parent')).mode,'parent')
 assert.equal((await access(db,'old-unlinked')).mode,'student')
 assert.equal((await access(db,'old-mixed')).mode,'student')
 assert.equal((await state.command('old-mixed',{op:'list'})).list.length,1)
 assert.equal(await state.authorized('old-mixed','school-b'),false)
 assert.equal((await state.stmt('SELECT COUNT(*) AS n FROM members').get()).n,4)
 assert.equal((await state.stmt('SELECT COUNT(*) AS n FROM community_membership_archive').get()).n,1)
})
