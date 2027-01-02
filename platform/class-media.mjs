// Explicit, separate consent for teacher-only classroom broadcasts.
import {randomUUID,createHmac} from 'node:crypto'
import {ensure} from './store.mjs'
import {createClassSfu,SFU_VIEWERS} from './class-sfu.mjs'
import {access,roleAllowed,isPlayerMode} from './access.mjs'
const read=x=>x?JSON.parse(x):null
export const MEDIA_TTL=30*60000,LEAVE=12000,MAX_VIEWERS=6
const turn=()=>{if(process.env.COMMUNICATION_PAUSED==='1')return null;const urls=(process.env.CHAT_TURN_URLS||'').split(',').map(x=>x.trim()).filter(x=>/^turns?:[^\s]+$/.test(x));const secret=process.env.CHAT_TURN_SECRET||'';return urls.length&&secret.length>=32?{urls,secret}:null}
export function classroomSDP(s,teacher){
 if(typeof s!=='string'||s.length>26000||!s.startsWith('v=0')||!/a=candidate:.*\btyp relay\b/.test(s))return false
 const lines=s.split(/\r?\n/),sections=s.split(/\r?\n(?=m=)/).slice(1)
 const direction=teacher?'a=sendonly':'a=recvonly'
 if(!lines.every(l=>!l.startsWith('a=candidate:')||/\btyp relay\b/.test(l))||!sections.length||sections.length>2)return false
 return sections.every(section=>{
  const rows=section.split(/\r?\n/),media=rows[0],directions=rows.filter(l=>/^a=(sendonly|recvonly|sendrecv|inactive)$/.test(l))
  return /^m=(audio|video) /.test(media)&&directions.length===1&&(directions[0]===direction||directions[0]==='a=inactive'&&/^m=\w+ 0 /.test(media))
 })&&sections.some(section=>section.split(/\r?\n/).includes(direction))
}
export async function createClassMedia(db,sfu=createClassSfu()){
 const {stmt,tx}=db
 await db.exec(`CREATE TABLE IF NOT EXISTS class_media_policy(school TEXT REFERENCES schools(id) ON DELETE CASCADE,account TEXT REFERENCES accounts(id) ON DELETE CASCADE,subject TEXT NOT NULL,enabled INTEGER NOT NULL,PRIMARY KEY(school,account,subject));
 CREATE TABLE IF NOT EXISTS class_media_room(id TEXT PRIMARY KEY,school TEXT REFERENCES schools(id) ON DELETE CASCADE,grp TEXT,owner TEXT REFERENCES accounts(id) ON DELETE CASCADE,kind TEXT,until BIGINT,seen BIGINT,UNIQUE(school,grp));
 CREATE TABLE IF NOT EXISTS class_media_viewer(id TEXT PRIMARY KEY,room TEXT REFERENCES class_media_room(id) ON DELETE CASCADE,account TEXT REFERENCES accounts(id) ON DELETE CASCADE,seen BIGINT,offer TEXT,answer TEXT,UNIQUE(room,account));
 CREATE TABLE IF NOT EXISTS class_media_sfu(room TEXT PRIMARY KEY REFERENCES class_media_room(id) ON DELETE CASCADE);
 CREATE TABLE IF NOT EXISTS class_media_sfu_cleanup(room TEXT PRIMARY KEY);`)
 async function member(school,uid){const m=read((await stmt('SELECT data FROM members WHERE school=? AND k=?').get(school,uid))?.data);return m&&roleAllowed((await access(db,uid)).mode,m.role)?m:null}
 async function consent(school,uid,subject='school'){return Number((await stmt('SELECT enabled FROM class_media_policy WHERE school=? AND account=? AND subject=?').get(school,uid,subject))?.enabled)===1}
 async function principals(school,kid){
  const list=await stmt('SELECT k,data FROM members WHERE school=?').all(school),admins=[],parents=[]
  for(const {k,data} of list){const r=read(data);if(r.role==='Yönetici'&&isPlayerMode((await access(db,k)).mode))admins.push(k);else if(r.role==='Veli'&&r.kid===kid&&(await access(db,k)).mode==='parent')parents.push(k)}
  return {admins,parents}
 }
 async function permitted(school,kid){
  const {admins,parents}=await principals(school,kid)
  return admins.length>0&&(await Promise.all(admins.map(x=>consent(school,x)))).every(Boolean)&&!(await Promise.all(parents.map(x=>stmt('SELECT enabled FROM class_media_policy WHERE school=? AND account=? AND subject=?').get(school,x,'kid:'+kid)))).some(v=>v&&Number(v.enabled)===0)
 }
 const configured=()=>process.env.COMMUNICATION_PAUSED!=='1'&&!!(sfu||turn())
 const transport=async room=>await stmt('SELECT room FROM class_media_sfu WHERE room=?').get(room.id)?'sfu':'mesh'
 async function active(room,now){
  if(!room||Number(room.until)<=now||now-Number(room.seen)>LEAVE||process.env.COMMUNICATION_PAUSED==='1'||(await transport(room)==='sfu'?!sfu:!turn()))return false
  const teacher=await member(room.school,room.owner)
  const lesson=read((await stmt('SELECT data FROM lessons WHERE school=? AND k=?').get(room.school,room.grp))?.data)
  return !!teacher&&['Yönetici','Öğretmen'].includes(teacher.role)&&lesson?.owner===teacher.id&&now-lesson.stamp<7200000&&await permitted(room.school,null)
 }
 async function student(room,uid){
  const m=await member(room.school,uid)
  if(m?.role!=='Oyuncu')return false
  const k=read((await stmt('SELECT data FROM kids WHERE school=? AND k=?').get(room.school,m.kid))?.data)
  return k?.group===room.grp&&await permitted(room.school,m.kid)
 }
 async function remove(room){
  if(await transport({id:room})==='sfu')await stmt('INSERT INTO class_media_sfu_cleanup VALUES(?) ON CONFLICT(room) DO NOTHING').run(room)
  await stmt('DELETE FROM class_media_room WHERE id=?').run(room)
 }
 async function dismiss(room,id,mode){
  await stmt('DELETE FROM class_media_viewer WHERE id=?').run(id)
  if(mode==='sfu'&&sfu)try{await sfu.kick(room,id)}catch{/* reconciled on next sweep */}
 }
 async function sweep(now){
  // Separate transactions per room; no global lock across remote media calls.
  for(const {id} of await stmt('SELECT id FROM class_media_room').all())await tx(async()=>{
   const room=await stmt('SELECT * FROM class_media_room WHERE id=?'+(db.postgres?' FOR UPDATE':'')).get(id)
   if(!room)return
   if(!await active(room,now)){await remove(id);return}
   const mode=await transport(room),allowed=new Set(['teacher-'+id])
   for(const v of await stmt('SELECT * FROM class_media_viewer WHERE room=?').all(id)){
    if(now-Number(v.seen)>LEAVE||mode==='sfu'&&!await student(room,v.account))await dismiss(id,v.id,mode)
    else allowed.add(v.id)
   }
   if(mode==='sfu'&&sfu)try{for(const p of await sfu.list(id))if(!allowed.has(p.identity))await sfu.kick(id,p.identity)}catch{/* retry on next sweep */}
  })
  if(sfu)for(const {room} of await stmt('SELECT room FROM class_media_sfu_cleanup').all())try{await sfu.remove(room);await stmt('DELETE FROM class_media_sfu_cleanup WHERE room=?').run(room)}catch{/* durable retry */}
 }
 async function command(uid,a,now=Date.now()){
  return tx(async()=>{
   const m=await member(a.school,uid);ensure(m,'Bu okulda yetkiniz yok.')
   if(a.op==='policy'||a.op==='setPolicy'){
    ensure(m.role==='Yönetici','Yayın izni okul yöneticisi tarafından verilir.')
    const subject='school'
    if(a.op==='setPolicy'){ensure(typeof a.enabled==='boolean');await stmt('INSERT INTO class_media_policy VALUES(?,?,?,?) ON CONFLICT(school,account,subject) DO UPDATE SET enabled=excluded.enabled').run(a.school,uid,subject,Number(a.enabled))}
    return {enabled:await consent(a.school,uid,subject)}
   }
   ensure(typeof a.group==='string'&&a.group.length<=100)
   const staff=['Yönetici','Öğretmen'].includes(m.role)
   const kid=!staff&&m.role==='Oyuncu'?read((await stmt('SELECT data FROM kids WHERE school=? AND k=?').get(a.school,m.kid))?.data):null
   ensure(staff||kid?.group===a.group,'Yalnız kendi sınıfınız.')
   let room=await stmt('SELECT * FROM class_media_room WHERE school=? AND grp=?'+(db.postgres?' FOR UPDATE':'')).get(a.school,a.group)
   if(room&&!await active(room,now)){await remove(room.id);room=null}
   if(a.op==='start'){
    ensure(staff&&configured()&&await permitted(a.school,null)&&['audio','video'].includes(a.kind),'Okul izni veya medya sunucusu yok.')
    const lesson=read((await stmt('SELECT data FROM lessons WHERE school=? AND k=?').get(a.school,a.group))?.data)
    ensure(lesson?.owner===m.id&&now-lesson.stamp<7200000&&!room,'Önce kendi canlı dersinizi başlatın.')
    const id=randomUUID();await stmt('INSERT INTO class_media_room VALUES(?,?,?,?,?,?,?)').run(id,a.school,a.group,uid,a.kind,now+MEDIA_TTL,now)
    if(sfu){await stmt('INSERT INTO class_media_sfu VALUES(?)').run(id);await sfu.create(id)}
    return {id,transport:sfu?'sfu':'mesh'}
   }
   const owner=room?.owner===uid,mode=room?await transport(room):null,maxViewers=mode==='sfu'?SFU_VIEWERS:MAX_VIEWERS
   if(a.op==='status'){
    if(!room)return {configured:configured(),maxViewers:sfu?SFU_VIEWERS:MAX_VIEWERS,enabled:staff?await permitted(a.school,null):await permitted(a.school,m.kid),room:null}
    if(owner){
     // Only owner gets viewer signaling. Re-check all membership/guardian grants.
     await stmt('UPDATE class_media_room SET seen=? WHERE id=?').run(now,room.id)
     const viewers=[]
     for(const v of await stmt('SELECT * FROM class_media_viewer WHERE room=?').all(room.id)){
      if(now-Number(v.seen)>LEAVE||!await student(room,v.account)){await dismiss(room.id,v.id,mode);continue}
      viewers.push({id:v.id,offer:!!v.offer,answer:v.answer})
     }
     return {configured:true,enabled:true,room:{id:room.id,kind:room.kind,transport:mode,maxViewers,owner:true,viewers,until:Number(room.until)}}
    }
    if(staff)return {configured:true,enabled:false,room:null}
    if(!await student(room,uid))return {configured:true,enabled:false,room:null}
    const v=await stmt('SELECT * FROM class_media_viewer WHERE room=? AND account=?').get(room.id,uid)
    if(v)await stmt('UPDATE class_media_viewer SET seen=? WHERE id=?').run(now,v.id)
    return {configured:true,enabled:true,room:{id:room.id,kind:room.kind,transport:mode,maxViewers,owner:false,viewer:v?{id:v.id,offer:v.offer,answer:!!v.answer}:null,until:Number(room.until)}}
   }
   ensure(room&&a.room===room.id,'Yayın sona erdi.')
   if(a.op==='stop'){ensure(owner);await remove(room.id);return {ok:true}}
   if(a.op==='leave'){const v=await stmt('SELECT id FROM class_media_viewer WHERE room=? AND account=?').get(room.id,uid);if(v)await dismiss(room.id,v.id,mode);return {ok:true}}
   if(a.op==='join'){
    ensure(!staff&&await student(room,uid),'Okul yayın izni gerekli.')
    const n=await stmt('SELECT COUNT(*) AS n FROM class_media_viewer WHERE room=?').get(room.id)
    const old=await stmt('SELECT id FROM class_media_viewer WHERE room=? AND account=?').get(room.id,uid);ensure(old||Number(n.n)<maxViewers,'Canlı yayın izleyici sınırı doldu.')
    if(old)await dismiss(room.id,old.id,mode)
    const id=randomUUID();await stmt('INSERT INTO class_media_viewer VALUES(?,?,?,?,?,?)').run(id,room.id,uid,now,null,null);return {id}
   }
   if(a.op==='sfuToken'&&owner){ensure(mode==='sfu'&&sfu);return sfu.token(room,'teacher-'+room.id,true)}
   const v=await stmt('SELECT * FROM class_media_viewer WHERE room=? AND id=?').get(room.id,a.viewer)
   ensure(v&&now-Number(v.seen)<=LEAVE&&await student(room,v.account)&&(owner||v.account===uid),'Yayın yetkisi yok.')
   if(a.op==='sfuToken'){ensure(mode==='sfu'&&sfu&&!owner&&v.account===uid);return sfu.token(room,v.id,false)}
   ensure(mode==='mesh','Merkezi yayında doğrudan bağlantı kullanılamaz.')
   if(a.op==='rtc'){
    const conf=turn(),username=Math.floor((Number(room.until)+60000)/1000)+':'+v.id+':'+(owner?'t':'s')
    return {iceServers:[{urls:conf.urls,username,credential:createHmac('sha1',conf.secret).update(username).digest('base64')}],iceTransportPolicy:'relay'}
   }
   if(a.op==='offer'){ensure(owner&&!v.offer&&classroomSDP(a.sdp,true),'Yayın sinyali geçersiz.');await stmt('UPDATE class_media_viewer SET offer=? WHERE id=?').run(a.sdp,v.id);return {ok:true}}
   if(a.op==='answer'){ensure(!owner&&v.account===uid&&v.offer&&!v.answer&&classroomSDP(a.sdp,false),'İzleyici yalnızca alıcı olabilir.');await stmt('UPDATE class_media_viewer SET answer=? WHERE id=?').run(a.sdp,v.id);return {ok:true}}
   throw Error('Geçersiz yayın işlemi.')
  })
 }
 return {command,sweep}
}
