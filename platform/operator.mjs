import {centerAction,communicationPaused} from './operator-center.mjs'
import {statfs} from 'node:fs/promises'
import {accountControl} from './operator-controls.mjs'
import {issue} from './license.mjs'
import {ProError,uuid} from './progress-pro.mjs'
import {access} from './access.mjs'
export const isOperator=uid=>typeof uid==='string'&&uuid.test(process.env.PRO_ADMIN_ACCOUNT_ID||'')&&uid===process.env.PRO_ADMIN_ACCOUNT_ID
const pageInfo=a=>{
 const page=Number(a.page??0)
 if(!Number.isSafeInteger(page)||page<0||page>10000)throw new ProError('Geçersiz sayfa.')
 const query=typeof a.query==='string'?a.query.trim().slice(0,80).toLowerCase():''
 // Literal substring search; escape LIKE metacharacters.
 return {page,pattern:'%'+query.replace(/[!%_]/g,c=>'!'+c)+'%'}
}
export async function operatorAction(db,uid,a){
 if(!isOperator(uid)||(await access(db,uid)).mode!=='staff')throw new ProError('Platform yöneticisi yetkisi gerekli.',403)
 const {stmt}=db
 if(a.op==='overview'){
  const counts={}
  for(const table of ['accounts','schools','kids','events','pro_learning'])counts[table]=Number((await stmt('SELECT COUNT(*) AS n FROM '+table).get()).n)
  const count=async(sql,...args)=>Number((await stmt(sql).get(...args)).n)
  const now=Date.now()
  counts.activeSessions=await count('SELECT COUNT(DISTINCT account) AS n FROM sessions WHERE until>?',now)
  counts.suspended=await count('SELECT COUNT(*) AS n FROM platform_account_holds')
  counts.recentLobby=await count('SELECT COUNT(*) AS n FROM play_profiles p WHERE p.seen>? AND EXISTS(SELECT 1 FROM sessions s WHERE s.account=p.account AND s.until>?) AND NOT EXISTS(SELECT 1 FROM platform_account_holds h WHERE h.account=p.account)',now-30000,now)
  counts.captchaEvents=await count("SELECT COUNT(*) AS n FROM auth_guard_events WHERE kind='captcha-required' AND stamp>?",now-86400000)
  counts.blockEvents=await count("SELECT COUNT(*) AS n FROM auth_guard_events WHERE kind='source-blocked' AND stamp>?",now-86400000)
  counts.verified=await count('SELECT COUNT(*) AS n FROM auth_verified_email')
  counts.games=await count('SELECT COUNT(*) AS n FROM play_games')
  counts.activeGames=await count('SELECT COUNT(*) AS n FROM play_games WHERE closed=0')
  counts.callRecords=await count('SELECT COUNT(*) AS n FROM chat_calls WHERE expires>?',now)
  counts.newReports=await count("SELECT COUNT(*) AS n FROM chat_reports r LEFT JOIN chat_review v ON v.id=r.id WHERE r.school IS NULL AND (v.status IS NULL OR v.status='new')")
  counts.pendingSubscriptions=await count("SELECT COUNT(*) AS n FROM subscription_requests WHERE status='pending'")
  const config={smtp:!!(process.env.AUTH_SMTP_HOST&&process.env.AUTH_SMTP_USER&&process.env.AUTH_SMTP_PASSWORD),stun:!!process.env.CHAT_STUN_URLS,turn:!!(process.env.CHAT_TURN_URLS&&process.env.CHAT_TURN_SECRET),communicationPaused:await communicationPaused(db)}
  const schools=a.summaryOnly===true?[]:await stmt('SELECT s.id,s.name,l.plan,l.expires,l.seats FROM schools s LEFT JOIN licenses l ON l.school=s.id ORDER BY s.name LIMIT 200').all()
  return {counts,schools,config,licenseConfigured:typeof process.env.LICENSE_KEY==='string'&&process.env.LICENSE_KEY.length>=32}
 }
 if(a.op==='accounts'){
  const {page,pattern}=pageInfo(a)
  const mode=a.mode||''
  if(!['','student','parent','staff'].includes(mode))throw new ProError('Geçersiz hesap türü.')
  const where="WHERE LOWER(a.handle) LIKE ? ESCAPE '!'"+(mode?' AND m.mode=?':'')
  const args=mode?[pattern,mode]:[pattern]
  const from=' FROM accounts a LEFT JOIN account_modes m ON m.account=a.id '
  const total=Number((await stmt('SELECT COUNT(*) AS n'+from+where).get(...args)).n)
  const rows=await stmt("SELECT a.handle,m.mode,CASE WHEN h.account IS NULL THEN 0 ELSE 1 END AS suspended,CASE WHEN a.id=? THEN 1 ELSE 0 END AS operator,CASE WHEN e.account IS NULL THEN 0 ELSE 1 END AS verified,(SELECT COUNT(*) FROM members x WHERE x.k=a.id) AS memberships,(SELECT COUNT(*) FROM sessions t WHERE t.account=a.id AND t.until>?) AS sessions"+from+' LEFT JOIN auth_verified_email e ON e.account=a.id LEFT JOIN platform_account_holds h ON h.account=a.id '+where+' ORDER BY LOWER(a.handle),a.id LIMIT ? OFFSET ?').all(uid,Date.now(),...args,25,page*25)
  return {page,total,rows:rows.map(r=>({...r,operator:!!Number(r.operator),suspended:!!Number(r.suspended),verified:!!Number(r.verified),memberships:Number(r.memberships),sessions:Number(r.sessions)}))}
 }
 if(a.op==='schools'){
  const {page,pattern}=pageInfo(a)
  const where=" WHERE LOWER(s.name) LIKE ? ESCAPE '!'"
  const total=Number((await stmt('SELECT COUNT(*) AS n FROM schools s'+where).get(pattern)).n)
  const rows=await stmt('SELECT s.id,s.name,l.plan,l.seats,l.expires,(SELECT COUNT(*) FROM kids k WHERE k.school=s.id) AS kids,(SELECT COUNT(*) FROM members m WHERE m.school=s.id) AS members,(SELECT COUNT(*) FROM events e WHERE e.school=s.id) AS events FROM schools s LEFT JOIN licenses l ON l.school=s.id'+where+' ORDER BY LOWER(s.name),s.id LIMIT ? OFFSET ?').all(pattern,25,page*25)
  return {page,total,rows:rows.map(r=>({...r,kids:Number(r.kids),members:Number(r.members),events:Number(r.events)}))}
 }
 if(a.op==='accountControl')return accountControl(db,uid,a)
 if(a.op==='audit'){
  const {page}=pageInfo(a)
  const total=Number((await stmt('SELECT COUNT(*) AS n FROM platform_operator_audit').get()).n)
  const rows=await stmt('SELECT l.id,l.action,l.reason,l.stamp,a.handle AS actor,t.handle AS target FROM platform_operator_audit l LEFT JOIN accounts a ON a.id=l.actor LEFT JOIN accounts t ON t.id=l.target ORDER BY l.stamp DESC,l.id DESC LIMIT ? OFFSET ?').all(25,page*25)
  return {page,total,rows:rows.map(r=>({...r,stamp:Number(r.stamp)}))}
 }
 if(a.op==='live'){
  const {page}=pageInfo(a),now=Date.now()
  const total=Number((await stmt('SELECT COUNT(*) AS n FROM play_games WHERE closed=0').get()).n)
  const games=await stmt('SELECT g.id,g.data,w.handle AS white,b.handle AS black,c.data AS call FROM play_games g JOIN accounts w ON w.id=g.white JOIN accounts b ON b.id=g.black LEFT JOIN chat_calls c ON c.game=g.id AND c.expires>? WHERE g.closed=0 ORDER BY g.id LIMIT ? OFFSET ?').all(now,25,page*25)
  const counts={ringing:0,hybrid:0,relay:0,unknown:0}
  // Aggregate without loading SDP/candidate data into the dashboard.
  const status=db.postgres?"data::jsonb->>'status'":"json_extract(data,'$.status')",mode=db.postgres?"data::jsonb->>'mediaMode'":"json_extract(data,'$.mediaMode')"
  const calls=await stmt('SELECT '+status+' AS status,'+mode+' AS mode,COUNT(*) AS n FROM chat_calls WHERE expires>? GROUP BY 1,2').all(now)
  for(const c of calls){if(c.status==='ringing')counts.ringing+=Number(c.n);else if(c.status==='accepted')counts[['hybrid','relay'].includes(c.mode)?c.mode:'unknown']+=Number(c.n)}
  const telemetry={direct:0,relay:0,unknown:0}
  // Classify accepted active calls once, without returning signaling fields.
  const reports=await stmt('SELECT data FROM chat_calls WHERE expires>? AND '+status+"='accepted'").all(now)
  for(const row of reports){
   const c=JSON.parse(row.data),fresh=[c.callerRoute,c.receiverRoute].filter(r=>r&&r.attempt===(c.attempt||0)&&now-Number(r.stamp)<=75000)
   if(fresh.some(r=>r.path==='relay'))telemetry.relay++
   else if(fresh.length===2&&fresh.every(r=>r.path==='direct'))telemetry.direct++
   else telemetry.unknown++
  }
  return {page,total,counts,telemetry,rows:games.map(r=>{const g=JSON.parse(r.data),c=r.call?JSON.parse(r.call):null;return {id:r.id,white:r.white,black:r.black,control:g.control,rated:!!g.rated,ply:g.moves?.length||0,started:Number(g.started)||null,call:c?.status==='ringing'?'ringing':c?.status==='accepted'&&['hybrid','relay'].includes(c.mediaMode)?c.mediaMode:null}})}
 }
 if(a.op==='system'){
  const memory=process.memoryUsage(),cpu=process.cpuUsage(),uptime=process.uptime()
  const disk=await statfs('.').catch(()=>null)
  const start=performance.now();await stmt('SELECT 1 AS ok').get()
  return {uptime:Math.round(uptime),rss:memory.rss,heapUsed:memory.heapUsed,heapTotal:memory.heapTotal,memoryLimit:process.constrainedMemory?.()||null,cpuPercent:Math.round((cpu.user+cpu.system)/Math.max(1,uptime*1e6)*1000)/10,diskFree:disk?disk.bavail*disk.bsize:null,diskTotal:disk?disk.blocks*disk.bsize:null,dbLatencyMs:Math.round((performance.now()-start)*10)/10,version:process.version}
 }
 if(a.op==='issue'){
  if(typeof a.school!=='string'||!uuid.test(a.school)||!(await stmt('SELECT id FROM schools WHERE id=?').get(a.school)))throw new ProError('Okul seçiniz.')
  const seats=Number(a.seats)
  if(!Number.isSafeInteger(seats)||seats<1||seats>10000||!['Okul','Kulüp'].includes(a.plan)||!/^\d{4}-\d{2}-\d{2}$/.test(a.expires)||!(Date.parse(a.expires+'T23:59:59+03:00')>Date.now()))throw new ProError('Kontenjan, plan veya geçerlilik tarihi hatalı.')
  if(!process.env.LICENSE_KEY||process.env.LICENSE_KEY.length<32)throw new ProError('Sunucuda lisans anahtarı yapılandırılmamış.')
  return {code:issue(a.school,seats,a.expires,a.plan)}
 }
 const center=await centerAction(db,uid,a);if(center!==null)return center
 throw new ProError('Geçersiz işlem.')
}
