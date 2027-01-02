import {randomBytes,randomUUID,randomInt} from 'node:crypto'
import {Chess} from '../lib/chess.mjs'
import {initial,update} from '../lib/ratings.mjs'
import {remaining} from '../lib/clock.mjs'
import {ensure} from './store.mjs'
import {suspended} from './operator-controls.mjs'
import {access,roleAllowed} from './access.mjs'

import {createCommunication,channels,defaultChatChannels} from './communication.mjs'
import {controls,messages} from '../lib/play-rules.mjs'
const byControl=new Map(controls.map(x=>[x.id,x]))
const json=x=>JSON.parse(x.data)
const keyPair=(a,b)=>[a,b].sort()
const clamp=n=>Math.max(0,Math.round(n))
const onlineMs=30000
export const MAX_FREE_GAMES=8
const safeUsername=name=>typeof name==='string'&&/^[a-z0-9._-]{4,32}$/.test(name)&&!/(?:\d[._-]*){7,}|(?:www\.|\.(?:com|net|org|tr|io|me)$)/i.test(name)
export async function createPlay(db){
 const {stmt,tx,postgres}=db,lock=postgres?' FOR UPDATE':''
 await db.exec(`
 CREATE TABLE IF NOT EXISTS play_guard(id INTEGER PRIMARY KEY);
 INSERT INTO play_guard(id) VALUES(1) ON CONFLICT(id) DO NOTHING;
 CREATE TABLE IF NOT EXISTS play_profiles(account TEXT PRIMARY KEY REFERENCES accounts ON DELETE CASCADE,id TEXT UNIQUE NOT NULL,code TEXT UNIQUE NOT NULL,alias TEXT NOT NULL,seen BIGINT NOT NULL,data TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS play_friends(a TEXT REFERENCES accounts ON DELETE CASCADE,b TEXT REFERENCES accounts ON DELETE CASCADE,requester TEXT NOT NULL,status TEXT NOT NULL,stamp BIGINT NOT NULL,PRIMARY KEY(a,b));
 CREATE TABLE IF NOT EXISTS play_blocks(owner TEXT REFERENCES accounts ON DELETE CASCADE,target TEXT REFERENCES accounts ON DELETE CASCADE,PRIMARY KEY(owner,target));
 CREATE TABLE IF NOT EXISTS play_school_policy(school TEXT PRIMARY KEY REFERENCES schools ON DELETE CASCADE,enabled INTEGER NOT NULL,cross_school INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS play_class_policy(school TEXT REFERENCES schools ON DELETE CASCADE,group_name TEXT NOT NULL,teacher TEXT REFERENCES accounts ON DELETE CASCADE,enabled INTEGER NOT NULL,PRIMARY KEY(school,group_name,teacher));
 CREATE TABLE IF NOT EXISTS play_guardian(school TEXT REFERENCES schools ON DELETE CASCADE,kid TEXT,guardian TEXT REFERENCES accounts ON DELETE CASCADE,enabled INTEGER NOT NULL,cross_school INTEGER NOT NULL,PRIMARY KEY(school,kid,guardian));
 CREATE TABLE IF NOT EXISTS play_invites(id TEXT PRIMARY KEY,sender TEXT REFERENCES accounts ON DELETE CASCADE,target TEXT REFERENCES accounts ON DELETE CASCADE,control TEXT NOT NULL,until BIGINT NOT NULL);
 CREATE TABLE IF NOT EXISTS play_queue(account TEXT PRIMARY KEY REFERENCES accounts ON DELETE CASCADE,control TEXT,rated INTEGER,until BIGINT);
 CREATE TABLE IF NOT EXISTS play_games(id TEXT PRIMARY KEY,white TEXT REFERENCES accounts ON DELETE CASCADE,black TEXT REFERENCES accounts ON DELETE CASCADE,closed BIGINT NOT NULL,deadline BIGINT,data TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS play_games_white ON play_games(white,closed);
 CREATE INDEX IF NOT EXISTS play_games_black ON play_games(black,closed);
 CREATE INDEX IF NOT EXISTS play_games_deadline ON play_games(deadline);
 CREATE INDEX IF NOT EXISTS play_invites_target ON play_invites(target,until);
 CREATE INDEX IF NOT EXISTS play_queue_control ON play_queue(control,rated,until);
 `)
 const chat=await createCommunication(db,{memberships,compatible,scope,profile,relation,blocked})
 const guarded=f=>tx(async()=>{await stmt('SELECT id FROM play_guard WHERE id=1'+lock).get();return f()})
 async function profile(uid,now,touch=false){
  let p=await stmt('SELECT * FROM play_profiles WHERE account=?').get(uid)
  if(!p){
   await stmt('INSERT INTO play_profiles VALUES(?,?,?,?,?,?) ON CONFLICT(account) DO NOTHING').run(uid,randomUUID(),randomBytes(16).toString('hex'),'Kaşif '+randomBytes(4).toString('hex').toUpperCase(),now,JSON.stringify({enabled:true,cross:false,personalFriends:true,rating:initial()}))
   p=await stmt('SELECT * FROM play_profiles WHERE account=?').get(uid)
  }
  // Default-on for student accounts without a saved visibility decision.
  // Reuse the existing random alias if the name is unsafe or the account is not a player.
  const data=json(p)
  if(data.showUsername===undefined){
   const username=(await stmt('SELECT handle FROM accounts WHERE id=?').get(uid))?.handle
   data.privateAlias=p.alias
   data.showUsername=(await access(db,uid)).mode==='student'&&safeUsername(username)
   if(data.showUsername)p.alias=username
   p.data=JSON.stringify(data)
   await stmt('UPDATE play_profiles SET alias=?,data=? WHERE account=?').run(p.alias,p.data,uid)
  }
  if(touch&&now-Number(p.seen)>4000){await stmt('UPDATE play_profiles SET seen=? WHERE account=?').run(now,uid);p.seen=now}
  return p
 }
 const publicProfile=(p,now)=>({id:p.id,alias:p.alias,online:now-Number(p.seen)<onlineMs,rating:clamp(json(p).rating.rating),games:json(p).rating.games})
 async function memberships(uid){
  const {mode}=await access(db,uid)
  return (await stmt('SELECT school,data FROM members WHERE k=?').all(uid)).map(x=>({school:x.school,...JSON.parse(x.data)})).filter(x=>roleAllowed(mode,x.role))
 }
 async function schoolPolicy(school){
  return (await stmt('SELECT enabled,cross_school FROM play_school_policy WHERE school=?').get(school))||{enabled:1,cross_school:0}
 }
 // Every active guardian's restriction is respected. A school player needs a linked guardian's
 // affirmative permission as well as the school administrator's permission to play across schools.
 async function scope(uid,p){
  if(await suspended(db,uid))return {enabled:false,cross:false,personalFriends:false,regions:[]}
  const own=json(p),mem=(await memberships(uid)).filter(m=>m.role==='Oyuncu')
  let enabled=own.enabled,cross=own.cross,regions=[]
  const student=(await access(db,uid)).mode==='student'
  for(const m of mem){
   const policy=await schoolPolicy(m.school)
   const staff=await stmt('SELECT k,data FROM members WHERE school=?').all(m.school)
   const guardians=staff.filter(x=>{let u=JSON.parse(x.data);return u.role==='Veli'&&u.kid===m.kid})
   let guardianCross=guardians.length>0
   for(const g of guardians){
    const r=await stmt('SELECT enabled,cross_school FROM play_guardian WHERE school=? AND kid=? AND guardian=?').get(m.school,m.kid,g.k)
    if(r&&!r.enabled)enabled=false
    if(!r?.cross_school)guardianCross=false
   }
   if(!policy.enabled)enabled=false
   if(!policy.cross_school||!guardianCross)cross=false
   const kid=await stmt('SELECT data FROM kids WHERE school=? AND k=?').get(m.school,m.kid)
   const group=kid?json(kid).group:''
   const classRules=await stmt('SELECT teacher,enabled FROM play_class_policy WHERE school=? AND group_name=?').all(m.school,group)
   if(classRules.some(r=>!r.enabled&&staff.some(x=>x.k===r.teacher&&json(x).role==='Öğretmen')))enabled=false
   regions.push({school:m.school,group})
  }
  return {enabled:!!enabled,cross:!!(enabled&&cross),personalFriends:!!(student&&enabled&&!mem.length&&own.personalFriends===true),regions}
 }
 async function blocked(a,b){return !!(await stmt('SELECT owner FROM play_blocks WHERE (owner=? AND target=?) OR (owner=? AND target=?)').get(a,b,b,a))}
 async function compatible(a,b,sa,sb,known=false){
  return a!==b&&sa.enabled&&sb.enabled&&!await blocked(a,b)&&(sa.regions.some(x=>sb.regions.some(y=>x.school===y.school))||sa.cross&&sb.cross||known&&sa.personalFriends&&sb.personalFriends)
 }
 async function lookup(id){return stmt('SELECT * FROM play_profiles WHERE id=?').get(id)}
 async function relation(a,b){return stmt('SELECT * FROM play_friends WHERE a=? AND b=?').get(...keyPair(a,b))}
 async function activeGames(uid){return (await stmt('SELECT * FROM play_games WHERE closed=0 AND (white=? OR black=?) ORDER BY id').all(uid,uid)).sort((a,b)=>json(b).started-json(a).started||a.id.localeCompare(b.id))}
 async function admission(uid,other,control,rated=false){
  const rows=await activeGames(uid)
  if(rows.some(r=>r.white===other||r.black===other))return 'Bu rakiple zaten devam eden maçın var.'
  if(control!=='free'||rated)return rows.length?'Süreli maçtan önce devam eden maçlarını bitir.':''
  if(rows.some(r=>json(r).control!=='free'||json(r).rated))return 'Önce süreli maçını bitir.'
  return rows.length>=MAX_FREE_GAMES?'Süresiz maç sınırına ulaşıldı ('+MAX_FREE_GAMES+').':''
 }
 async function checkAdmission(a,b,control,rated=false){
  const reason=await admission(a,b,control,rated)||await admission(b,a,control,rated)
  ensure(!reason,reason)
 }
 async function opponent(row,uid){return row.white===uid?row.black:row.white}
 async function saveGame(row,g){
  const deadline=g.result||!g.time?null:g.since+g.time[g.moves.length%2]
  await stmt('UPDATE play_games SET closed=?,deadline=?,data=? WHERE id=?').run(g.closed||0,deadline,JSON.stringify(g),row.id)
 }
 async function conclude(row,g,result,reason,now){
  if(g.result)return
  g.time=remaining(g,now)
  g.result=result;g.reason=reason;g.closed=now;g.drawOffer=null
  // A single rated game constitutes one rating period. Both updates use pre-game ratings.
  // Only rated automatic matches (with at least one move by each side) change ratings.
  if(g.rated&&g.moves.length>=2){
   const a=await profile(row.white,now),b=await profile(row.black,now),ad=json(a),bd=json(b)
   const score=result==='1-0'?1:result==='0-1'?0:.5
   const ar=update(ad.rating,[[bd.rating,score]]),br=update(bd.rating,[[ad.rating,1-score]])
   g.ratingChange=[Math.round(ar.rating-ad.rating.rating),Math.round(br.rating-bd.rating.rating)]
   ad.rating=ar;bd.rating=br
   await stmt('UPDATE play_profiles SET data=? WHERE account=?').run(JSON.stringify(ad),row.white)
   await stmt('UPDATE play_profiles SET data=? WHERE account=?').run(JSON.stringify(bd),row.black)
  }
 }
 function replay(g){const c=new Chess();for(const m of g.moves)c.move(m);return c}
 async function timeout(row,g,now){
  if(g.result||!g.time)return false
  const i=g.moves.length%2
  if(remaining(g,now)[i]>0)return false
  const c=replay(g),winner=i?'w':'b'
  const kingOnly=c.board().flat().filter(x=>x?.color===winner).every(x=>x.type==='k')
  await conclude(row,g,kingOnly?'½':i?'1-0':'0-1',kingOnly?'Süre doldu; rakipte yalnız şah var.':'Süre doldu',now)
  await saveGame(row,g)
  return true
 }
 async function ratedPairAvailable(a,b,now){
  const old=await stmt('SELECT data FROM play_games WHERE closed>? AND ((white=? AND black=?) OR (white=? AND black=?))').all(now-86400000,a,b,b,a)
  return old.filter(x=>json(x).rated&&json(x).moves.length>=2).length<3
 }
 async function start(a,b,control,rated,now){
  ensure(byControl.has(control)&&(!rated||control!=='free'),'Geçersiz zaman kontrolü.')
  await checkAdmission(a,b,control,rated)
  const [white,black]=randomInt(2)?[a,b]:[b,a],rule=byControl.get(control),id=randomUUID()
  const g={control,rated:!!rated,minutes:rule.minutes,increment:rule.increment,moves:[],time:rule.minutes?[rule.minutes*60000,rule.minutes*60000]:null,since:now,started:now,result:'',closed:0,spent:[],messages:[],drawOffer:null}
  await stmt('INSERT INTO play_games VALUES(?,?,?,?,?,?)').run(id,white,black,0,g.time?now+g.time[0]:null,JSON.stringify(g))
  for(const uid of [a,b]){
   await stmt('DELETE FROM play_queue WHERE account=?').run(uid)
   if(control!=='free')await stmt('DELETE FROM play_invites WHERE sender=? OR target=?').run(uid,uid)
  }
  await stmt('DELETE FROM play_invites WHERE (sender=? AND target=?) OR (sender=? AND target=?)').run(a,b,b,a)
  return id
 }
 async function presentGame(row,uid,now){
  ensure(row&&(row.white===uid||row.black===uid),'Maç bulunamadı.')
  const g=json(row)
  const w=await profile(row.white,now),b=await profile(row.black,now)
  const side=row.white===uid?'w':'b'
  const communication=await chat.view(row,uid,now)
  const board=replay(g)
  const legalMoves=!g.result&&board.turn()===side?board.moves({verbose:true}).map(m=>m.from+m.to+(m.promotion||'')):[]
  return {id:row.id,...g,fen:board.fen(),legalMoves,communication,side,white:publicProfile(w,now),black:publicProfile(b,now),drawOffer:g.drawOffer===uid?'mine':g.drawOffer?'theirs':null,messages:(communication.allowed.preset?g.messages:[]).map(({by,...v})=>({...v,side:by===uid?'mine':'theirs'})),now}
 }
 async function rules(uid,mem){
  const out=[]
  for(const m of mem.filter(x=>['Yönetici','Veli','Öğretmen'].includes(x.role))){
   const school=await stmt('SELECT name,groups_json FROM schools WHERE id=?').get(m.school)
   if(m.role==='Öğretmen'){
    for(const group of JSON.parse(school?.groups_json||'[]')){
     const r=await stmt('SELECT enabled FROM play_class_policy WHERE school=? AND group_name=? AND teacher=?').get(m.school,group,uid)
     out.push({school:m.school,name:school.name,group,role:m.role,enabled:r?!!r.enabled:true,cross:false,channels:await chat.rule(uid,m,group),directMedia:await chat.directRule(uid,m,group)})
    }
   }else{
    const r=m.role==='Yönetici'?await schoolPolicy(m.school):(await stmt('SELECT enabled,cross_school FROM play_guardian WHERE school=? AND kid=? AND guardian=?').get(m.school,m.kid,uid))||{enabled:1,cross_school:0}
    out.push({school:m.school,name:school?.name,role:m.role,enabled:!!r.enabled,cross:!!r.cross_school,channels:await chat.rule(uid,m),directMedia:await chat.directRule(uid,m)})
   }
  }
  return out
 }
 async function lobby(uid,p,now){
  const sc=await scope(uid,p),mem=await memberships(uid)
  const friends=[]
  for(const r of await stmt('SELECT * FROM play_friends WHERE a=? OR b=? ORDER BY stamp DESC').all(uid,uid)){
   const other=r.a===uid?r.b:r.a,p2=await profile(other,now)
   if(await blocked(uid,other))continue
   const mayPlay=await compatible(uid,other,sc,await scope(other,p2),true)
   friends.push({...publicProfile(p2,now),online:mayPlay&&now-Number(p2.seen)<onlineMs,status:r.status==='accepted'?'friend':r.requester===uid?'sent':'received',mayPlay})
  }
  const invites=[]
  for(const r of await stmt('SELECT * FROM play_invites WHERE (sender=? OR target=?) AND until>? ORDER BY until DESC').all(uid,uid,now)){
   const other=r.sender===uid?r.target:r.sender
   if(await blocked(uid,other))continue
   invites.push({id:r.id,person:publicProfile(await profile(other,now),now),control:r.control,incoming:r.target===uid})
  }
  const ongoing=await activeGames(uid)
  const current=[]
  for(const row of ongoing)current.push(await presentGame(row,uid,now))
  const history=[]
  for(const r of await stmt('SELECT * FROM play_games WHERE closed>0 AND (white=? OR black=?) ORDER BY closed DESC LIMIT 30').all(uid,uid)){
   const g=json(r)
   history.push({id:r.id,result:g.result,reason:g.reason,control:g.control,rated:g.rated,closed:g.closed,side:r.white===uid?'w':'b',opponent:publicProfile(await profile(await opponent(r,uid),now),now).alias})
  }
  const queued=await stmt('SELECT control,rated,until FROM play_queue WHERE account=? AND until>?').get(uid,now)
  return {me:{...publicProfile(p,now),username:(await stmt('SELECT handle FROM accounts WHERE id=?').get(uid))?.handle,showUsername:json(p).showUsername===true,canShowUsername:(await access(db,uid)).mode==='student',code:p.code,enabled:json(p).enabled,cross:json(p).cross,personalFriends:json(p).personalFriends===true,channels:defaultChatChannels(json(p).chat),directMedia:json(p).directMedia!==false,effective:sc},rules:await rules(uid,mem),friends,invites,queue:queued||null,active:current[0]||null,activeGames:current,maxFreeGames:MAX_FREE_GAMES,history}
 }
 async function leaderboard(uid,p,kind,now){
  ensure(['class','school','global'].includes(kind),'Geçersiz sıralama türü.')
  const scopeMe=await scope(uid,p)
  if(kind==='global')ensure(scopeMe.cross,'Genel sıralama için karşılıklı okul dışı oyun izni gerekir.')
  const results=[]
  // Pilot: bounded authenticated leaderboard; show only the selected player alias, never private student records.
  for(const q of await stmt('SELECT * FROM play_profiles ORDER BY seen DESC LIMIT 1000').all()){
   if(!json(q).rating.games||await blocked(uid,q.account))continue
   const sc=await scope(q.account,q)
   if(!sc.enabled)continue
   const match=kind==='global'?sc.cross:scopeMe.regions.some(a=>sc.regions.some(b=>a.school===b.school&&(kind==='school'||a.group===b.group)))
   if(match)results.push({...publicProfile(await profile(q.account,now),now),self:q.account===uid})
  }
  return results.sort((a,b)=>b.rating-a.rating||b.games-a.games).slice(0,50)
 }
 async function command(uid,a,now){
  return guarded(async()=>{
   now??=Date.now()
   const p=await profile(uid,now,true),data=json(p),sc=await scope(uid,p),changed=new Set([uid])
   let result
   const otherById=async()=>{const q=await lookup(a.person);ensure(q&&q.account!==uid,'Oyuncu bulunamadı.');return q}
   const mark=q=>changed.add(q)
   const requireCompatible=async(q,known=true)=>ensure(await compatible(uid,q.account,sc,await scope(q.account,q),known),'Bu maç veya arkadaşlık için gerekli izinler bulunmuyor.')
   switch(a.op){
    case 'lobby':result=await lobby(uid,p,now);changed.clear();break
    case 'settings':{
     ensure(typeof a.enabled==='boolean'&&typeof a.cross==='boolean')
     if(a.cross&&!data.cross)ensure(a.adultConfirmed===true,'Okul dışı oyun için yetişkin gözetimi onayı gerekir.')
     if(a.personalFriends!==undefined)ensure(typeof a.personalFriends==='boolean','Arkadaş izni geçersiz.')
     data.enabled=a.enabled;data.cross=a.cross
     if(a.personalFriends!==undefined)data.personalFriends=a.personalFriends
     await stmt('UPDATE play_profiles SET data=? WHERE account=?').run(JSON.stringify(data),uid)
     if(!data.enabled)await stmt('DELETE FROM play_queue WHERE account=?').run(uid)
     for(const x of await chat.revalidateCalls(now,{account:uid}))mark(x)
     result={ok:true};break
    }
    case 'playerName':{
     ensure((await access(db,uid)).mode==='student'&&typeof a.show==='boolean','Oyuncu adı tercihi geçersiz.')
     const username=(await stmt('SELECT handle FROM accounts WHERE id=?').get(uid))?.handle
     // Only the authenticated player can authorize their own login name as the public alias.
     // Keep the old alias for reversible opt-out; never expose account IDs or friend codes.
     if(a.show)ensure(safeUsername(username),'Bu kullanıcı adı kişisel bilgi içerebilir; gizli kalmalıdır.')
     if(!data.showUsername)data.privateAlias=p.alias
     data.showUsername=a.show
     const alias=a.show?username:(data.privateAlias||'Kaşif '+randomBytes(4).toString('hex').toUpperCase())
     await stmt('UPDATE play_profiles SET alias=?,data=? WHERE account=?').run(alias,JSON.stringify(data),uid)
     for(const current of await activeGames(uid))mark(await opponent(current,uid))
     result={ok:true};break
    }
    case 'chatPrefs':{
     ensure(a.channels&&channels.every(k=>typeof a.channels[k]==='boolean'),'İletişim tercihi geçersiz.')
     data.chat=Object.fromEntries(channels.map(k=>[k,a.channels[k]]))
     ensure(a.directMedia===undefined||typeof a.directMedia==='boolean','Doğrudan bağlantı tercihi geçersiz.')
     if(a.directMedia!==undefined)data.directMedia=a.directMedia
     await stmt('UPDATE play_profiles SET data=? WHERE account=?').run(JSON.stringify(data),uid);for(const x of await chat.revalidateCalls(now,{account:uid}))mark(x);result={ok:true};break
    }
    case 'chatPolicy':await chat.savePolicy(uid,a);for(const x of await chat.revalidateCalls(now,{school:a.school}))mark(x);result={ok:true};break
    case 'chatReports':result={rows:await chat.reports(uid,a.school)};changed.clear();break
    case 'chatModerate':{const target=await chat.moderate(uid,a,now);mark(target);for(const x of await chat.revalidateCalls(now,{account:target}))mark(x);result={rows:await chat.reports(uid,a.school)};break}
    case 'chatSend':case 'chatVoice':case 'chatCall':case 'chatAccept':case 'chatEnd':case 'chatRTC':case 'chatICE':case 'chatRetry':case 'chatReconnect':case 'chatHeartbeat':case 'chatSDP':case 'chatReport':{
     const row=await stmt('SELECT * FROM play_games WHERE id=? AND (white=? OR black=?)').get(a.game,uid,uid)
     ensure(row,'Maç bulunamadı.')
     const g=json(row)
     if(await timeout(row,g,now)){await chat.clear(row.id);return {result:{error:'Maç sona erdi.'},changed:[uid,await opponent(row,uid)]}}
     result=await chat.execute(row,uid,a,now)
     if(['chatVoice','chatRTC','chatICE','chatHeartbeat'].includes(a.op))changed.clear();else mark(await opponent(row,uid))
     break
    }
    case 'schoolPolicy':{
     const m=(await memberships(uid)).find(x=>x.school===a.school&&['Veli','Yönetici','Öğretmen'].includes(x.role))
     ensure(m&&typeof a.enabled==='boolean'&&typeof a.cross==='boolean')
     if(m.role==='Yönetici')await stmt('INSERT INTO play_school_policy VALUES(?,?,?) ON CONFLICT(school) DO UPDATE SET enabled=excluded.enabled,cross_school=excluded.cross_school').run(m.school,Number(a.enabled),Number(a.cross))
     else if(m.role==='Öğretmen'){
      const school=await stmt('SELECT groups_json FROM schools WHERE id=?').get(m.school)
      ensure(a.cross===false&&JSON.parse(school.groups_json).includes(a.group),'Öğretmen yalnızca sınıfın oyun iznini yönetebilir.')
      await stmt('INSERT INTO play_class_policy VALUES(?,?,?,?) ON CONFLICT(school,group_name,teacher) DO UPDATE SET enabled=excluded.enabled').run(m.school,a.group,uid,Number(a.enabled))
     }else await stmt('INSERT INTO play_guardian VALUES(?,?,?,?,?) ON CONFLICT(school,kid,guardian) DO UPDATE SET enabled=excluded.enabled,cross_school=excluded.cross_school').run(m.school,m.kid,uid,Number(a.enabled),Number(a.cross))
     for(const x of await chat.revalidateCalls(now,{school:a.school}))mark(x)
     result={ok:true};break
    }
    case 'rotateCode':
     await stmt('UPDATE play_profiles SET code=? WHERE account=?').run(randomBytes(16).toString('hex'),uid);result={ok:true};break
    case 'friendRequest':{
     ensure(sc.enabled&&typeof a.code==='string'&&/^[a-f0-9]{32}$/i.test(a.code.trim()),'Geçerli arkadaş kodu girin.')
     const q=await stmt('SELECT * FROM play_profiles WHERE code=?').get(a.code.trim().toLowerCase())
     ensure(q&&q.account!==uid,'Arkadaş kodu geçersiz.')
     await requireCompatible(q)
     ensure(!(await relation(uid,q.account)),'Bu kişiyle zaten bir arkadaşlık isteği var.')
     const counts=await stmt('SELECT COUNT(*) AS n FROM play_friends WHERE a=? OR b=?').get(uid,uid)
     ensure(Number(counts.n)<100,'Arkadaş listesi sınırına ulaşıldı.')
     const otherCount=await stmt('SELECT COUNT(*) AS n FROM play_friends WHERE a=? OR b=?').get(q.account,q.account)
     ensure(Number(otherCount.n)<100,'Arkadaş listesi sınırına ulaşıldı.')
     await stmt('INSERT INTO play_friends VALUES(?,?,?,?,?)').run(...keyPair(uid,q.account),uid,'pending',now)
     mark(q.account);result={ok:true};break
    }
    case 'friendAccept':{
     const q=await otherById(),r=await relation(uid,q.account)
     ensure(r?.status==='pending'&&r.requester!==uid,'İstek bulunamadı.')
     await requireCompatible(q)
     await stmt("UPDATE play_friends SET status='accepted' WHERE a=? AND b=?").run(...keyPair(uid,q.account))
     mark(q.account);result={ok:true};break
    }
    case 'friendRemove':case 'block':case 'unblock':{
     const q=await otherById()
     if(a.op==='unblock')await stmt('DELETE FROM play_blocks WHERE owner=? AND target=?').run(uid,q.account)
     else{
      await stmt('DELETE FROM play_friends WHERE a=? AND b=?').run(...keyPair(uid,q.account))
      await stmt('DELETE FROM play_invites WHERE (sender=? AND target=?) OR (sender=? AND target=?)').run(uid,q.account,q.account,uid)
      if(a.op==='block')await stmt('INSERT INTO play_blocks VALUES(?,?) ON CONFLICT(owner,target) DO NOTHING').run(uid,q.account)
      for(const x of await chat.revalidateCalls(now,{account:uid}))mark(x)
     }
     mark(q.account);result={ok:true};break
    }
    case 'challenge':case 'rematch':{
     await stmt('DELETE FROM play_invites WHERE until<=?').run(now)
     ensure(byControl.has(a.control),'Zaman kontrolünü seçin.')
     let q
     if(a.op==='rematch'){
      const row=await stmt('SELECT * FROM play_games WHERE id=? AND closed>0 AND (white=? OR black=?)').get(a.game,uid,uid)
      ensure(row,'Maç bulunamadı.');q=await profile(await opponent(row,uid),now)
     }else{q=await otherById();ensure((await relation(uid,q.account))?.status==='accepted','Önce arkadaşlık isteğini kabul edin.')}
     await requireCompatible(q,(await relation(uid,q.account))?.status==='accepted')
     await checkAdmission(uid,q.account,a.control)
     ensure(!(await stmt('SELECT id FROM play_invites WHERE sender=? AND target=? AND until>?').get(uid,q.account,now)),'Bu oyuncuya zaten maç daveti gönderdin.')
     const count=await stmt('SELECT COUNT(*) AS n FROM play_invites WHERE sender=? AND until>?').get(uid,now)
     ensure(Number(count.n)<10,'Bekleyen maç daveti sınırına ulaşıldı.')
     await stmt('INSERT INTO play_invites VALUES(?,?,?,?,?)').run(randomUUID(),uid,q.account,a.control,now+120000)
     mark(q.account);result={ok:true};break
    }
    case 'accept':case 'decline':{
     const invite=await stmt('SELECT * FROM play_invites WHERE id=? AND until>?').get(a.id,now)
     ensure(invite&&(invite.target===uid||a.op==='decline'&&invite.sender===uid),'Davet geçersiz veya süresi doldu.')
     if(a.op==='accept'){
      const q=await profile(invite.sender,now);await requireCompatible(q,(await relation(uid,q.account))?.status==='accepted')
      result={game:await start(uid,invite.sender,invite.control,false,now)}
     }else{await stmt('DELETE FROM play_invites WHERE id=?').run(invite.id);result={ok:true}}
     mark(invite.sender);mark(invite.target);break
    }
    case 'queue':{
     ensure(sc.enabled,'Oyun iznin kapalı.')
     ensure(byControl.has(a.control)&&(!a.rated||a.control!=='free'),'Dereceli maç süreli olmalıdır.')
     const reason=await admission(uid,null,a.control,!!a.rated);ensure(!reason,reason)
     const candidates=await stmt('SELECT * FROM play_queue WHERE account<>? AND control=? AND rated=? AND until>? ORDER BY until LIMIT 100').all(uid,a.control,Number(!!a.rated),now)
     let game=null
     for(const r of candidates){
      const q=await profile(r.account,now),sq=await scope(r.account,q)
      if(now-Number(q.seen)>15000||!await compatible(uid,r.account,sc,sq)||await admission(uid,r.account,a.control,!!a.rated)||await admission(r.account,uid,a.control,!!a.rated))continue
      if(a.rated&&(Math.abs(data.rating.rating-json(q).rating.rating)>350||!await ratedPairAvailable(uid,r.account,now)))continue
      game=await start(uid,r.account,a.control,!!a.rated,now);mark(r.account);break
     }
     if(!game)await stmt('INSERT INTO play_queue VALUES(?,?,?,?) ON CONFLICT(account) DO UPDATE SET control=excluded.control,rated=excluded.rated,until=excluded.until').run(uid,a.control,Number(!!a.rated),now+120000)
     result={game,waiting:!game};break
    }
    case 'unqueue':await stmt('DELETE FROM play_queue WHERE account=?').run(uid);result={ok:true};break
    case 'leaderboard':result={rows:await leaderboard(uid,p,a.kind,now)};changed.clear();break
    case 'blocks':{
     result={rows:[]}
     for(const r of await stmt('SELECT target FROM play_blocks WHERE owner=?').all(uid))result.rows.push(publicProfile(await profile(r.target,now),now))
     changed.clear();break
    }
    case 'game':case 'move':case 'resign':case 'draw':case 'drawAccept':case 'drawDecline':case 'message':{
     const row=await stmt('SELECT * FROM play_games WHERE id=? AND (white=? OR black=?)').get(a.game,uid,uid)
     ensure(row,'Maç bulunamadı.')
     const g=json(row),other=await opponent(row,uid),side=row.white===uid?0:1
     if(await timeout(row,g,now))mark(other)
     if(a.op!=='game'&&!g.result){
      if(a.op==='move'){
       // Safety restrictions prevent *new* games; active games can still be finished/resigned.
       ensure(a.ply===g.moves.length&&g.moves.length%2===side,'Sıra sende değil veya tahta güncellendi.')
       ensure(typeof a.from==='string'&&typeof a.to==='string'&&/^[a-h][1-8]$/.test(a.from)&&/^[a-h][1-8]$/.test(a.to),'Geçersiz hamle.')
       const c=replay(g)
       let move;try{move=c.move({from:a.from,to:a.to,promotion:a.promotion||'q'})}catch{throw Error('Bu hamle yapılamaz.')}
       if(g.time){g.spent.push(Math.max(0,now-g.since));g.time=remaining(g,now);g.time[side]+=g.increment*1000;g.since=now}
       g.moves.push(move.san);g.drawOffer=null
       if(c.isCheckmate())await conclude(row,g,side?'0-1':'1-0','Mat',now)
       else if(c.isDraw())await conclude(row,g,'½','Beraberlik',now)
       else if(g.moves.length>=1000)await conclude(row,g,'½','Pilot maç hamle sınırı',now)
      }else if(a.op==='resign')await conclude(row,g,side?'1-0':'0-1','Terk',now)
      else if(a.op==='draw'){ensure(!g.drawOffer,'Bekleyen beraberlik teklifi var.');g.drawOffer=uid}
      else if(a.op==='drawAccept'){ensure(g.drawOffer&&g.drawOffer!==uid,'Beraberlik teklifi yok.');await conclude(row,g,'½','Anlaşmalı beraberlik',now)}
      else if(a.op==='drawDecline'){ensure(g.drawOffer,'Beraberlik teklifi yok.');g.drawOffer=null}
      else if(a.op==='message'){
       ensure(messages.includes(a.message)&&(await chat.allowed(row,uid,now)).preset,'Hazır mesaj dışında mesaj gönderilemez veya iletişim izni kapalı.')
       ensure(!g.messages.some(m=>m.by===uid&&now-m.at<5000),'Mesaj göndermek için birkaç saniye bekle.')
       g.messages=[...g.messages,{by:uid,text:a.message,at:now}].slice(-20)
      }
      await saveGame(row,g);if(g.result)await chat.clear(row.id);mark(other)
     }else if(a.op==='game')changed.delete(uid)
     else mark(other)
     result={game:await presentGame({...row,closed:g.closed,data:JSON.stringify(g)},uid,now)};break
    }
    default:throw Error('Geçersiz oyun işlemi.')
   }
   return {result,changed:[...changed]}
  })
 }
 let lastSweep=0
 async function tick(now=Date.now()){
  if(now-lastSweep>60000){lastSweep=now;await guarded(()=>chat.sweep(now))}
  const due=await stmt('SELECT id FROM play_games WHERE closed=0 AND deadline<=? LIMIT 100').all(now)
  if(!due.length)return []
  return guarded(async()=>{
   const changed=new Set()
   for(const {id} of due){
    const row=await stmt('SELECT * FROM play_games WHERE id=? AND closed=0').get(id)
    if(row&&await timeout(row,json(row),now)){changed.add(row.white);changed.add(row.black)}
   }
   return [...changed]
  })
 }
 return {command,tick}
}
