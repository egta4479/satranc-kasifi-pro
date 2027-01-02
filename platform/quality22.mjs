import {createHash,randomUUID} from 'node:crypto'
import {library} from './tasks.mjs'
import {access,isPlayerMode} from './access.mjs'
import {isOperator} from './operator.mjs'
import {ensure} from './store.mjs'
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex')
const catalog=library.map(t=>({id:t.id,title:t.title,kind:t.id.startsWith('film-')?'lesson':'puzzle',hash:digest(t)}))
const byId=new Map(catalog.map(t=>[t.id,t])),libraryById=new Map(library.map(t=>[t.id,t]))
export async function createQuality(db){
 const {stmt,tx}=db
 await db.exec(`CREATE TABLE IF NOT EXISTS content_reviews(item TEXT PRIMARY KEY,hash TEXT NOT NULL,status TEXT NOT NULL,note TEXT NOT NULL,reviewer TEXT REFERENCES accounts(id) ON DELETE SET NULL,stamp BIGINT NOT NULL);
 CREATE TABLE IF NOT EXISTS subscription_requests(id TEXT PRIMARY KEY,school TEXT REFERENCES schools(id) ON DELETE CASCADE,plan TEXT NOT NULL,seats INTEGER NOT NULL,days INTEGER NOT NULL,status TEXT NOT NULL,created BIGINT NOT NULL,amount_minor BIGINT,reference TEXT,decided BIGINT,reviewer TEXT REFERENCES accounts(id) ON DELETE SET NULL);
 CREATE INDEX IF NOT EXISTS subscription_school ON subscription_requests(school,created);
 CREATE TABLE IF NOT EXISTS pilot_measurements(school TEXT REFERENCES schools(id) ON DELETE CASCADE,grp TEXT,phase TEXT,cohort_n INTEGER NOT NULL,correct INTEGER NOT NULL,stamp BIGINT NOT NULL,actor TEXT REFERENCES accounts(id) ON DELETE SET NULL,PRIMARY KEY(school,grp,phase));
 CREATE TABLE IF NOT EXISTS subscription_guard(id INTEGER PRIMARY KEY);
 INSERT INTO subscription_guard(id) VALUES(1) ON CONFLICT(id) DO NOTHING;`)
 const operator=async uid=>isOperator(uid)&&(await access(db,uid)).mode==='staff'
 async function admin(uid,school){
  const m=await stmt('SELECT data FROM members WHERE school=? AND k=?').get(school,uid)
  return m&&JSON.parse(m.data).role==='Yönetici'&&isPlayerMode((await access(db,uid)).mode)
 }
 async function command(uid,a,now=Date.now()){
  if(['pilotList','pilotSave'].includes(a.op)){
   const m=await stmt('SELECT data FROM members WHERE school=? AND k=?').get(a.school,uid)
   ensure(m&&['Yönetici','Öğretmen'].includes(JSON.parse(m.data).role)&&isPlayerMode((await access(db,uid)).mode),'Okul personeli yetkisi gerekli.')
   const school=await stmt('SELECT groups_json FROM schools WHERE id=?').get(a.school)
   const groups=JSON.parse(school.groups_json)
   if(a.op==='pilotList')return {rows:(await stmt('SELECT grp,phase,cohort_n,correct,stamp FROM pilot_measurements WHERE school=?').all(a.school)).filter(x=>groups.includes(x.grp)).map(x=>({...x,stamp:Number(x.stamp)}))}
   const n=Number(a.n),correct=Number(a.correct)
   ensure(groups.includes(a.group)&&['baseline','followup'].includes(a.phase)&&Number.isSafeInteger(n)&&n>=5&&n<=100&&Number.isSafeInteger(correct)&&correct>=0&&correct<=n*10,'En az 5 öğrenci, 10 soru ve geçerli sınıf gerekli.')
   return tx(async()=>{
    await stmt('SELECT id FROM schools WHERE id=?'+(db.postgres?' FOR UPDATE':'')).get(a.school)
    const baseline=await stmt("SELECT cohort_n FROM pilot_measurements WHERE school=? AND grp=? AND phase='baseline'").get(a.school,a.group)
    const followup=await stmt("SELECT cohort_n FROM pilot_measurements WHERE school=? AND grp=? AND phase='followup'").get(a.school,a.group)
    ensure(a.phase==='baseline'?(!followup||Number(followup.cohort_n)===n):baseline&&Number(baseline.cohort_n)===n,'Ön test ve son test aynı büyüklükteki katılımcı grubuyla yapılmalı.')
    await stmt('INSERT INTO pilot_measurements VALUES(?,?,?,?,?,?,?) ON CONFLICT(school,grp,phase) DO UPDATE SET cohort_n=excluded.cohort_n,correct=excluded.correct,stamp=excluded.stamp,actor=excluded.actor').run(a.school,a.group,a.phase,n,correct,now,uid)
    return {ok:true}
   })
  }
  if(a.op==='catalog'||a.op==='review'){
   ensure(await operator(uid),'Platform yöneticisi yetkisi gerekli.')
   if(a.op==='review'){
    const item=byId.get(a.id)
    ensure(item&&a.hash===item.hash&&['approved','revision'].includes(a.status)&&typeof a.note==='string'&&a.note.trim().length>=5&&a.note.length<=1000,'Güncel içerik ve antrenör değerlendirme notu gerekli.')
    await stmt('INSERT INTO content_reviews VALUES(?,?,?,?,?,?) ON CONFLICT(item) DO UPDATE SET hash=excluded.hash,status=excluded.status,note=excluded.note,reviewer=excluded.reviewer,stamp=excluded.stamp').run(item.id,item.hash,a.status,a.note.trim(),uid,now)
    return {ok:true}
   }
   const rows=await stmt('SELECT item,hash,status,note,stamp FROM content_reviews').all(),index=new Map(rows.map(r=>[r.item,r]))
   const all=catalog.map(t=>{const r=index.get(t.id);return {...t,status:r?.hash===t.hash?r.status:'pending',note:r?.hash===t.hash?r.note:''}})
   const kind=a.kind==='puzzle'?'puzzle':'lesson',query=String(a.query||'').toLocaleLowerCase('tr-TR').slice(0,100)
   const matches=all.filter(t=>t.kind===kind&&(!query||[t.id,t.title].some(x=>x.toLocaleLowerCase('tr-TR').includes(query))))
   const page=Math.min(Math.max(0,Number.isInteger(a.page)?a.page:0),Math.max(0,Math.ceil(matches.length/20)-1))
   return {total:matches.length,page,items:matches.slice(page*20,page*20+20).map(t=>({...t,fen:libraryById.get(t.id).fen,line:libraryById.get(t.id).line,steps:libraryById.get(t.id).steps||[]})),summary:Object.fromEntries(['pending','approved','revision'].map(k=>[k,all.filter(t=>t.status===k).length]))}
  }
  const op=await operator(uid)
  if(a.op==='orders'){
   ensure(op||await admin(uid,a.school),'Okul yöneticisi yetkisi gerekli.')
   const rows=op?await stmt('SELECT r.*,s.name FROM subscription_requests r JOIN schools s ON s.id=r.school ORDER BY r.created DESC LIMIT 200').all():await stmt('SELECT r.*,s.name FROM subscription_requests r JOIN schools s ON s.id=r.school WHERE r.school=? ORDER BY r.created DESC LIMIT 50').all(a.school)
   return {rows:rows.map(({reviewer,...r})=>({...r,created:Number(r.created),decided:r.decided?Number(r.decided):null,amount_minor:r.amount_minor===null?null:Number(r.amount_minor)}))}
  }
  return tx(async()=>{
   await stmt('SELECT id FROM subscription_guard WHERE id=1'+(db.postgres?' FOR UPDATE':'')).get()
   if(a.op==='request'){
    ensure(await admin(uid,a.school),'Okul yöneticisi yetkisi gerekli.')
    const seats=Number(a.seats),days=Number(a.days)
    ensure(['Okul','Kulüp'].includes(a.plan)&&Number.isSafeInteger(seats)&&seats>=1&&seats<=10000&&[30,365].includes(days),'Plan, süre veya kontenjan geçersiz.')
    ensure(!(await stmt("SELECT id FROM subscription_requests WHERE school=? AND status='pending'").get(a.school)),'Önce mevcut talep sonuçlandırılmalı.')
    const id=randomUUID();await stmt('INSERT INTO subscription_requests(id,school,plan,seats,days,status,created) VALUES(?,?,?,?,?,?,?)').run(id,a.school,a.plan,seats,days,'pending',now)
    return {id}
   }
   ensure(op&&['confirm','cancel'].includes(a.op),'Platform yöneticisi yetkisi gerekli.')
   const row=await stmt('SELECT * FROM subscription_requests WHERE id=?').get(a.id)
   ensure(row?.status==='pending','Bu talep zaten sonuçlanmış veya bulunamadı.')
   if(a.op==='cancel'){await stmt('UPDATE subscription_requests SET status=?,decided=?,reviewer=? WHERE id=?').run('cancelled',now,uid,row.id);return {ok:true}}
   const amount=Number(a.amountMinor),reference=String(a.reference||'').trim()
   ensure(Number.isSafeInteger(amount)&&amount>0&&amount<=1000000000&&/^[A-Za-z0-9._/-]{4,80}$/.test(reference),'Doğrulanmış banka/fatura referansı ve kuruş tutarı gerekli.')
   ensure(!(await stmt("SELECT id FROM subscription_requests WHERE reference=? AND status='paid'").get(reference)),'Ödeme referansı daha önce kullanıldı.')
   // Lock the school before checking capacity; the normal school write path also locks it.
   ensure(await stmt('SELECT id FROM schools WHERE id=?'+(db.postgres?' FOR UPDATE':'')).get(row.school),'Okul bulunamadı.')
   const count=Number((await stmt('SELECT COUNT(*) AS n FROM kids WHERE school=?').get(row.school)).n)
   const old=await stmt('SELECT * FROM licenses WHERE school=?').get(row.school)
   const end=old?Date.parse(old.expires+'T23:59:59+03:00'):0
   ensure(row.seats>=count&&(!(end>now)||row.seats>=Number(old.seats)),'Kontenjan mevcut lisans veya öğrenci sayısından düşük.')
   const expires=new Date(Math.max(now,end||0)+Number(row.days)*86400000+3*3600000).toISOString().slice(0,10)
   await stmt('INSERT INTO licenses VALUES(?,?,?,?) ON CONFLICT(school) DO UPDATE SET seats=excluded.seats,expires=excluded.expires,plan=excluded.plan').run(row.school,row.seats,expires,row.plan)
   await stmt('UPDATE subscription_requests SET status=?,amount_minor=?,reference=?,decided=?,reviewer=? WHERE id=?').run('paid',amount,reference,now,uid,row.id)
   return {ok:true,expires}
  })
 }
 return {command}
}
