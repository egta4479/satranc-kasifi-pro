import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {launch} from './server.mjs'
import {invitationLink,parseInvitation} from '../lib/onboarding.mjs'
import {rosterNames} from '../lib/roster-import.mjs'
import QRCode from '../vendor/qr/index.js'
test('Excel CSV nickname import and private invitation link + QR',()=>{
 assert.deepEqual(rosterNames('\uFEFF"Takma ad"\r\n"Mavi At"\r\nYeşil Kale'),['Mavi At','Yeşil Kale'])
 assert.throws(()=>rosterNames('Ad;E-posta\nMavi;abc'))
 assert.throws(()=>rosterNames('Mavi\nmavi'))
 const code=crypto.randomUUID()+'.'+crypto.randomUUID()
 const link=invitationLink('https://school.example.test',{code,role:'Öğretmen'})
 assert.equal(new URL(link).search,'')
 assert.deepEqual(parseInvitation(new URL(link).hash),{code,role:'Öğretmen'})
 assert.equal(parseInvitation('#invite=no&role=Veli'),null)
 const q=new QRCode(-1,0);q.addData(link);q.make()
 assert.ok(q.getModuleCount()>21);assert.equal(q.isDark(0,0),true)
})
test('Atomic onboarding, role-scoped one-use admissions, teacher bulk invitations and class changes',async t=>{
 const {server,state}=await launch({authTest:true})
 if(!server.listening)await once(server,'listening')
 t.after(()=>server.close())
 const base='http://127.0.0.1:'+server.address().port
 async function post(path,a,cookie=''){
  const r=await fetch(base+path,{method:'POST',headers:{origin:base,cookie,'Content-Type':'application/json'},body:JSON.stringify(a)})
  return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]}
 }
 const password='synthetic-onboarding-test!'
 const auth=(handle,admission,op='register')=>post('/api/auth',{op,handle,password,admission})
 const create={kind:'create',name:'Yönetici',schoolName:'Deneme Okulu',adultConfirmed:true}
 const own=await auth('new-owner',create)
 assert.equal(own.status,200);assert.equal(own.data.school.role,'Yönetici');assert.ok(own.data.recovery)
 const id=own.data.school.id,owner=own.cookie
 let school=(await post('/api/school',{op:'read',school:id},owner)).data
 async function act(op,ext={},cookie=owner,expected=200){
  const result=await post('/api/school',{op,school:id,rev:school.rev,...ext},cookie)
  assert.equal(result.status,expected,JSON.stringify(result.data))
  school=(await post('/api/school',{op:'read',school:id},owner)).data
  return result.data
 }
 await act('group',{name:'2A'});await act('group',{name:'2B'})
 await act('kid',{group:'2A',name:'Kale\nAt\nFil'})
 const [kale,at,fil]=school.kids
 await act('invite',{role:'Öğretmen'})
 const teacherCode=school.invites.find(i=>i.role==='Öğretmen').code
 const join=(role,code,confirmed=true)=>({kind:'join',role,code,name:'Takma Ad',adultConfirmed:confirmed})
 const wrong=await auth('wrong-role',join('Oyuncu',teacherCode))
 assert.equal(wrong.status,400);assert.equal(await state.stmt('SELECT id FROM accounts WHERE handle=?').get('wrong-role'),undefined)
 assert.equal((await auth('not-confirmed',join('Öğretmen',teacherCode,false))).status,400)
 const teacher=await auth('new-teacher',join('Öğretmen',teacherCode))
 assert.equal(teacher.status,200);assert.equal(teacher.data.school.role,'Öğretmen')
 const reused=await auth('reuse-code',join('Öğretmen',teacherCode))
 assert.equal(reused.status,400);assert.equal(await state.stmt('SELECT id FROM accounts WHERE handle=?').get('reuse-code'),undefined)
 school=(await post('/api/school',{op:'read',school:id},owner)).data
 await act('invite',{role:'Öğretmen'},teacher.cookie,400)
 await act('batchInvite',{group:'2A',role:'Oyuncu'},teacher.cookie)
 assert.equal(school.invites.filter(i=>i.role==='Oyuncu').length,3)
 await act('batchInvite',{group:'2A',role:'Oyuncu'},teacher.cookie)
 assert.equal(school.invites.filter(i=>i.role==='Oyuncu').length,3)
 const code=school.invites.find(i=>i.kid===kale.id).code
 const child=await auth('new-student',join('Oyuncu',code))
 assert.equal(child.status,200);assert.equal(child.data.school.role,'Oyuncu')
 const membership=await post('/api/school',{op:'list'},child.cookie)
 assert.equal(membership.data.list[0].role,'Oyuncu')
 school=(await post('/api/school',{op:'read',school:id},owner)).data
 await act('batchInvite',{group:'2A',role:'Oyuncu'},teacher.cookie)
 assert.equal(school.invites.filter(i=>i.role==='Oyuncu').length,2)
 await act('moveKid',{kid:kale.id,group:'2B'},teacher.cookie)
 assert.equal(school.kids.find(k=>k.id===kale.id).group,'2B')
 await act('moveKid',{kid:kale.id,group:'2A'},child.cookie,400)
 await act('batchInvite',{group:'2A',role:'Veli'},child.cookie,400)
 await act('invite',{role:'Veli',kid:kale.id},teacher.cookie,400)
 await act('batchInvite',{group:'2A',role:'Veli'},teacher.cookie,400)
 const parentCode=id+'.'+crypto.randomUUID()
 await state.stmt('INSERT INTO invites(school,k,data) VALUES(?,?,?)').run(id,parentCode,JSON.stringify({code:parentCode,role:'Veli',kid:kale.id,until:Date.now()+60000}))
 assert.equal(parseInvitation('#invite='+parentCode+'&role=Veli'),null)
 const parent=await auth('existing-parent',{kind:'personal',adultConfirmed:true})
 assert.equal(parent.status,200)
 assert.equal((await auth('existing-parent',join('Veli',parentCode),'login')).status,400)
 const linked=await auth('new-parent',join('Veli',parentCode))
 assert.equal(linked.status,400)
 assert.equal(await state.stmt('SELECT id FROM accounts WHERE handle=?').get('new-parent'),undefined)
 assert.equal((await post('/api/school',{op:'join',code:parentCode,name:'Eski davet'},parent.cookie)).status,400)
 assert.ok(!(await post('/api/school',{op:'read',school:id},owner)).data.invites.some(x=>x.role==='Veli'))
 assert.equal((await auth('new-personal',{kind:'personal',adultConfirmed:true})).status,200)
 assert.equal((await auth('without-confirm',{kind:'personal'})).status,400)
 const expired=school.invites.find(i=>i.kid===at.id&&i.role==='Oyuncu')
 // Simulate expiration without waiting.
 await state.stmt('UPDATE invites SET data=? WHERE school=? AND k=?').run(JSON.stringify({...expired,until:1}),id,expired.code)
 assert.equal((await auth('expired-user',join('Oyuncu',expired.code))).status,400)
 assert.equal(await state.stmt('SELECT id FROM accounts WHERE handle=?').get('expired-user'),undefined)
 const invalid=await auth('invalid-school',{...create,schoolName:''})
 assert.equal(invalid.status,400)
})
