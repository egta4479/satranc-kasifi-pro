// Unified, account-scoped V19 study records. School assignments remain server-verified.
import { sanitizeV6 } from '../academy-v19/coach6-store.mjs'
import { createHash } from 'node:crypto'
import {access,roleAllowed,isPlayerMode} from './access.mjs'
export const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
export const MAX_STATE = 5 * 1024 * 1024
const allow = /^(sk-[a-z0-9-]+|satranc-kasifi[-a-z0-9]+|pace14|goal16|home14|errors15|guess15|transfer15|depth18|tale18|coach18)$/i
const excluded = new Set(['sk-family14', 'sk-sync7', 'sk-last7'])
export const allowedKey = k => typeof k === 'string' && k.length <= 80 && allow.test(k) && !excluded.has(k)
export class ProError extends Error {
  constructor(message, status = 400) { super(message); this.status = status }
}
export function validateData(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new ProError('Geçersiz çalışma kaydı.')
  const entries = Object.entries(input)
  if (entries.length > 1000 || entries.some(([k,v]) => !allowedKey(k) || typeof v !== 'string' || Buffer.byteLength(v) > 3 * 1024 * 1024))
    throw new ProError('Kayıt alanları geçersiz veya çok büyük.')
  const text = JSON.stringify(Object.fromEntries(entries))
  if (Buffer.byteLength(text) > MAX_STATE) throw new ProError('Çalışma kaydı 5 MB sınırını aştı.', 413)
  return text
}
export function summarize(data, stamp = 0, detailed = false) {
  let s
  try { s = sanitizeV6(JSON.parse(data['sk-coach6-v1'] || 'null')) } catch {}
  let basic=[]
  try { const raw=JSON.parse(data['sk-events-v4']||'[]');if(Array.isArray(raw))basic=raw.slice(-5000).filter(x=>x&&typeof x.id==='string'&&Number.isFinite(x.ts)&&typeof x.clean==='boolean').map(x=>({id:x.id,kind:'basic',ts:x.ts,ok:x.clean,group:'basic'})) } catch {}
  const a = [...(s?.attempts || []),...basic].filter(x => !x.exam && !['strategy','archive8','predict15'].includes(x.kind) && x.ts <= Date.now()+60000)
  const recent = a.filter(x => x.ts >= Date.now()-7*86400000)
  const by = new Map()
  for (const x of a) {
    if (!x.group || !/^[a-zA-Z0-9_-]{1,50}$/.test(x.group)) continue
    const g = by.get(x.group) || { topic: x.group, attempts: 0, correct: 0 }
    g.attempts++; if (x.ok) g.correct++
    by.set(x.group,g)
  }
  const summary = { attempts:a.length, correct:a.filter(x=>x.ok).length, accuracy:a.length?Math.round(a.filter(x=>x.ok).length/a.length*100):null,
    weekly:recent.length, levels:new Set((s?.exams || []).filter(x=>x.passed).map(x=>x.band)).size,
    games:s?.matches.length || 0, updated:Number(stamp)||0, topics:[...by.values()].sort((a,b)=>b.attempts-a.attempts).slice(0,16) }
  if (detailed) {
    summary.periods=[7,30,90].map(days=>{
      const rows=a.filter(x=>x.ts>=Date.now()-days*86400000)
      const correct=rows.filter(x=>x.ok).length
      return {days,attempts:rows.length,correct,accuracy:rows.length?Math.round(100*correct/rows.length):null,
        activeDays:new Set(rows.map(x=>new Date(x.ts).toISOString().slice(0,10))).size}
    })
  }
  return summary
}
export async function createProgress(db) {
  const { stmt, tx } = db
  await db.exec(`CREATE TABLE IF NOT EXISTS pro_learning (
    account TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    scope TEXT NOT NULL,
    school TEXT REFERENCES schools(id) ON DELETE CASCADE,
    kid TEXT,
    revision INTEGER NOT NULL,
    data TEXT NOT NULL,
    summary TEXT NOT NULL,
    stamp BIGINT NOT NULL,
    PRIMARY KEY(account,scope),
    FOREIGN KEY(school,kid) REFERENCES kids(school,k) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS pro_learning_school ON pro_learning(school,kid);`)
  async function context(uid, requested) {
    if (requested === 'guest') return { guest:true, scope:'guest', key:'guest', name:'Misafir' }
    if (!uid) throw new ProError('Önce hesabınıza giriş yapın.',401)
    if (requested === 'personal') {
      const row = await stmt('SELECT handle FROM accounts WHERE id=?').get(uid)
      if (!row) throw new ProError('Oturum sona erdi.',401)
      return { scope:'personal', key:uid+':personal', name:row.handle, account:uid, school:null,kid:null }
    }
    if (typeof requested !== 'string' || !uuid.test(requested)) throw new ProError('Geçersiz eğitim alanı.')
    const member = await stmt('SELECT data FROM members WHERE school=? AND k=?').get(requested,uid)
    const m = member && JSON.parse(member.data)
    if (m?.role !== 'Oyuncu' || !m.kid || !isPlayerMode((await access(db,uid)).mode)) throw new ProError('Bu öğrenci alanında çalışma yetkiniz yok.',403)
    const row = await stmt('SELECT data FROM kids WHERE school=? AND k=?').get(requested,m.kid)
    if (!row) throw new ProError('Öğrenci kaydı bulunamadı.',403)
    return { scope:requested+':'+m.kid, key:uid+':'+requested+':'+m.kid, name:JSON.parse(row.data).name, account:uid, school:requested,kid:m.kid }
  }
  function parse(row) { return row ? { revision:Number(row.revision), data:JSON.parse(row.data), stamp:Number(row.stamp) } : {revision:0,data:{},stamp:0} }
  async function read(uid, requested) {
    const c = await context(uid,requested)
    if(c.guest) return {...c,revision:0,data:{},stamp:0}
    const row=await stmt('SELECT revision,data,stamp FROM pro_learning WHERE account=? AND scope=?').get(uid,c.scope)
    // Client receives only account-scope identifier and visible display name, no credentials.
    return { scope:requested,key:createHash('sha256').update(c.key).digest('hex').slice(0,32),name:c.name,...parse(row) }
  }
  async function write(uid, requested, revision, data) {
    if (!Number.isSafeInteger(revision) || revision < 0) throw new ProError('Geçersiz kayıt sürümü.')
    const encoded=validateData(data)
    return tx(async()=>{
      const c=await context(uid,requested)
      if(c.guest) throw new ProError('Misafir çalışmaları sunucuya kaydedilmez.',403)
      const stamp=Date.now()
      await stmt('INSERT INTO pro_learning(account,scope,school,kid,revision,data,summary,stamp) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(account,scope) DO NOTHING').run(uid,c.scope,c.school,c.kid,0,'{}',JSON.stringify(summarize({})),0)
      const result=await stmt('UPDATE pro_learning SET revision=revision+1,data=?,summary=?,stamp=? WHERE account=? AND scope=? AND revision=?').run(encoded,JSON.stringify(summarize(data,stamp)),stamp,uid,c.scope,revision)
      if (!result.changes) {
        const current=parse(await stmt('SELECT revision,data,stamp FROM pro_learning WHERE account=? AND scope=?').get(uid,c.scope))
        // An acknowledgement can be lost while navigating. Idempotently acknowledge the same state.
        if (JSON.stringify(current.data)===encoded) return { revision:current.revision,stamp:current.stamp }
        throw new ProError('Başka bir cihaz daha yeni kayıt oluşturdu. Çalışmalarınızı yedekleyip güncel kaydı açın.',409)
      }
      return {revision:revision+1,stamp}
    })
  }
  async function report(uid, requested) {
    if (requested === 'personal') {
      const row=await read(uid,requested)
      return {summary:summarize(row.data,row.stamp)}
    }
    if (!uid || typeof requested !== 'string' || !uuid.test(requested)) throw new ProError('Yetki gerekli.',403)
    const r=await stmt('SELECT data FROM members WHERE school=? AND k=?').get(requested,uid)
    if(!r) throw new ProError('Bu okula erişemezsiniz.',403)
    const m=JSON.parse(r.data),staff=['Yönetici','Öğretmen'].includes(m.role)
    if(!roleAllowed((await access(db,uid)).mode,m.role))throw new ProError('Bu hesap türü bu rapora erişemez.',403)
    if(!staff&&!['Oyuncu','Veli'].includes(m.role)) throw new ProError('Rapor erişimi yok.',403)
    const roster=(await stmt('SELECT k,data FROM kids WHERE school=?').all(requested)).filter(x=>staff||x.k===m.kid)
    // Only currently linked players are included, not personal-account study.
    const rows=await stmt('SELECT p.kid,p.data,p.stamp,m.data AS member_data FROM pro_learning p JOIN members m ON m.school=p.school AND m.k=p.account WHERE p.school=?'+(staff?'':' AND p.kid=?')).all(...(staff?[requested]:[requested,m.kid]))
    const byKid = new Map()
    for(const row of rows) {
      const member=JSON.parse(row.member_data)
      if(member.role!=='Oyuncu'||member.kid!==row.kid) continue
      if(!staff&&row.kid!==m.kid) continue
      if(!byKid.has(row.kid)||Number(row.stamp)>Number(byKid.get(row.kid).stamp)) byKid.set(row.kid,row)
    }
    return {students:roster.map(x=>{
      const info=JSON.parse(x.data), row=byKid.get(x.k)
      const detailed=staff||m.role==='Veli'
      const summary=summarize(row?JSON.parse(row.data):{},row?.stamp,detailed)
      if(!detailed)delete summary.topics
      return {id:x.k,name:info.name,group:info.group,summary}
    })}
  }
  return {read,write,report}
}
