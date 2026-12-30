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
  counts.verified=await count('SELECT COUNT(*) AS n FROM auth_verified_email')
  counts.games=await count('SELECT COUNT(*) AS n FROM play_games')
  counts.activeGames=await count('SELECT COUNT(*) AS n FROM play_games WHERE closed=0')
  counts.callRecords=await count('SELECT COUNT(*) AS n FROM chat_calls WHERE expires>?',now)
  counts.newReports=await count("SELECT COUNT(*) AS n FROM chat_reports r LEFT JOIN chat_review v ON v.id=r.id WHERE r.school IS NULL AND (v.status IS NULL OR v.status='new')")
  counts.pendingSubscriptions=await count("SELECT COUNT(*) AS n FROM subscription_requests WHERE status='pending'")
  const config={smtp:!!(process.env.AUTH_SMTP_HOST&&process.env.AUTH_SMTP_USER&&process.env.AUTH_SMTP_PASSWORD),stun:!!process.env.CHAT_STUN_URLS,turn:!!(process.env.CHAT_TURN_URLS&&process.env.CHAT_TURN_SECRET),communicationPaused:process.env.COMMUNICATION_PAUSED==='1'}
  const schools=await stmt('SELECT s.id,s.name,l.plan,l.expires,l.seats FROM schools s LEFT JOIN licenses l ON l.school=s.id ORDER BY s.name LIMIT 200').all()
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
  const rows=await stmt("SELECT a.handle,m.mode,CASE WHEN e.account IS NULL THEN 0 ELSE 1 END AS verified,(SELECT COUNT(*) FROM members x WHERE x.k=a.id) AS memberships,(SELECT COUNT(*) FROM sessions t WHERE t.account=a.id AND t.until>?) AS sessions"+from+' LEFT JOIN auth_verified_email e ON e.account=a.id '+where+' ORDER BY LOWER(a.handle),a.id LIMIT ? OFFSET ?').all(Date.now(),...args,25,page*25)
  return {page,total,rows:rows.map(r=>({...r,verified:!!Number(r.verified),memberships:Number(r.memberships),sessions:Number(r.sessions)}))}
 }
 if(a.op==='schools'){
  const {page,pattern}=pageInfo(a)
  const where=" WHERE LOWER(s.name) LIKE ? ESCAPE '!'"
  const total=Number((await stmt('SELECT COUNT(*) AS n FROM schools s'+where).get(pattern)).n)
  const rows=await stmt('SELECT s.id,s.name,l.plan,l.seats,l.expires,(SELECT COUNT(*) FROM kids k WHERE k.school=s.id) AS kids,(SELECT COUNT(*) FROM members m WHERE m.school=s.id) AS members,(SELECT COUNT(*) FROM events e WHERE e.school=s.id) AS events FROM schools s LEFT JOIN licenses l ON l.school=s.id'+where+' ORDER BY LOWER(s.name),s.id LIMIT ? OFFSET ?').all(pattern,25,page*25)
  return {page,total,rows:rows.map(r=>({...r,kids:Number(r.kids),members:Number(r.members),events:Number(r.events)}))}
 }
 if(a.op==='issue'){
  if(typeof a.school!=='string'||!uuid.test(a.school)||!(await stmt('SELECT id FROM schools WHERE id=?').get(a.school)))throw new ProError('Okul seçiniz.')
  const seats=Number(a.seats)
  if(!Number.isSafeInteger(seats)||seats<1||seats>10000||!['Okul','Kulüp'].includes(a.plan)||!/^\d{4}-\d{2}-\d{2}$/.test(a.expires)||!(Date.parse(a.expires+'T23:59:59+03:00')>Date.now()))throw new ProError('Kontenjan, plan veya geçerlilik tarihi hatalı.')
  if(!process.env.LICENSE_KEY||process.env.LICENSE_KEY.length<32)throw new ProError('Sunucuda lisans anahtarı yapılandırılmamış.')
  return {code:issue(a.school,seats,a.expires,a.plan)}
 }
 throw new ProError('Geçersiz işlem.')
}
