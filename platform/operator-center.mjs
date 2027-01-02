import {randomUUID} from 'node:crypto'
import {Chess} from '../lib/chess.mjs'
import {ProError,uuid} from './progress-pro.mjs'

const DAY=86400000
const text=(v,min,max)=>typeof v==='string'&&v.trim().length>=min&&v.trim().length<=max&&!/\p{C}/u.test(v.replaceAll('\n','').replaceAll('\r',''))?v.trim():null
const require=(v,msg,status=400)=>{if(!v)throw new ProError(msg,status)}
const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max
const count=async(db,sql,...args)=>Number((await db.stmt(sql).get(...args)).n)
const idCheck=v=>typeof v==='string'&&uuid.test(v)
export async function setupCenter(db){
 await db.exec(`
 CREATE TABLE IF NOT EXISTS platform_center_log(id TEXT PRIMARY KEY,actor TEXT REFERENCES accounts(id) ON DELETE SET NULL,kind TEXT NOT NULL,target TEXT NOT NULL,stamp BIGINT NOT NULL);
 CREATE INDEX IF NOT EXISTS platform_center_log_stamp ON platform_center_log(stamp);
 CREATE TABLE IF NOT EXISTS platform_lessons(id TEXT PRIMARY KEY,title TEXT NOT NULL,fen TEXT NOT NULL,line TEXT NOT NULL,steps TEXT NOT NULL,level TEXT NOT NULL,status TEXT NOT NULL,revision INTEGER NOT NULL,stamp BIGINT NOT NULL);
 CREATE TABLE IF NOT EXISTS platform_center_settings(id INTEGER PRIMARY KEY,comm_paused INTEGER NOT NULL);
 INSERT INTO platform_center_settings VALUES(1,0) ON CONFLICT(id) DO NOTHING;
 CREATE TABLE IF NOT EXISTS platform_support(id TEXT PRIMARY KEY,account TEXT REFERENCES accounts(id) ON DELETE CASCADE,category TEXT NOT NULL,body TEXT NOT NULL,status TEXT NOT NULL,stamp BIGINT NOT NULL,resolved BIGINT);
 CREATE INDEX IF NOT EXISTS platform_support_account ON platform_support(account,stamp);
 CREATE TABLE IF NOT EXISTS platform_announcements(id TEXT PRIMARY KEY,title TEXT NOT NULL,body TEXT NOT NULL,audience TEXT NOT NULL,expires BIGINT NOT NULL,stamp BIGINT NOT NULL);
 `)
}
async function log(db,actor,kind,target){await db.stmt('INSERT INTO platform_center_log VALUES(?,?,?,?,?)').run(randomUUID(),actor,kind,target,Date.now())}
const lessonView=r=>({...r,line:JSON.parse(r.line),steps:JSON.parse(r.steps),revision:Number(r.revision),stamp:Number(r.stamp)})
export function validateLesson(a){
 const title=text(a.title,3,100),fen=text(a.fen,3,150)
 require(title&&fen&&['Temel','Orta','İleri'].includes(a.level),'Başlık, FEN ve seviye gerekli.')
 require(Array.isArray(a.line)&&a.line.length>=1&&a.line.length<=60&&a.line.every(m=>typeof m==='string'&&/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m)),'1–60 geçerli UCI hamlesi girin (ör. e2e4).')
 require(Array.isArray(a.steps)&&a.steps.length===a.line.length+1&&a.steps.every(s=>text(s,1,1000)),'Başlangıç ve her hamle için bir açıklama gerekli.')
 try{const c=new Chess(fen==='start'?undefined:fen);for(const m of a.line)c.move({from:m.slice(0,2),to:m.slice(2,4),promotion:m[4]})}catch{throw new ProError('FEN veya hamle dizisi satranç kurallarına uygun değil.')}
 return {title,fen,line:JSON.stringify(a.line),steps:JSON.stringify(a.steps.map(s=>s.trim())),level:a.level}
}
export async function centerAction(db,uid,a){
 const {stmt,tx}=db
 const now=Date.now(),lock=db.postgres?' FOR UPDATE':''
 if(a.op==='centerSettings')return {paused:await communicationPaused(db),envLocked:process.env.COMMUNICATION_PAUSED==='1',databasePaused:!!Number((await stmt('SELECT comm_paused FROM platform_center_settings WHERE id=1').get())?.comm_paused)}
 if(a.op==='communicationSet'){
  require(typeof a.paused==='boolean','Geçersiz iletişim tercihi.')
  return tx(async()=>{await stmt('UPDATE platform_center_settings SET comm_paused=? WHERE id=1').run(Number(a.paused));await log(db,uid,a.paused?'communicationPause':'communicationResume','platform');return {ok:true}})
 }
 if(a.op==='supportList'){
  const page=a.page??0;require(integer(page,0,10000),'Geçersiz sayfa.')
  return {total:await count(db,'SELECT COUNT(*) AS n FROM platform_support'),rows:(await stmt("SELECT t.id,t.category,t.body,t.status,t.stamp,t.resolved,a.handle FROM platform_support t JOIN accounts a ON a.id=t.account ORDER BY CASE WHEN t.status='open' THEN 0 ELSE 1 END,t.stamp DESC,t.id LIMIT 25 OFFSET ?").all(page*25)).map(supportView)}
 }
 if(a.op==='supportResolve'){
  require(idCheck(a.id)&&['resolved','closed'].includes(a.status),'Geçersiz destek işlemi.')
  return tx(async()=>{const r=await stmt("UPDATE platform_support SET status=?,resolved=? WHERE id=? AND status='open'").run(a.status,now,a.id);require(r.changes,'Açık destek talebi bulunamadı.',404);await log(db,uid,'supportResolve',a.id);return {ok:true}})
 }
 if(a.op==='analytics'){
  const roles=await stmt('SELECT mode,COUNT(*) AS n FROM account_modes GROUP BY mode').all()
  const rows=[]
  // Calendar days in Türkiye (UTC+3), not rolling 24-hour buckets.
  const midnight=Math.floor((now+10800000)/DAY)*DAY-10800000
  for(let i=6;i>=0;i--){
   const begin=midnight-i*DAY,end=begin+DAY
   rows.push({day:new Date(begin+10800000).toISOString().slice(0,10),games:await count(db,'SELECT COUNT(*) AS n FROM play_games WHERE closed>=? AND closed<?',begin,end),captcha:await count(db,"SELECT COUNT(*) AS n FROM auth_guard_events WHERE stamp>=? AND stamp<? AND kind='captcha-required'",begin,end)})
  }
  return {roles:Object.fromEntries(roles.map(r=>[r.mode,Number(r.n)])),days:rows,activeLearning:await count(db,'SELECT COUNT(DISTINCT account) AS n FROM pro_learning WHERE stamp>?',now-7*DAY),published:await count(db,"SELECT COUNT(*) AS n FROM platform_lessons WHERE status='published'")}
 }
 if(a.op==='accountDetail'){
  require(typeof a.handle==='string'&&/^[a-z0-9._-]{4,32}$/.test(a.handle),'Geçersiz kullanıcı.')
  const r=await stmt('SELECT id,handle FROM accounts WHERE handle=?').get(a.handle)
  require(r,'Hesap bulunamadı.',404)
  const institutions=await stmt('SELECT s.name,m.data FROM members m JOIN schools s ON s.id=m.school WHERE m.k=? ORDER BY s.name LIMIT 100').all(r.id)
  const sessions=await stmt('SELECT until FROM sessions WHERE account=? AND until>? ORDER BY until DESC LIMIT 100').all(r.id,now)
  return {handle:r.handle,institutions:institutions.map(x=>({name:x.name,role:JSON.parse(x.data).role})),sessions:sessions.map(x=>Number(x.until)),completedGames:await count(db,'SELECT COUNT(*) AS n FROM play_games WHERE closed>0 AND (white=? OR black=?)',r.id,r.id),activeGames:await count(db,'SELECT COUNT(*) AS n FROM play_games WHERE closed=0 AND (white=? OR black=?)',r.id,r.id),learningRecords:await count(db,'SELECT COUNT(*) AS n FROM pro_learning WHERE account=?',r.id)}
 }
 if(a.op==='schoolDetail'||a.op==='schoolRename'){
  require(idCheck(a.school),'Geçersiz kurum.')
  if(a.op==='schoolRename'){
   const name=text(a.name,3,80)
   require(name&&!name.includes('\n')&&integer(a.revision,0,2147483646),'Kurum adı veya sürüm geçersiz.')
   return tx(async()=>{
    const school=await stmt('SELECT rev FROM schools WHERE id=?'+lock).get(a.school)
    require(school,'Kurum bulunamadı.',404);require(Number(school.rev)===a.revision,'Kurum değişmiş; yeniden açın.',409)
    await stmt('UPDATE schools SET name=?,rev=rev+1 WHERE id=?').run(name,a.school)
    await log(db,uid,'schoolRename',a.school)
    return {ok:true}
   })
  }
  const school=await stmt('SELECT id,name,rev,groups_json FROM schools WHERE id=?').get(a.school)
  require(school,'Kurum bulunamadı.',404)
  const role=db.postgres?"data::jsonb->>'role'":"json_extract(data,'$.role')"
  const roles=await stmt('SELECT '+role+' AS role,COUNT(*) AS n FROM members WHERE school=? GROUP BY 1').all(a.school)
  const license=await stmt('SELECT plan,seats,expires FROM licenses WHERE school=?').get(a.school)
  return {id:school.id,name:school.name,revision:Number(school.rev),groups:JSON.parse(school.groups_json),roles:Object.fromEntries(roles.map(r=>[r.role,Number(r.n)])),license:license||null,kids:await count(db,'SELECT COUNT(*) AS n FROM kids WHERE school=?',a.school),assignments:await count(db,'SELECT COUNT(*) AS n FROM assignments WHERE school=?',a.school),events:await count(db,'SELECT COUNT(*) AS n FROM events WHERE school=?',a.school)}
 }
 if(a.op==='centerAudit'){
  const page=a.page??0;require(integer(page,0,10000),'Geçersiz sayfa.')
  return {total:await count(db,'SELECT COUNT(*) AS n FROM platform_center_log'),rows:(await stmt('SELECT l.id,l.kind,l.target,l.stamp,a.handle AS actor FROM platform_center_log l LEFT JOIN accounts a ON a.id=l.actor ORDER BY l.stamp DESC,l.id DESC LIMIT 25 OFFSET ?').all(page*25)).map(r=>({...r,stamp:Number(r.stamp)}))}
 }
 if(a.op==='lessonList'){
  const page=a.page??0;require(integer(page,0,10000),'Geçersiz sayfa.')
  return {total:await count(db,'SELECT COUNT(*) AS n FROM platform_lessons'),rows:(await stmt('SELECT * FROM platform_lessons ORDER BY stamp DESC,id LIMIT 25 OFFSET ?').all(page*25)).map(lessonView)}
 }
 if(a.op==='lessonSave'||a.op==='lessonPublish'||a.op==='lessonArchive'){
  return tx(async()=>{
   const old=a.id?await stmt('SELECT * FROM platform_lessons WHERE id=?'+lock).get(a.id):null
   require(!a.id||idCheck(a.id)&&old,'Ders bulunamadı.',404)
   require(!old||Number(old.revision)===a.revision,'Ders değişmiş; yeniden açın.',409)
   const id=old?.id||randomUUID()
   if(a.op==='lessonSave'){
    // Published lessons remain immutable; archive and create a revised draft.
    require(!old||old.status==='draft','Yalnız taslak düzenlenebilir.')
    const v=validateLesson(a)
    await stmt('INSERT INTO platform_lessons VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,fen=excluded.fen,line=excluded.line,steps=excluded.steps,level=excluded.level,revision=excluded.revision,stamp=excluded.stamp').run(id,v.title,v.fen,v.line,v.steps,v.level,'draft',Number(old?.revision||0)+1,now)
   }else{
    require(old&&(a.op==='lessonPublish'?old.status==='draft':old.status==='published'),'Geçersiz ders durumu.')
    if(a.op==='lessonPublish')validateLesson(lessonView(old))
    await stmt('UPDATE platform_lessons SET status=?,revision=revision+1,stamp=? WHERE id=?').run(a.op==='lessonPublish'?'published':'archived',now,id)
   }
   await log(db,uid,a.op,id);return {ok:true,id}
  })
 }
 if(a.op==='announcementList')return {rows:(await stmt('SELECT * FROM platform_announcements ORDER BY stamp DESC,id LIMIT 100').all()).map(r=>({...r,expires:Number(r.expires),stamp:Number(r.stamp)}))}
 if(a.op==='announcementPublish'){
  const title=text(a.title,3,100),body=text(a.body,3,800)
  require(title&&body&&['all','student','staff','parent'].includes(a.audience)&&integer(a.days,1,30),'Başlık, mesaj, hedef kitle ve 1–30 gün gerekli.')
  return tx(async()=>{const id=randomUUID();await stmt('INSERT INTO platform_announcements VALUES(?,?,?,?,?,?)').run(id,title,body,a.audience,now+a.days*DAY,now);await log(db,uid,a.op,id);return {ok:true,id}})
 }
 if(a.op==='announcementEnd'){
  require(idCheck(a.id),'Geçersiz duyuru.')
  return tx(async()=>{const result=await stmt('UPDATE platform_announcements SET expires=? WHERE id=? AND expires>?').run(now,a.id,now);require(result.changes,'Aktif duyuru bulunamadı.',404);await log(db,uid,a.op,a.id);return {ok:true}})
 }
 // Unknown actions are handled by the existing operator API.
 return null
}
export async function publishedCenter(db,mode){
 const rows=await db.stmt("SELECT * FROM platform_announcements WHERE expires>? AND (audience='all' OR audience=?) ORDER BY stamp DESC LIMIT 5").all(Date.now(),mode)
 const lessons=mode==='student'?(await db.stmt("SELECT * FROM platform_lessons WHERE status='published' ORDER BY stamp DESC,id LIMIT 100").all()).map(lessonView):[]
 return {announcements:rows.map(({title,body,expires})=>({title,body,expires:Number(expires)})),lessons}
}

