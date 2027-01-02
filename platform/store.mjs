import { verify } from './license.mjs'
import { database } from './database.mjs'
import { randomUUID } from 'node:crypto'
import { create, run, view, done } from '../lib/school.mjs'
import { flag } from '../lib/clock.mjs'
import { tasks } from './tasks.mjs'
import {setupOperatorControls} from './operator-controls.mjs'
import {access,roleAllowed,setupAccess,migrateCommunities,isPlayerMode} from './access.mjs'
export function ensure(ok, message = 'Bu işlem için yetkiniz yok.') {
  if (!ok) throw new Error(message)
}
const types = [
  'members',
  'kids',
  'invites',
  'events',
  'games',
  'assignments',
  'attempts',
  'passes',
  'lessons',
  'reviews',
]
const keyOf = {
  members: 'uid',
  kids: 'id',
  invites: 'code',
  events: 'id',
  games: 'id',
  assignments: 'id',
  attempts: 'id',
  passes: 'code',
  lessons: 'id',
  reviews: 'id',
}
export async function store(file, pool) {
  const db = await database(file, pool),
    { postgres, stmt, tx } = db
  const lock = postgres ? ' FOR UPDATE' : ''
  if (!postgres)
    await db.exec(
      'PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000; PRAGMA secure_delete=ON;',
    )
  await db.exec(`CREATE TABLE IF NOT EXISTS recovery(account TEXT PRIMARY KEY,proof TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS licenses(school TEXT PRIMARY KEY,seats INTEGER NOT NULL,expires TEXT NOT NULL,plan TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS redeemed(serial TEXT PRIMARY KEY,school TEXT NOT NULL);

 CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY,handle TEXT UNIQUE,salt TEXT,digest TEXT);
 CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,account TEXT REFERENCES accounts ON DELETE CASCADE,until BIGINT);
 CREATE TABLE IF NOT EXISTS schools(id TEXT PRIMARY KEY,name TEXT,groups_json TEXT,rev INTEGER);
 CREATE TABLE IF NOT EXISTS audit(id ${postgres ? 'BIGSERIAL' : 'INTEGER'} PRIMARY KEY,school TEXT REFERENCES schools ON DELETE CASCADE,actor TEXT,op TEXT,stamp BIGINT,detail TEXT);
 CREATE INDEX IF NOT EXISTS log_school ON audit(school,id);
 CREATE TABLE IF NOT EXISTS deadlines(school TEXT,game TEXT,at BIGINT,PRIMARY KEY(school,game));
 CREATE INDEX IF NOT EXISTS timeout_at ON deadlines(at);
 CREATE TABLE IF NOT EXISTS guest_league(host TEXT REFERENCES schools(id) ON DELETE CASCADE,event TEXT NOT NULL,player TEXT NOT NULL,school TEXT REFERENCES schools(id) ON DELETE CASCADE,kid TEXT NOT NULL,account TEXT REFERENCES accounts(id) ON DELETE CASCADE,PRIMARY KEY(host,event,player),UNIQUE(host,event,account));
 CREATE INDEX IF NOT EXISTS guest_league_account ON guest_league(account);`)
  for (const type of types)
    await db.exec(
      `CREATE TABLE IF NOT EXISTS ${type}(${postgres ? 'rowid BIGSERIAL,' : ''}school TEXT REFERENCES schools ON DELETE CASCADE,k TEXT,data TEXT NOT NULL,PRIMARY KEY(school,k))`,
    )
  await db.exec('CREATE INDEX IF NOT EXISTS memberships ON members(k)')
  await setupAccess(db)
  await migrateCommunities(db)
  await setupOperatorControls(db)
  async function load(id) {
    const row = await stmt('SELECT * FROM schools WHERE id=?' + lock).get(id)
    ensure(row, 'Okul veya davet bulunamadı.')
    const s = { id, name: row.name, rev: row.rev, groups: JSON.parse(row.groups_json) }
    for (const type of types)
      s[type] = (await stmt('SELECT data FROM ' + type + ' WHERE school=? ORDER BY rowid').all(id)).map((x) =>
        JSON.parse(x.data),
      )
    s.events.reverse()
    s.invites.reverse()
    s.assignments.reverse()
    let map = new Map(s.games.map((g) => [g.id, g]))
    for (const e of s.events) e.rounds = e.rounds.map((r) => r.map((k) => map.get(k)))
    delete s.games
    return s
  }
  function rows(s) {
    const result = {}
    for (const type of types) {
      let list = type === 'games' ? s.events.flatMap((e) => e.rounds.flat()) : s[type] || []
      if (type === 'events')
        list = list.map((e) => ({ ...e, rounds: e.rounds.map((r) => r.map((g) => g.id)) }))
      result[type] = new Map(list.map((x) => [x[keyOf[type]], JSON.stringify(x)]))
    }
    return result
  }
  async function save(s, before, actor, op, detail = {}) {
    s.rev = (s.rev || 0) + 1
    await stmt(
      'INSERT INTO schools VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET rev=excluded.rev,groups_json=excluded.groups_json',
    ).run(s.id, s.name, JSON.stringify(s.groups), s.rev)
    const after = rows(s)
    for (const type of types) {
      const old = before?.[type] || new Map()
      for (let k of old.keys())
        if (!after[type].has(k)) await stmt('DELETE FROM ' + type + ' WHERE school=? AND k=?').run(s.id, k)
      for (let [k, data] of after[type])
        if (data !== old.get(k)) {
          await stmt(
            'INSERT INTO ' +
              type +
              ' (school,k,data) VALUES(?,?,?) ON CONFLICT(school,k) DO UPDATE SET data=excluded.data',
          ).run(s.id, k, data)
          if (type === 'games') {
            let g = JSON.parse(data)
            if (g.time && !g.result)
              await stmt(
                'INSERT INTO deadlines VALUES(?,?,?) ON CONFLICT(school,game) DO UPDATE SET at=excluded.at',
              ).run(s.id, k, g.since + g.time[g.moves.length % 2])
            else await stmt('DELETE FROM deadlines WHERE school=? AND game=?').run(s.id, k)
          }
        }
    }
    await stmt('INSERT INTO audit(school,actor,op,stamp,detail) VALUES(?,?,?,?,?)').run(
      s.id,
      actor,
      op,
      Date.now(),
      JSON.stringify(detail),
    )
  }
  async function present(s, uid) {
    const out = view(s, uid),
      admin = out.me.role === 'Yönetici',
      staff = admin || out.me.role === 'Öğretmen'
    out.assignments = (s.assignments || [])
      .filter((x) => staff || x.ids.includes(out.me.kid))
      .map((x) => (staff ? x : { ...x, ids: [out.me.kid] }))
    out.attempts = (s.attempts || []).filter((x) => staff || x.kid === out.me.kid)
    out.passes = admin ? (s.passes || []).filter((x) => x.until > Date.now()) : []
    out.audit = admin
      ? (
          await stmt('SELECT actor,op,stamp,detail FROM audit WHERE school=? ORDER BY id DESC LIMIT 120').all(
            s.id,
          )
        ).map((x) => ({ ...x, detail: JSON.parse(x.detail), stamp: Number(x.stamp) }))
      : []
    out.reviews = staff ? s.reviews || [] : []
    out.lessons = (s.lessons || [])
      .filter((x) => Date.now() - x.stamp < 7200000 && (staff || out.kids.some((k) => k.group === x.id)))
      .map((x) => (staff ? x : { id: x.id, task: x.task, step: x.step, stamp: x.stamp }))
    out.license = admin
      ? (await stmt('SELECT plan,expires,seats FROM licenses WHERE school=?').get(s.id)) || null
      : null
    out.now = Date.now()
    return out
  }
  async function authorized(uid, id) {
    const member=await stmt('SELECT data FROM members WHERE school=? AND k=?').get(id,uid)
    return !!member&&roleAllowed((await access(db,uid)).mode,JSON.parse(member.data).role)
  }
  async function guestValid(entry){
    if(!entry)return false
    const member=JSON.parse((await stmt('SELECT data FROM members WHERE school=? AND k=?').get(entry.school,entry.account))?.data||'null')
    return member?.role==='Oyuncu'&&member.kid===entry.kid&&isPlayerMode((await access(db,entry.account)).mode)&&!!(await stmt('SELECT k FROM kids WHERE school=? AND k=?').get(entry.school,entry.kid))
  }
  async function guestLeagues(uid){
    ensure(isPlayerMode((await access(db,uid)).mode))
    const rows=await stmt('SELECT * FROM guest_league WHERE account=?').all(uid),out=[]
    for(const entry of rows){
      if(!await guestValid(entry))continue
      const e=JSON.parse((await stmt('SELECT data FROM events WHERE school=? AND k=?').get(entry.host,entry.event))?.data||'null')
      if(!e?.online||!e.players.some(p=>p.id===entry.player))continue
      const root=await stmt('SELECT name FROM schools WHERE id=?').get(entry.host)
      const round=e.rounds.at(-1)||[];let game=null,index=-1
      for(let i=0;i<round.length;i++){
        const g=JSON.parse((await stmt('SELECT data FROM games WHERE school=? AND k=?').get(entry.host,round[i]))?.data||'null')
        if(g&&[g.a,g.b].includes(entry.player)){game=g;index=i;break}
      }
      out.push({school:entry.host,event:e.id,title:e.name,host:root?.name||'Okul',closed:!!e.closed,round:e.rounds.length,limit:e.limit,index,side:game?.a===entry.player?'w':'b',game:game?{id:game.id,moves:game.moves,time:game.time,since:game.since,result:game.result,replays:game.replays||0,reason:game.reason||'',bye:!game.b}:null,now:Date.now()})
    }
    return out
  }
  async function command(uid, a, now = Date.now()) {
    if (a.op === 'list'){
      const {mode,canCreate}=await access(db,uid)
      return {list:(await stmt('SELECT id,name,data FROM schools JOIN members ON id=school WHERE k=?').all(uid)).map(({id,name,data})=>({id,name,role:JSON.parse(data).role})).filter(x=>roleAllowed(mode,x.role)),mode,canCreate}
    }
    return tx(async () => {
      const account=await access(db,uid)
      ensure(isPlayerMode(account.mode),'Geçerli oyuncu hesabı gerekli.')
      if (a.op === 'create') {
        ensure(account.canCreate,'Bu hesap topluluk oluşturamaz.')
        const s = create(a.name, uid, a.nick)
        await save(s, null, s.members[0].id, 'create')
        return present(s, uid)
      }
      let id = a.op === 'join' ? String(a.code).split('.')[0] : a.school
      ensure(typeof id === 'string' && (a.op === 'join' || (await authorized(uid, id))))
      const s = await load(id),
        me = s.members.find((x) => x.uid === uid)
      if (a.op === 'read') return present(s, uid)
      const admin = me?.role === 'Yönetici',
        staff = admin || me?.role === 'Öğretmen'
      const e = s.events.find((x) => x.id === a.event),
        g = (a.op === 'review' ? e?.rounds[a.round - 1] : e?.rounds.at(-1))?.[a.index]
      if (!['move', 'resign', 'join', 'answer', 'practice', 'result'].includes(a.op))
        ensure(a.rev === s.rev, 'Okul bilgileri güncellendi. Yenileyip tekrar deneyin.')
      if (['move', 'resign', 'result'].includes(a.op))
        ensure(
          Number.isInteger(a.index) &&
            g &&
            g.id === a.game &&
            (a.replay || 0) === (g.replays || 0) &&
            g.result === a.previous,
          'Masa değişti. Yenileyin.',
        )
      const before = rows(s),
        detail = {}
      if (e) detail.event = e.id
      if (g && Number.isInteger(a.index)) {
        detail.table = a.index + 1
        detail.round = a.op === 'review' ? a.round : e.rounds.length
        detail.before = g.result
      }
      switch (a.op) {
        case 'enroll': {
          ensure(staff,'Öğrenci eklemek için öğretmen veya yönetici yetkisi gerekir.')
          const group=String(a.group||'').trim()
          if(a.newGroup===true||a.newGroup==='on')run(s,uid,{op:'group',name:group},now)
          const prior=new Set(s.kids.map(k=>k.id))
          run(s,uid,{op:'kid',group,name:a.name},now)
          const added=s.kids.filter(k=>!prior.has(k.id))
          ensure(added.length>0,'En az bir öğrenci ekleyin.')
          for(const k of added){
            run(s,uid,{op:'invite',role:'Oyuncu',kid:k.id},now)
          }
          detail.count=added.length
          detail.kids=added.map(k=>k.id)
          break
        }
        case 'license': {
          ensure(admin)
          const p = verify(a.code, id)
          ensure(p.seats >= s.kids.length, 'Kontenjan mevcut öğrencilerden az olamaz.')
          const used = await stmt('INSERT INTO redeemed VALUES(?,?) ON CONFLICT(serial) DO NOTHING').run(
            p.serial,
            id,
          )
          ensure(used.changes, 'Kod daha önce kullanıldı.')
          await stmt(
            'INSERT INTO licenses VALUES(?,?,?,?) ON CONFLICT(school) DO UPDATE SET seats=excluded.seats,expires=excluded.expires,plan=excluded.plan',
          ).run(id, p.seats, p.expires, p.plan)
          break
        }
        case 'classroom': {
          ensure(staff && s.groups.includes(a.group) && tasks.has(a.task))
          const task = tasks.get(a.task)
          ensure(task.steps && Number.isInteger(a.step) && a.step >= 0 && a.step <= task.line.length)
          const current = s.lessons.find((x) => x.id === a.group)
          ensure(
            !current ||
              now - current.stamp > 7200000 ||
              !s.members.some((m) => m.id === current.owner) ||
              current.owner === me.id ||
              admin,
            'Bu sınıfta başka bir öğretmen ders veriyor.',
          )
          s.lessons = s.lessons.filter((x) => x.id !== a.group)
          if (!a.end) s.lessons.push({ id: a.group, owner: me.id, task: a.task, step: a.step, stamp: now })
          break
        }
        case 'review': {
          ensure(staff && e && done(e) && g?.b && g.result && ['inceleniyor', 'kapatıldı'].includes(a.status))
          s.reviews = s.reviews.filter((x) => x.id !== g.id)
          s.reviews.push({ id: g.id, status: a.status, stamp: now })
          break
        }
        case 'practice': {
          const t = tasks.get(a.task)
          ensure(me?.role === 'Oyuncu' && t?.rating && Array.isArray(a.moves))
          const key = 'p.' + me.kid + '.' + t.id
          const old = s.attempts.find((x) => x.id === key)
          ensure(!old?.ok, 'Bu çalışma tamamlanmış.')
          const solution = t.line.filter((_, i) => i % 2 === 0)
          ensure(a.moves.length > 0 && a.moves.length <= solution.length)
          const ok = JSON.stringify(solution) === JSON.stringify(a.moves)
          ensure(ok || a.moves.some((x, i) => x !== solution[i]))
          s.attempts = s.attempts.filter((x) => x.id !== key)
          s.attempts.push({ id: key, task: t.id, tries: (old?.tries || 0) + 1, kid: me.kid, stamp: now, ok })
          break
        }
        case 'transfer': {
          const target = s.members.find((x) => x.id === a.member && x.role === 'Öğretmen')
          ensure(admin && target && roleAllowed((await access(db,target.uid)).mode,'Yönetici'),'Yönetim yalnız yetkili topluluk yöneticisine devredilebilir.')
          me.role = 'Öğretmen'
          target.role = 'Yönetici'
          s.invites = []
          s.passes = []
          break
        }
        case 'assign': {
          const selected=a.taskIds===undefined?[a.task]:a.taskIds
          ensure(staff && Array.isArray(selected) && selected.length>=1 && selected.length<=20 && new Set(selected).size===selected.length && selected.every(t=>tasks.has(t)), '1–20 farklı çalışma seçin.')
          ensure(a.group===undefined||typeof a.group==='string' && (!a.group||s.groups.includes(a.group)), 'Geçerli sınıf seçin.')
          const ids = s.kids.filter((x) => !a.group || x.group === a.group).map((x) => x.id)
          ensure(ids.length, 'Sınıfta öğrenci yok.')
          ensure(
            /^\d{4}-\d{2}-\d{2}$/.test(a.due) && Number.isFinite(Date.parse(a.due)),
            'Teslim tarihi seçin.',
          )
          for(const task of selected)s.assignments.unshift({ id: randomUUID(), ids, task, due: a.due })
          break
        }
        case 'answer': {
          const assignment = s.assignments.find((x) => x.id === a.assignment)
          ensure(me?.role === 'Oyuncu' && assignment?.ids.includes(me.kid))
          const key = assignment.id + '.' + me.kid
          const old = s.attempts.find((x) => x.id === key)
          ensure(!old?.ok, 'Bu çalışmayı tamamladın.')
          const solution = tasks.get(assignment.task).line.filter((_, i) => i % 2 === 0)
          ensure(Array.isArray(a.moves) && a.moves.length > 0 && a.moves.length <= solution.length)
          const ok = JSON.stringify(a.moves) === JSON.stringify(solution)
          if (!ok)
            ensure(
              a.moves.some((x, i) => x !== solution[i]),
              'Çalışma henüz bitmedi.',
            )
          s.attempts = s.attempts.filter((x) => x.id !== key)
          s.attempts.push({
            id: key,
            kid: me.kid,
            task: assignment.task,
            assignment: assignment.id,
            tries: (old?.tries || 0) + 1,
            ok,
            stamp: now,
          })
          break
        }
        case 'erase':
          ensure(admin)
          s.attempts = s.attempts.filter((x) => x.kid !== a.kid)
          s.assignments = s.assignments
            .map((x) => ({ ...x, ids: x.ids.filter((k) => k !== a.kid) }))
            .filter((x) => x.ids.length)
          run(s, uid, a, now)
          break
        case 'pass':
          ensure(admin && e && (!e.online||e.type==='Lig') && !e.rounds.length)
          s.passes = s.passes.filter((x) => x.until > now && x.event !== e.id)
          s.passes.push({ event: e.id, code: s.id + '.' + randomUUID(), until: now + 604800000 })
          break
        case 'team': {
          ensure(admin && Array.isArray(a.ids) && typeof a.code === 'string')
          const other = await load(a.code.split('.')[0]),
            prior = rows(other)
          const pass = other.passes.find((x) => x.code === a.code && x.until > now)
          const cup = other.events.find((x) => x.id === pass?.event)
          ensure(
            other.id !== s.id && cup && (!cup.online||cup.type==='Lig') && !cup.rounds.length,
            'Davet geçersiz veya turnuva başlamış.',
          )
          const team = s.kids.filter((x) => a.ids.includes(x.id))
          ensure(team.length && team.length + cup.players.length <= 100, 'Takım büyüklüğünü kontrol edin.')
          ensure(other.name !== s.name, 'Okulların adları farklı olmalı.')
          if (cup.type === 'Lig')
            ensure(
              team.length === cup.players.filter((x) => !x.team).length,
              'Lige ' + cup.players.filter((x) => !x.team).length + ' oyuncuyla katılın.',
            )
          ensure(!cup.players.some((x) => x.team === s.name), 'Bu okul adına zaten kayıt var.')
          for(const [i,x] of team.entries()){
            const player=randomUUID()
            if(cup.online){
              const member=s.members.find(m=>m.role==='Oyuncu'&&m.kid===x.id)
              ensure(member&&isPlayerMode((await access(db,member.uid)).mode),'Misafir oyuncuların bağlı öğrenci hesabı olmalıdır.')
              ensure(!other.members.some(m=>m.role==='Oyuncu'&&m.uid===member.uid&&cup.players.some(p=>p.id===m.kid)),'Aynı hesap iki takımda oynayamaz.')
              await stmt('INSERT INTO guest_league(host,event,player,school,kid,account) VALUES(?,?,?,?,?,?)').run(other.id,cup.id,player,s.id,x.id,member.uid)
            }
            cup.players.push({id:player,name:s.name+' · '+(i+1),team:s.name})
          }
          if (cup.type === 'Lig') cup.limit = cup.players.length - 1 + (cup.players.length % 2)
          if (cup.type === 'Eleme') cup.limit = Math.ceil(Math.log2(cup.players.length))
          other.passes = other.passes.filter((x) => x !== pass)
          await save(other, prior, 'Misafir okul', 'team', { event: cup.id, count: team.length })
          detail.count = team.length
          break
        }
        default:
          if (a.op === 'join') {
            const v = s.invites.find((x) => x.code === a.code)
            ensure(
              account.accountType==='player' && v && roleAllowed(account.mode,v.role) && (v.role !== 'Oyuncu' || !s.members.some((x) => x.role === 'Oyuncu' && x.kid === v.kid)),
              'Bu davet hesap türünüze ait değil, geçersiz veya oyuncu zaten bağlı.',
            )
          }
          if (a.op === 'result' && e?.online) ensure(admin, 'Çevrimiçi hakem kararı yöneticiye aittir.')
          if (a.op === 'start' && e?.type === 'Lig' && e.players.some((x) => x.team)) {
            const home = e.players.filter((p) => !p.team).length
            const teams = new Set(e.players.map((p) => p.team).filter(Boolean))
            ensure(
              [...teams].every((t) => e.players.filter((p) => p.team === t).length === home),
              'Takım liginde her okul aynı sayıda oyuncu ile katılmalı.',
            )
          }
          if(a.op==='start'&&e?.online){
            for(const p of e.players){
              const local=s.members.find(m=>m.role==='Oyuncu'&&m.kid===p.id)
              const remote=await stmt('SELECT * FROM guest_league WHERE host=? AND event=? AND player=?').get(s.id,e.id,p.id)
              ensure(local&&isPlayerMode((await access(db,local.uid)).mode)||await guestValid(remote),'Her oyuncuyu ayrı ve geçerli bir öğrenci hesabına bağlayın.')
            }
          }
          run(s, uid, a, now)
      }
      if (['result', 'start', 'finish', 'move', 'resign'].includes(a.op) && e && done(e)) e.closed = now
      if (['kid', 'event','enroll'].includes(a.op)||(a.op==='join'&&s.kids.length>before.kids.size)) {
        const license = await stmt('SELECT * FROM licenses WHERE school=?').get(id)
        if (license) {
          ensure(
            Date.parse(license.expires + 'T23:59:59+03:00') > now,
            'Lisans süresi doldu. Yönetici yenileme kodu girebilir.',
          )
          ensure(s.kids.length <= license.seats, 'Lisans kontenjanı doldu.')
        } else if (process.env.REQUIRE_LICENSE === '1') ensure(false, 'Lisans etkinleştirilmelidir.')
      }
      if (['revoke', 'transfer'].includes(a.op))
        s.lessons = s.lessons.filter((x) => s.members.some((m) => m.id === x.owner))
      if (g && Number.isInteger(a.index)) detail.after = g.result
      await save(s, before, me?.id || s.members.at(-1).id, a.op, detail)
      const out=await present(s,uid)
      if(a.op==='enroll')out.enrollment={kids:out.kids.filter(k=>detail.kids.includes(k.id)),invites:out.invites.filter(i=>detail.kids.includes(i.kid))}
      return out
    })
  }
  // WebSocket moves lock only the school sequence and consult one event and game.
  async function liveMove(uid, a) {
    return tx(async () => {
      const id = a.school
      ensure(['move', 'resign'].includes(a.op) && Number.isInteger(a.index) && a.index >= 0)
      const root = await stmt('SELECT rev FROM schools WHERE id=?' + lock).get(id)
      const read = async (table, k) =>
        JSON.parse(
          (await stmt('SELECT data FROM ' + table + ' WHERE school=? AND k=?').get(id, k))?.data || 'null',
        )
      let me = await read('members', uid)
      ensure(root&&isPlayerMode((await access(db,uid)).mode))
      const e = await read('events', a.event)
      if(!me||me.role!=='Oyuncu'||!e?.players.some(p=>p.id===me.kid)){
        const entry=await stmt('SELECT * FROM guest_league WHERE host=? AND event=? AND account=?').get(id,a.event,uid)
        ensure(await guestValid(entry),'Bu turnuvada oyuncu değilsiniz.')
        me={uid,role:'Oyuncu',kid:entry.player,id:entry.player}
      }
      const last = e?.rounds.at(-1)
      ensure(e?.online && !e.closed && last && e.rounds.length === a.round && last[a.index] === a.game)
      const g = await read('games', a.game)
      ensure(g && !g.result && (g.replays || 0) === (a.replay || 0) && a.previous === '', 'Masa değişti.')
      const now = Date.now()
      const round = last.map((k) => (k === g.id ? g : { result: '' }))
      const current = { ...e, rounds: [...e.rounds.slice(0, -1), round] }
      run({ members: [me], events: [current] }, uid, a, now)
      await stmt('UPDATE games SET data=? WHERE school=? AND k=?').run(JSON.stringify(g), id, g.id)
      if (g.result) {
        await stmt('DELETE FROM deadlines WHERE school=? AND game=?').run(id, g.id)
        if (e.rounds.length === e.limit) {
          const rows = await stmt(
            'SELECT data FROM games WHERE school=? AND k IN (' + last.map(() => '?').join(',') + ')',
          ).all(id, ...last)
          if (rows.length === last.length && rows.every((x) => JSON.parse(x.data).result)) {
            e.closed = now
            await stmt('UPDATE events SET data=? WHERE school=? AND k=?').run(JSON.stringify(e), id, e.id)
          }
        }
      } else if (g.time)
        await stmt('UPDATE deadlines SET at=? WHERE school=? AND game=?').run(
          g.since + g.time[g.moves.length % 2],
          id,
          g.id,
        )
      await stmt('UPDATE schools SET rev=rev+1 WHERE id=?').run(id)
      await stmt('INSERT INTO audit(school,actor,op,stamp,detail) VALUES(?,?,?,?,?)').run(
        id,
        me.id,
        a.op,
        now,
        JSON.stringify({ event: e.id, table: a.index + 1, round: a.round, after: g.result }),
      )
      return g.result ? null : { event: e.id, game: g, rev: root.rev + 1, now }
    })
  }
  async function tick(now = Date.now()) {
    return tx(async () => {
      const changed = []
      for (const { school } of await stmt('SELECT DISTINCT school FROM deadlines WHERE at<=?').all(now)) {
        const s = await load(school),
          before = rows(s)
        for (const e of s.events.filter((e) => e.online && !done(e))) {
          for (const g of e.rounds.at(-1) || []) flag(e, g, now)
          if (done(e)) e.closed = now
        }
        await save(s, before, 'Saat', 'timeout')
        changed.push(school)
      }
      return changed
    })
  }
  async function removeAccount(uid) {
    return tx(async () => {
      const linked = await stmt('SELECT school,data FROM members WHERE k=?').all(uid)
      ensure(
        !linked.some((x) => JSON.parse(x.data).role === 'Yönetici'),
        'Yönetici hesabı için önce okul sorumluluğunu devredin.',
      )
      for (const { school, data } of linked) {
        const s = await load(school),
          before = rows(s),
          member = JSON.parse(data)
        s.members = s.members.filter((m) => m.uid !== uid)
        s.lessons = s.lessons.filter((x) => x.owner !== member.id)
        await save(s, before, member.id, 'revoke')
      }
      await stmt('DELETE FROM recovery WHERE account=?').run(uid)
      await stmt('DELETE FROM community_membership_archive WHERE account=?').run(uid)
      await stmt('DELETE FROM accounts WHERE id=?').run(uid)
    })
  }
  return { db, stmt, liveMove, command, guestLeagues, tick, authorized, removeAccount, tx }
}
