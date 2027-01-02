import {communicationPaused} from './operator-center.mjs'
import {randomUUID,createHmac} from 'node:crypto'
import {ensure} from './store.mjs'
import {access,isPlayerMode} from './access.mjs'
import {isOperator} from './operator.mjs'
export const channels=['text','voice','audio','video']
const off=()=>Object.fromEntries(channels.map(k=>[k,false]))
const bools=v=>Object.fromEntries(channels.map(k=>[k,v?.[k]===true]))
// Only a missing setting defaults to on; explicit false is never overwritten.
export const defaultChatChannels=v=>Object.fromEntries(channels.map(k=>[k,v?.[k]===undefined||v[k]===true]))
const parse=v=>v?JSON.parse(v):{}
// PostgreSQL BIGINT values arrive as strings; SQLite returns numbers. Only zero means active.
const isOpen=row=>row.closed===0||row.closed==='0'||row.closed===0n
const TTL=86400000, callTTL=15*60000
const badText=/(https?:|www\.|\b[a-z0-9-]+\.(?:com|net|org|tr|io|me)\b|[\w.+-]+@[\w.-]+|(?:\d[\s().+-]*){7,}|[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069])/iu
// Android's multiline editor sends LF; Windows copy/paste can send CRLF.
// Keep line breaks for display, but run the existing safety checks both with
// spaces and with line edges joined so splitting a contact detail cannot bypass them.
export function normalizeChatText(value){
 if(typeof value!=='string'||value.length>480)return null
 const text=value.replace(/\r\n|[\u2028\u2029]/g,'\n')
 if(text.length>240||!text.trim()||badText.test(text.replace(/\n/g,' '))||badText.test(text.split('\n').map(line=>line.trim()).join('')))return null
 return text.trim()
}
const voiceTypes=['audio/webm','audio/ogg','audio/mp4']
export function cleanMediaSDP(s,hybrid=false,trickle=false,directOnly=false){
 if(typeof s!=='string'||!s.length||s.length>26000||!s.startsWith('v=0'))return false
 const candidates=s.split(/\r?\n/).filter(l=>l.startsWith('a=candidate:'))
 if(trickle)return candidates.length===0&&/^m=(audio|video) /m.test(s)&&/^a=ice-ufrag:/m.test(s)&&/^a=ice-pwd:/m.test(s)&&!/^a=end-of-candidates/m.test(s)
 return candidates.length>0&&candidates.every(l=>{const fields=l.trim().split(/\s+/);return fields[6]==='typ'&&(hybrid?(directOnly?['host','srflx','prflx']:['host','srflx','prflx','relay']).includes(fields[7]):fields[7]==='relay')})
}
const MAX_ICE=64,MAX_ICE_BATCH=16
export function validTrickleCandidate(v,hybrid=false,directOnly=false){
 if(!v||typeof v.candidate!=='string'||v.candidate.length>1024||!/^candidate:[^\r\n]+$/.test(v.candidate))return false
 if(!Number.isInteger(v.sdpMLineIndex)||v.sdpMLineIndex<0||v.sdpMLineIndex>15)return false
 if(v.sdpMid!==null&&(typeof v.sdpMid!=='string'||!/^[-a-z0-9_.]{1,64}$/i.test(v.sdpMid)))return false
 const f=v.candidate.trim().split(/ +/)
 return f.length>=8&&/^candidate:[a-z0-9+/]{1,64}$/i.test(f[0])&&/^[12]$/.test(f[1])&&/^(udp|tcp)$/i.test(f[2])&&/^\d{1,10}$/.test(f[3])&&/^[a-z0-9.:%_-]{1,255}$/i.test(f[4])&&/^\d{1,5}$/.test(f[5])&&Number(f[5])>0&&Number(f[5])<=65535&&f[6]==='typ'&&(hybrid?(directOnly?['host','srflx','prflx']:['host','srflx','prflx','relay']).includes(f[7]):f[7]==='relay')
}
const stunUrls=()=>[...new Set((process.env.CHAT_STUN_URLS||'').split(',').map(v=>v.trim()).filter(v=>/^stun:(?:[a-z0-9.-]+|\[[a-f0-9:]+\])(?::[0-9]{1,5})?$/i.test(v)))]