export async function communicationPaused(db){
 return process.env.COMMUNICATION_PAUSED==='1'||!!Number((await db.stmt('SELECT comm_paused FROM platform_center_settings WHERE id=1').get())?.comm_paused)
}
const supportCategories=['account','lesson','game','media','safety','other']
const supportView=r=>({...r,stamp:Number(r.stamp),resolved:r.resolved?Number(r.resolved):null})
export async function supportAction(db,uid,mode,a){
 const {stmt,tx}=db
 require(['student','staff','parent'].includes(mode),'Hesap türü gerekli.',403)
 if(a.op==='list')return {rows:(await stmt('SELECT id,category,body,status,stamp,resolved FROM platform_support WHERE account=? ORDER BY stamp DESC LIMIT 25').all(uid)).map(supportView)}
 require(a.op==='create'&&supportCategories.includes(a.category),'Geçerli destek konusu seçin.')
 // Students use preset topics rather than sending personal data in a free-text channel.
 const body=mode==='student'?'':text(a.body,3,1000)
 require(mode==='student'||body,'Talebinizi 3–1000 karakterle açıklayın.')
 return tx(async()=>{
  await stmt('SELECT id FROM accounts WHERE id=?'+(db.postgres?' FOR UPDATE':'')).get(uid)
  const now=Date.now()
  require(await count(db,"SELECT COUNT(*) AS n FROM platform_support WHERE account=? AND status='open'",uid)<3,'En fazla üç açık destek talebi oluşturabilirsiniz.')
  require(await count(db,'SELECT COUNT(*) AS n FROM platform_support WHERE account=? AND stamp>?',uid,now-DAY)<5,'Günlük destek talebi sınırına ulaşıldı.')
  const id=randomUUID();await stmt('INSERT INTO platform_support VALUES(?,?,?,?,?,?,?)').run(id,uid,a.category,body,'open',now,null);return {ok:true,id}
 })
}