const callDevice=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)?v:null
const config=()=>{const urls=(process.env.CHAT_TURN_URLS||'').split(',').map(v=>v.trim()).filter(v=>/^turns?:[^\s]+$/.test(v));const secret=process.env.CHAT_TURN_SECRET||'';return urls.length&&secret.length>=32?{urls,secret}:null}
const reportReasons=['Uygunsuz mesaj','Rahatsız etme','Kişisel bilgi isteme','Uygunsuz ses veya görüntü','Diğer']
export async function createCommunication(db,{memberships,compatible,scope,profile,relation,blocked}){
 const {stmt}=db
 await db.exec(`
 CREATE TABLE IF NOT EXISTS chat_policies(school TEXT REFERENCES schools ON DELETE CASCADE,owner TEXT REFERENCES accounts ON DELETE CASCADE,scope TEXT NOT NULL,data TEXT NOT NULL,PRIMARY KEY(school,owner,scope));
 CREATE TABLE IF NOT EXISTS chat_messages(id TEXT PRIMARY KEY,game TEXT REFERENCES play_games ON DELETE CASCADE,sender TEXT REFERENCES accounts ON DELETE CASCADE,kind TEXT NOT NULL,stamp BIGINT NOT NULL,payload TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS chat_messages_game ON chat_messages(game,stamp);
 CREATE TABLE IF NOT EXISTS chat_calls(game TEXT PRIMARY KEY REFERENCES play_games ON DELETE CASCADE,data TEXT NOT NULL,expires BIGINT NOT NULL);
 CREATE TABLE IF NOT EXISTS chat_call_requests(game TEXT REFERENCES play_games ON DELETE CASCADE,caller TEXT REFERENCES accounts ON DELETE CASCADE,stamp BIGINT NOT NULL,PRIMARY KEY(game,caller));
 CREATE TABLE IF NOT EXISTS chat_reports(id TEXT PRIMARY KEY,school TEXT REFERENCES schools ON DELETE CASCADE,reporter TEXT REFERENCES accounts ON DELETE CASCADE,target TEXT REFERENCES accounts ON DELETE CASCADE,stamp BIGINT NOT NULL,data TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS chat_reports_school ON chat_reports(school,stamp);
 CREATE TABLE IF NOT EXISTS chat_review(id TEXT PRIMARY KEY REFERENCES chat_reports(id) ON DELETE CASCADE,status TEXT NOT NULL,stamp BIGINT NOT NULL,reviewer TEXT REFERENCES accounts(id) ON DELETE SET NULL);
 CREATE TABLE IF NOT EXISTS chat_platform_holds(account TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,until BIGINT NOT NULL);
 CREATE TABLE IF NOT EXISTS chat_holds(school TEXT REFERENCES schools(id) ON DELETE CASCADE,account TEXT REFERENCES accounts(id) ON DELETE CASCADE,until BIGINT NOT NULL,PRIMARY KEY(school,account));
 `)
 async function policy(school,owner,key){return parse((await stmt('SELECT data FROM chat_policies WHERE school=? AND owner=? AND scope=?').get(school,owner,key))?.data)}
 async function prefs(uid){return defaultChatChannels(parse((await stmt('SELECT data FROM play_profiles WHERE account=?').get(uid))?.data).chat)}
 async function rights(uid,p,now){
  if(await communicationPaused(db)||!isPlayerMode((await access(db,uid)).mode))return off()
  if(Number((await stmt('SELECT until FROM chat_platform_holds WHERE account=?').get(uid))?.until)>now)return off()
  const ms=(await memberships(uid)).filter(x=>x.role==='Oyuncu')
  const own=await prefs(uid)
  const self=parse(p.data).directMedia!==false
  own.directMedia=self
  // Schools and linked guardians can veto any channel. Missing rules are open; stored denials win.
  for(const m of ms){
   if(Number((await stmt('SELECT until FROM chat_holds WHERE school=? AND account=?').get(m.school,uid))?.until)>now)return off()
   const people=await stmt('SELECT k,data FROM members WHERE school=?').all(m.school)
   const admins=[],parents=[]
   for(const x of people){const r=parse(x.data);if(r.role==='Yönetici'&&isPlayerMode((await access(db,x.k)).mode))admins.push(x.k)
    if(r.role==='Veli'&&r.kid===m.kid&&(await access(db,x.k)).mode==='parent')parents.push(x.k)}
   if(!admins.length)return off()
   const approvals=await Promise.all([...admins.map(u=>policy(m.school,u,'school')),...parents.map(u=>policy(m.school,u,'kid:'+m.kid))])
   own.directMedia=own.directMedia&&approvals.every(v=>v.directMedia!==false)
   const kid=parse((await stmt('SELECT data FROM kids WHERE school=? AND k=?').get(m.school,m.kid))?.data)
   const teachers=people.filter(x=>parse(x.data).role==='Öğretmen')
   for(const t of teachers){if(isPlayerMode((await access(db,t.k)).mode)){const v=await policy(m.school,t.k,'class:'+kid.group);if(Object.keys(v).length)approvals.push(v);if(v.directMedia===false)own.directMedia=false}}
   for(const k of channels)own[k]=own[k]&&approvals.every(a=>defaultChatChannels(a)[k])
  }
  return own
 }
 async function allowed(row,uid,now){
  const other=row.white===uid?row.black:row.white,p=await profile(uid,now),q=await profile(other,now),sa=await scope(uid,p),sb=await scope(other,q)
  const friendship=(await relation(uid,other))?.status==='accepted'
  const basic=isOpen(row)&&await compatible(uid,other,sa,sb,friendship)
  if(!basic)return {basic,preset:false,reason:'blocked',media:{audio:false,video:false},...off()}
  const a=await rights(uid,p,now),b=await rights(other,q,now),preset=a.text&&b.text
  // Live calls are available in any compatible match, with two-party consent.
  // Recorded voice messages keep the existing friend/unrated restriction.
  const friends=!parse(row.data).rated&&friendship
  const media={audio:a.audio&&b.audio,video:a.video&&b.video},relay=!!config()
  const sameSchool=sa.regions.some(x=>sb.regions.some(y=>x.school===y.school))
  const individual=!sa.regions.length&&!sb.regions.length
  const direct=relay&&stunUrls().length>0&&friends&&a.directMedia===true&&b.directMedia===true&&(sameSchool||individual)
  return {basic,preset,reason:'permissions',media,direct,text:preset,voice:friends&&a.voice&&b.voice,audio:media.audio&&relay,video:media.video&&relay}
 }
 async function clear(game){await stmt('DELETE FROM chat_messages WHERE game=?').run(game);await stmt('DELETE FROM chat_calls WHERE game=?').run(game);await stmt('DELETE FROM chat_call_requests WHERE game=?').run(game)}
 async function callState(row,uid,now,r,internal=false){
  const c=await stmt('SELECT data,expires FROM chat_calls WHERE game=?').get(row.id)
  if(!c)return null
  const v=parse(c.data)
  if(Number(c.expires)<=now||!r[v.kind]||(v.mediaMode==='hybrid'&&!r.direct)){await stmt('DELETE FROM chat_calls WHERE game=?').run(row.id);return null}
  const {callerDevice,receiverDevice,iceOffer,iceAnswer,iceOfferDone,iceAnswerDone,callerSeen,receiverSeen,lastReconnect,callerRoute,receiverRoute,...visible}=v
  return {...visible,...(internal?{callerDevice,receiverDevice,iceOffer,iceAnswer,iceOfferDone,iceAnswerDone,callerSeen,receiverSeen,lastReconnect,callerRoute,receiverRoute}:{}),caller:v.caller===uid?'mine':'theirs',offerer:(v.offerer||v.caller)===uid?'mine':'theirs',expires:Number(c.expires)}
 }
 async function view(row,uid,now){
  if(!isOpen(row))return {allowed:{basic:false,preset:false,...off()},messages:[],call:null,relay:!!config()}
  const r=await allowed(row,uid,now)
  const msgs=r.basic?(await stmt('SELECT id,sender,kind,stamp,payload FROM chat_messages WHERE game=? AND stamp>? ORDER BY stamp,id').all(row.id,now-TTL)).filter(m=>m.kind==='emoji'?r.preset:r[m.kind]).map(m=>({id:m.id,side:m.sender===uid?'mine':'theirs',kind:m.kind,at:Number(m.stamp),...(m.kind==='voice'?{mime:parse(m.payload).mime}:{text:parse(m.payload).text})})):[]
  return {allowed:r,messages:msgs,call:await callState(row,uid,now,r),relay:!!config()}
 }
 async function rule(uid,m,group){const key=m.role==='Yönetici'?'school':m.role==='Veli'?'kid:'+m.kid:'class:'+group
  const p=await policy(m.school,uid,key)
  return defaultChatChannels(p)
 }
 async function directRule(uid,m,group){
  const p=await policy(m.school,uid,m.role==='Yönetici'?'school':m.role==='Veli'?'kid:'+m.kid:'class:'+group)
  return p.directMedia!==false
 }
 async function savePolicy(uid,a){
  const m=(await memberships(uid)).find(x=>x.school===a.school&&['Veli','Yönetici','Öğretmen'].includes(x.role))
  ensure(m&&a.channels&&channels.every(k=>typeof a.channels[k]==='boolean'),'İletişim izni değiştirme yetkiniz yok.')
  if(m.role==='Öğretmen'){const s=await stmt('SELECT groups_json FROM schools WHERE id=?').get(m.school);ensure(s&&JSON.parse(s.groups_json).includes(a.group),'Sınıf bulunamadı.')}
  const key=m.role==='Yönetici'?'school':m.role==='Veli'?'kid:'+m.kid:'class:'+a.group
  ensure(a.directMedia===undefined||typeof a.directMedia==='boolean','Doğrudan bağlantı izni geçersiz.')
  const old=await policy(m.school,uid,key)
  const next={...bools(a.channels)}
  if(a.directMedia!==undefined)next.directMedia=a.directMedia
  else if(typeof old.directMedia==='boolean')next.directMedia=old.directMedia
  await stmt('INSERT INTO chat_policies VALUES(?,?,?,?) ON CONFLICT(school,owner,scope) DO UPDATE SET data=excluded.data').run(m.school,uid,key,JSON.stringify(next))
 }
 async function reports(uid,school){
  const central=school===null
  ensure(central?isOperator(uid)&&(await access(db,uid)).mode==='staff':(await memberships(uid)).some(m=>m.school===school&&m.role==='Yönetici'),'Bildirimleri yalnız yetkili yönetici görebilir.')
  async function nickname(account){const m=(await memberships(account)).find(x=>x.school===school&&x.role==='Oyuncu');return m?parse((await stmt('SELECT data FROM kids WHERE school=? AND k=?').get(school,m.kid))?.data).name||null:null}
  const sql='SELECT r.id,r.stamp,r.data,r.reporter,r.target,v.status FROM chat_reports r LEFT JOIN chat_review v ON v.id=r.id WHERE r.school'+(central?' IS NULL':'=?')+' ORDER BY r.stamp DESC LIMIT 100'
  const rows=await stmt(sql).all(...(central?[]:[school]))
  return Promise.all(rows.map(async x=>({id:x.id,at:Number(x.stamp),...parse(x.data),reporterNick:central?null:await nickname(x.reporter),targetNick:central?null:await nickname(x.target),status:x.status||'new',holdUntil:Number((central?await stmt('SELECT until FROM chat_platform_holds WHERE account=?').get(x.target):await stmt('SELECT until FROM chat_holds WHERE school=? AND account=?').get(school,x.target))?.until)||0})))
 }
 async function moderate(uid,a,now){
  const central=a.school===null
  ensure(central?isOperator(uid)&&(await access(db,uid)).mode==='staff':(await memberships(uid)).some(m=>m.school===a.school&&m.role==='Yönetici'),'Yalnız yetkili yönetici inceleme yapabilir.')
  ensure(['reviewed','dismissed','hold24','hold7','release'].includes(a.action),'Geçersiz inceleme kararı.')
  const r=central?await stmt('SELECT * FROM chat_reports WHERE school IS NULL AND id=?').get(a.id):await stmt('SELECT * FROM chat_reports WHERE school=? AND id=?').get(a.school,a.id)
  ensure(r,'Bildirim bulunamadı.')
  const status=a.action==='dismissed'?'dismissed':'reviewed'
  if(['hold24','hold7','release'].includes(a.action)){
   if(central){
    if(a.action==='release')await stmt('DELETE FROM chat_platform_holds WHERE account=?').run(r.target)
    else await stmt('INSERT INTO chat_platform_holds VALUES(?,?) ON CONFLICT(account) DO UPDATE SET until=excluded.until').run(r.target,now+(a.action==='hold7'?7:1)*TTL)
   }else{
    ensure((await memberships(r.target)).some(m=>m.school===a.school&&m.role==='Oyuncu'),'Öğrenci artık bu okulda değil.')
    if(a.action==='release')await stmt('DELETE FROM chat_holds WHERE school=? AND account=?').run(a.school,r.target)
    else await stmt('INSERT INTO chat_holds VALUES(?,?,?) ON CONFLICT(school,account) DO UPDATE SET until=excluded.until').run(a.school,r.target,now+(a.action==='hold7'?7:1)*TTL)
   }
  }
  await stmt('INSERT INTO chat_review VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET status=excluded.status,stamp=excluded.stamp,reviewer=excluded.reviewer').run(r.id,status,now,uid)
  await stmt('INSERT INTO audit(school,actor,op,stamp,detail) VALUES(?,?,?,?,?)').run(a.school,uid,'chatModerate',now,JSON.stringify({report:r.id,action:a.action}))
  return r.target
 }
 async function execute(row,uid,a,now){
  const other=row.white===uid?row.black:row.white, r=await allowed(row,uid,now)
  if(a.op==='chatReport'){
   ensure(isOpen(row)||now-Number(row.closed)<=TTL,'Bildirim süresi doldu.')
   ensure(reportReasons.includes(a.reason),'Bildirim nedeni seçin.')
   const sa=await scope(uid,await profile(uid,now)),sb=await scope(other,await profile(other,now))
   const schools=[...new Set(sa.regions.filter(x=>sb.regions.some(y=>x.school===y.school)).map(x=>x.school))]
   // If there is no shared school, report to the platform operator. Never reveal an unrelated school's data.
   if(!schools.length)schools.push(null)
   const old=await stmt('SELECT id FROM chat_reports WHERE reporter=? AND target=? AND stamp>?').get(uid,other,now-60000)
   ensure(!old,'Yeni bildirim için bir dakika bekle.')
   const msg=typeof a.messageId==='string'?await stmt('SELECT kind,payload FROM chat_messages WHERE game=? AND id=? AND sender=?').get(row.id,a.messageId,other):null
   const p=await profile(uid,now),q=await profile(other,now)
   for(const id of schools)await stmt('INSERT INTO chat_reports VALUES(?,?,?,?,?,?)').run(randomUUID(),id,uid,other,now,JSON.stringify({reporter:p.alias,target:q.alias,reason:a.reason,game:row.id,excerpt:msg?.kind==='text'?parse(msg.payload).text:null}))
   return {ok:true,destination:schools.includes(null)?'platform':'school'}
  }
  ensure(isOpen(row),'Maç sona erdi.')
  if(a.op==='chatEnd'){
   const v=await stmt('SELECT data FROM chat_calls WHERE game=?').get(row.id),c=parse(v?.data)
   if(v&&c.id===a.call){
    const owner=c.caller===uid?c.callerDevice:c.receiverDevice
    // A background tab/device must never end another device's call. Explicit hang-up remains possible.
    if(a.automatic===true&&(owner&&owner!==callDevice(a.device)||(c.attempt||0)>0&&a.attempt!==c.attempt))return {ok:true}
    await stmt('DELETE FROM chat_calls WHERE game=?').run(row.id)
   }
   return {ok:true}
  }
  ensure(r.basic,'İletişim izni kapalı.')
  if(a.op==='chatSend'){
   const k=a.kind;let payload
   if(k==='emoji'){ensure(r.preset&&['👍','👏','🙂','🤝','🎉','♟️','❤️','😮'].includes(a.text),'Emoji geçersiz.');payload={text:a.text}}
   else if(k==='text'){const text=normalizeChatText(a.text);ensure(r.text&&text!==null,'Yazışma izni, uzunluk veya kişisel bilgi sınırı.');payload={text}}
   else if(k==='voice'){
    ensure(r.voice&&voiceTypes.includes(a.mime)&&typeof a.audio==='string'&&a.audio.length<=262144&&/^[A-Za-z0-9+/]+={0,2}$/.test(a.audio),'Sesli mesaj izni veya dosya sınırı.')
    const b=Buffer.from(a.audio,'base64');ensure(b.length>16&&b.length<=196608&&(a.mime==='audio/webm'?b.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3])):a.mime==='audio/ogg'?b.subarray(0,4).toString()==='OggS':b.subarray(4,8).toString()==='ftyp'),'Ses biçimi geçersiz.')
    payload={mime:a.mime,audio:a.audio}
   }else throw Error('Geçersiz iletişim türü.')
   const last=await stmt('SELECT id FROM chat_messages WHERE game=? AND sender=? AND stamp>?').get(row.id,uid,now-(k==='voice'?10000:2000))
   ensure(!last,'Yeni mesaj için birkaç saniye bekle.')
   if(k==='voice'){const n=await stmt("SELECT COUNT(*) AS n FROM chat_messages WHERE game=? AND kind='voice'").get(row.id);ensure(Number(n.n)<8,'Bu maçın ses kaydı sınırına ulaşıldı.')}
   await stmt('INSERT INTO chat_messages VALUES(?,?,?,?,?,?)').run(randomUUID(),row.id,uid,k,now,JSON.stringify(payload))
   const old=await stmt('SELECT id FROM chat_messages WHERE game=? ORDER BY stamp DESC,id DESC').all(row.id)
   for(const m of old.slice(50))await stmt('DELETE FROM chat_messages WHERE id=?').run(m.id)
   return {ok:true}
  }
  if(a.op==='chatVoice'){
   ensure(r.voice&&typeof a.id==='string','Sesli mesaj izni kapalı.')
   const m=await stmt("SELECT payload FROM chat_messages WHERE game=? AND id=? AND kind='voice' AND stamp>?").get(row.id,a.id,now-TTL);ensure(m,'Sesli mesaj bulunamadı.')
   return parse(m.payload)
  }
  const current=await callState(row,uid,now,r,true)
  if(a.op==='chatCall'){
   ensure(['audio','video'].includes(a.kind)&&r[a.kind]&&!current,'Görüşme izni veya medya sunucusu yok; başka görüşme açık olabilir.')
   // One media call per player across all simultaneous boards. The guarded
   // play transaction protects this check against concurrent requests.
   const others=await stmt('SELECT g.* FROM play_games g JOIN chat_calls c ON c.game=g.id WHERE g.closed=0 AND g.id<>? AND c.expires>? AND (g.white=? OR g.black=? OR g.white=? OR g.black=?)').all(row.id,now,uid,uid,other,other)
   for(const match of others){
    const rights=await allowed(match,match.white,now)
    ensure(!await callState(match,match.white,now,rights),'Oyunculardan birinin başka maçta görüşmesi var.')
   }
   // Limit repeated unsolicited ringing in rated or non-friend matches.
   if(parse(row.data).rated||(await relation(uid,other))?.status!=='accepted'){
    const last=await stmt('SELECT stamp FROM chat_call_requests WHERE game=? AND caller=?').get(row.id,uid)
    ensure(!last||now-Number(last.stamp)>=30000,'Yeni görüşme isteği için 30 saniye bekle.')
    await stmt('INSERT INTO chat_call_requests VALUES(?,?,?) ON CONFLICT(game,caller) DO UPDATE SET stamp=excluded.stamp').run(row.id,uid,now)
   }
   const callId=randomUUID()
   await stmt('INSERT INTO chat_calls VALUES(?,?,?)').run(row.id,JSON.stringify({id:callId,kind:a.kind,caller:uid,callerDevice:callDevice(a.device),callerClient:['android','web'].includes(a.client)?a.client:'legacy',hybridCapable:a.hybrid===true,retryCapable:a.retry===true,reconnectCapable:a.reconnect===true,trickleCapable:a.trickle===true,status:'ringing'}),now+45000);return {ok:true,callId}
  }
  ensure(current&&a.call===current.id,'Görüşme bulunamadı.')
  const c={...current,caller:current.caller==='mine'?uid:other,offerer:current.offerer==='mine'?uid:other};delete c.expires
  if(a.op==='chatAccept'){
   ensure(current.caller==='theirs'&&current.status==='ringing','Bu görüşme isteğini kabul edemezsin.')
   // Only two opted-in clients may reverse negotiation. Ringing and consent remain unchanged.
   c.offerer=c.callerClient==='android'&&a.client==='web'?uid:c.caller
   c.receiverDevice=callDevice(a.device)
   c.mediaMode=r.direct&&c.hybridCapable===true&&a.hybrid===true?'hybrid':'relay'
   c.retryCapable=c.retryCapable===true&&a.retry===true;c.reconnectCapable=c.reconnectCapable===true&&a.reconnect===true&&!!c.callerDevice&&!!c.receiverDevice;c.attempt=0
   // Both compatible, consenting devices must qualify for direct media.
   // Durable calls start with STUN only; TURN is allocated only after failure.
   c.directCapable=c.mediaMode==='hybrid'
   c.directOnly=c.directCapable&&c.reconnectCapable
   if(c.reconnectCapable){c.callerSeen=now;c.receiverSeen=now}
   c.trickleCapable=c.trickleCapable===true&&a.trickle===true&&c.retryCapable&&c.mediaMode==='hybrid'&&!!c.callerDevice&&!!c.receiverDevice
   c.status='accepted';await stmt('UPDATE chat_calls SET data=?,expires=? WHERE game=?').run(JSON.stringify(c),now+callTTL,row.id);return {ok:true,callId:c.id}
  }
  ensure(current.status==='accepted','Önce görüşmeyi kabul et.')
  const owner=current.caller==='mine'?c.callerDevice:c.receiverDevice
  ensure(!owner||owner===callDevice(a.device),'Görüşme başka bir cihazda açık.')
  // Same accepted call; only its two consenting devices can renew media.
  // A stale simultaneous request acknowledges the existing generation instead
  // of starting another negotiation. Never recreate a deleted/hung-up call.
  if(a.op==='chatHeartbeat'){
   ensure(c.reconnectCapable===true&&owner&&owner===callDevice(a.device),'Görüşme devamlılığı kullanılamıyor.')
   if(current.caller==='mine')c.callerSeen=now;else c.receiverSeen=now
   // A bounded, redacted client observation; never store IP, SDP or media bytes here.
   if(a.attempt===(c.attempt||0)&&['direct','relay','unknown'].includes(a.route)){
    const path=a.route==='direct'&&c.mediaMode!=='hybrid'?'unknown':a.route
    c[current.caller==='mine'?'callerRoute':'receiverRoute']={path,stamp:now,attempt:c.attempt||0}
   }
   const both=now-Number(c.callerSeen||0)<=120000&&now-Number(c.receiverSeen||0)<=120000
   await stmt('UPDATE chat_calls SET data=?,expires=? WHERE game=?').run(JSON.stringify(c),both?now+callTTL:current.expires,row.id)
   return {ok:true,attempt:c.attempt||0}
  }
  if(a.op==='chatReconnect'){
   ensure(c.reconnectCapable===true&&owner&&owner===callDevice(a.device)&&['gather','connect','disconnect','signaling'].includes(a.reason)&&Number.isSafeInteger(a.attempt)&&a.attempt>=0&&a.attempt<=(c.attempt||0),'Yeniden bağlantı isteği geçersiz.')
   if(a.attempt<(c.attempt||0))return {ok:true,attempt:c.attempt}
   if(now-Number(c.lastReconnect||0)<4000)return {ok:true,attempt:c.attempt||0,waitMs:4000-(now-Number(c.lastReconnect))}
   // Retry P2P after a working connection drops, or after a failed relay.
   // Only a failed STUN-only negotiation falls back to TURN.
   // Older active hybrid calls are eligible; never infer eligibility from an old relay call.
   const eligible=r.direct&&(c.directCapable===true||c.directCapable===undefined&&c.mediaMode==='hybrid')
   c.directCapable=eligible
   const direct=eligible&&(c.directOnly!==true||a.wasConnected===true)
   c.attempt=(c.attempt||0)+1;c.mediaMode=direct?'hybrid':'relay';c.directOnly=direct;c.trickleCapable=false;c.retryReason=a.reason;c.lastReconnect=now
   delete c.offer;delete c.answer;delete c.iceOffer;delete c.iceAnswer;delete c.iceOfferDone;delete c.iceAnswerDone
   await stmt('UPDATE chat_calls SET data=? WHERE game=?').run(JSON.stringify(c),row.id)
   return {ok:true,attempt:c.attempt}
  }
  if(a.op==='chatRetry'){
   ensure(c.retryCapable===true&&['gather','connect','disconnect','signaling'].includes(a.reason)&&a.attempt===0,'Yeniden bağlantı isteği geçersiz.')
   if(c.attempt===1&&c.mediaMode==='relay')return {ok:true,attempt:1}
   ensure(c.mediaMode==='hybrid'&&(c.attempt||0)===0&&r.direct&&config(),'Yeniden bağlantı kullanılamıyor.')
   c.attempt=1;c.mediaMode='relay';c.directOnly=false;c.trickleCapable=false;c.retryReason=a.reason;delete c.offer;delete c.answer;delete c.iceOffer;delete c.iceAnswer;delete c.iceOfferDone;delete c.iceAnswerDone
   await stmt('UPDATE chat_calls SET data=? WHERE game=?').run(JSON.stringify(c),row.id)
   return {ok:true,attempt:1}
  }
  ensure((a.attempt??0)===(c.attempt||0),'Medya bağlantısı yenilendi.')
  if(a.op==='chatRTC'){
   const conf=config();ensure(conf,'Medya sunucusu yapılandırılmamış.')
   const username=Math.floor((current.expires+5*60000)/1000)+':'+current.id+':'+(current.caller==='mine'?'a':'b')
   const hybrid=c.mediaMode==='hybrid'&&r.direct
   const iceServers=hybrid&&c.directOnly===true?[{urls:stunUrls()}]:[...(hybrid?[{urls:stunUrls()}]:[]),{urls:conf.urls,username,credential:createHmac('sha1',conf.secret).update(username).digest('base64')}]
   return {iceServers,iceTransportPolicy:hybrid?'all':'relay'}
  }
  if(a.op==='chatICE'){
   ensure(c.trickleCapable===true&&c.mediaMode==='hybrid'&&r.direct&&owner&&owner===callDevice(a.device),'ICE aktarımı kullanılamıyor.')
   const mine=current.offerer==='mine'?'iceOffer':'iceAnswer',peer=mine==='iceOffer'?'iceAnswer':'iceOffer'
   const localSdp=mine==='iceOffer'?'offer':'answer',remoteSdp=peer==='iceOffer'?'offer':'answer'
   const batch=a.candidates??[],after=a.after??0
   ensure(Array.isArray(batch)&&batch.length<=MAX_ICE_BATCH&&batch.every(v=>validTrickleCandidate(v,true,c.directOnly===true))&&Number.isInteger(after)&&after>=0&&after<=MAX_ICE&&(a.complete===undefined||typeof a.complete==='boolean'),'Geçersiz ICE bağlantı bilgisi.')
   const list=c[mine]||[],remote=c[peer]||[]
   ensure(after<=remote.length,'ICE aday sırası geçersiz.')
   if(batch.length||a.complete===true){
    ensure(c[localSdp],'Önce yerel medya bilgisini gönder.')
    const known=new Set(list.map(v=>JSON.stringify(v))),merged=[...list]
    for(const v of batch){const item={candidate:v.candidate,sdpMid:v.sdpMid,sdpMLineIndex:v.sdpMLineIndex};const key=JSON.stringify(item);if(!known.has(key)){ensure(!c[mine+'Done']&&merged.length<MAX_ICE,'ICE aday sınırı aşıldı.');known.add(key);merged.push(item)}}
    if(merged.length!==list.length||a.complete===true&&!c[mine+'Done']){
     c[mine]=merged;if(a.complete===true)c[mine+'Done']=true
     await stmt('UPDATE chat_calls SET data=? WHERE game=?').run(JSON.stringify(c),row.id)
    }
   }
   return {candidates:remote.slice(after),after:remote.length,remoteComplete:c[peer+'Done']===true,...(a.wantSDP===true?{remoteSDP:c[remoteSdp]||null}:{})}
  }
  if(a.op==='chatSDP'){
   ensure(cleanMediaSDP(a.sdp,c.mediaMode==='hybrid'&&r.direct,c.trickleCapable===true,c.directOnly===true),c.mediaMode==='hybrid'?'Geçersiz medya adresi.':'Yalnızca TURN aktarma bağlantısı kabul edilir.')
   if(a.type==='offer'){ensure(current.offerer==='mine'&&!c.offer,'Teklif geçersiz.');c.offer=a.sdp}
   else if(a.type==='answer'){ensure(current.offerer==='theirs'&&c.offer&&!c.answer,'Yanıt geçersiz.');c.answer=a.sdp}
   else throw Error('Görüşme sinyali geçersiz.')
   await stmt('UPDATE chat_calls SET data=? WHERE game=?').run(JSON.stringify(c),row.id);return {ok:true}
  }
  throw Error('Geçersiz iletişim işlemi.')
 }
 // Delete revoked active call state during the settings transaction, not only on the next player poll.
 async function revalidateCalls(now,{school,account}={}){
  const rows=school?await stmt('SELECT g.* FROM play_games g JOIN chat_calls c ON c.game=g.id WHERE EXISTS (SELECT 1 FROM members m WHERE m.school=? AND (m.k=g.white OR m.k=g.black))').all(school):await stmt('SELECT g.* FROM play_games g JOIN chat_calls c ON c.game=g.id WHERE g.white=? OR g.black=?').all(account,account)
  const affected=new Set()
  for(const row of rows){const r=await allowed(row,row.white,now);if(!await callState(row,row.white,now,r)){affected.add(row.white);affected.add(row.black)}}
  return affected
 }
 async function sweep(now){
  await stmt('DELETE FROM chat_calls WHERE expires<=? OR game IN (SELECT id FROM play_games WHERE closed>0)').run(now)
  await stmt('DELETE FROM chat_call_requests WHERE stamp<=? OR game IN (SELECT id FROM play_games WHERE closed>0)').run(now-30000)
  await stmt('DELETE FROM chat_messages WHERE stamp<=? OR game IN (SELECT id FROM play_games WHERE closed>0)').run(now-TTL)
  await stmt('DELETE FROM chat_reports WHERE stamp<=?').run(now-30*TTL)
  await stmt('DELETE FROM chat_holds WHERE until<=?').run(now)
  await stmt('DELETE FROM chat_platform_holds WHERE until<=?').run(now)
 }
 return {view,execute,clear,rule,directRule,savePolicy,reports,moderate,sweep,allowed,revalidateCalls}
}
