import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import { store } from './store.mjs'
import { launch } from './server.mjs'
import { done, run, create, view } from '../lib/school.mjs'
import { initial, update, ratings, review } from '../lib/ratings.mjs'
import { library, tasks } from './tasks.mjs'
import { Chess } from '../lib/chess.mjs'
import {fixtureAccount} from './test-fixture.mjs'
async function setup(db, owner = 'owner', title = 'Okul', count = 4) {
  db ??= await store(':memory:')
  await fixtureAccount(db,owner,'staff',true)
  let s = await db.command(owner, { op: 'create', name: title, nick: 'Yönetim' })
  async function send(op, extra = {}, user = owner) {
    const data = await db.command(user, { op, school: s.id, rev: s.rev, ...extra })
    s = await db.command(owner, { op: 'read', school: s.id })
    return data
  }
  await send('group', { name: '2A' })
  await send('kid', { name: ['Ada', 'Bora', 'Cem', 'Ece'].slice(0, count).join('\n'), group: '2A' })
  async function attach(role,user,kid){
    await fixtureAccount(db,user,role==='Oyuncu'?'student':role==='Veli'?'parent':'staff')
    const code = (await send('invite', { role, kid })).invites[0].code
    const out = await send('join', { code, name: 'Kullanıcı' }, user)
    await assert.rejects(async () => await send('join', { code, name: 'Yeni' }, 'other'))
    return out
  }
  async function start(online = false) {
    const event = (
      await send('event', {
        name: 'Test',
        type: 'Lig',
        ids: s.kids.map((x) => x.id),
        online,
        minutes: 3,
        increment: 2,
      })
    ).events[0].id
    return (await send('start', { event })).events[0]
  }
  return {
    send,
    attach,
    start,
    db,
    get s() {
      return s
    },
  }
}
const meta = (e, i = 0) => ({
  event: e.id,
  round: e.rounds.length,
  index: i,
  previous: '',
  game: e.rounds.at(-1)[i].id,
})
test('Farklı masalar aynı sürümle güncellenebilir, eski ve kapanmış sonuçlar kilitli', async () => {
  const c = await setup(),
    e = await c.start(),
    rev = c.s.rev
  const result = async (i) => c.send('result', { ...meta(e, i), rev, result: '1-0' })
  await result(0)
  await result(1)
  await assert.rejects(async () => result(0))
  let next = (await c.send('start', { event: e.id })).events[0]
  await assert.rejects(async () => result(1))
  for (let i = 0; i < 2; i++) {
    await c.send('result', { ...meta(next, 0), result: '1-0' })
    await c.send('result', { ...meta(next, 1), result: '½' })
    if (!i) next = (await c.send('start', { event: e.id })).events[0]
  }
  assert.ok(done(c.s.events[0]))
  await assert.rejects(
    async () => c.send('result', { ...meta(next), previous: '1-0', result: '0-1' }),
    /kilitli/,
  )
  assert.equal(ratings(c.s.events)[0].games, 3)
})
test('Eski veli daveti engellenir; ödev, kişisel kayıt silme ve okul sınırları', async () => {
  let c = await setup(),
    kid = c.s.kids[0].id
  await c.attach('Oyuncu', 'a', kid)
  await assert.rejects(c.attach('Veli', 'parent', kid))
  await assert.rejects(async () => await c.send('read', {}, 'anon'))
  await assert.rejects(async () => await c.send('group', { name: 'test' }, 'parent'))
  let assignment = (await c.send('assign', { task: 'film-0', due: '2030-02-01' })).assignments[0].id
  await assert.rejects(async () => await c.send('answer', { assignment, moves: ['c4d6'] }, 'parent'))
  await c.send('answer', { assignment, moves: ['a1a2'] }, 'a')
  await c.send('answer', { assignment, moves: ['c4d6', 'd6b7'] }, 'a')
  let p = await c.send('read', {}, 'a')
  assert.equal(p.attempts[0].tries, 2)
  assert.ok(p.attempts[0].ok)
  assert.equal(p.assignments[0].ids.length, 1)
  assert.equal(p.audit.length, 0)
  assert.ok(!JSON.stringify(p).includes('Bora'))
  await c.send('erase', { kid })
  await assert.rejects(async () => await c.send('read', {}, 'parent'))
  assert.equal(c.s.attempts.length, 0)
})
test('Misafir takımın gerçek oyuncu adları aktarılmaz', async () => {
  const a = await setup(),
    b = await setup(a.db, 'b', 'Deniz')
  const event = (await a.send('event', { name: 'Kupa', type: 'Lig', ids: a.s.kids.map((k) => k.id) }))
    .events[0].id
  const code = (await a.send('pass', { event })).passes[0].code
  const ids = b.s.kids.map((k) => k.id)
  await b.send('team', { code, ids })
  await assert.rejects(async () => await b.send('team', { code, ids }))
  const e = (await a.send('read')).events[0]
  assert.equal(e.limit, 7)
  assert.equal(e.players.length, 8)
  assert.ok(!e.players.some((x) => ids.includes(x.id)))
})
test('Sunucuda süre dolması ve artış', async () => {
  const c = await setup(undefined, 'owner', 'Okul', 2)
  for (const k of c.s.kids) await c.attach('Oyuncu', k.id, k.id)
  const e = await c.start(true),
    g = e.rounds[0][0]
  const a = { op: 'move', school: c.s.id, ...meta(e), ply: 0, from: 'e2', to: 'e4' }
  await assert.rejects(async () => await c.db.command(g.b, a))
  const played = await c.db.command(g.a, a, g.since + 1000)
  assert.deepEqual(played.events[0].rounds[0][0].time, [181000, 180000])
  await assert.rejects(async () => await c.db.command(g.a, a))
  assert.equal((await c.db.tick(g.since + 181001)).length, 1)
  assert.equal((await c.send('read')).events[0].rounds[0][0].result, '1-0')
})
test('Glicko-2 referans dönemi ve zaman işareti', async () => {
  const r = update(
    { ...initial(), rd: 200 },
    [
      [1400, 30, 1],
      [1550, 100, 0],
      [1700, 300, 0],
    ].map(([rating, rd, s]) => [{ rating, rd, elo: rating }, s]),
  )
  assert.ok(Math.abs(r.rating - 1464.05) < 0.01 && Math.abs(r.rd - 151.52) < 0.01)
  assert.deepEqual(review({ a: 'A', b: 'B', result: '1-0', spent: Array(30).fill(2000) }), []) // Hamle dizisi yoksa güvenilir zaman göstergesi yok.
})
test('103 ders ve 6000 bulmaca yasal hamlelerden oluşur', async () => {
  assert.equal(tasks.size, 6103)
  for (const task of library) {
    const c = new Chess(task.fen === 'start' ? undefined : task.fen)
    for (let m of task.line) assert.equal(c.move(m).lan, m)
  }
})
test('HTTP kayıt, iki farklı hesapla WebSocket maçı, kopma, tekrar bağlanma ve çıkış', async (t) => {
  const { server, state, sockets } = await launch({authTest:true})
  await once(server, 'listening')
  t.after(() => {
    for (const ws of sockets.clients) ws.terminate()
    server.close()
  })
  const origin = 'http://127.0.0.1:' + server.address().port
  const accounts = []
  for (let handle of ['player1', 'player2']) {
    const password = crypto.randomUUID()
    const res = await fetch(origin + '/api/auth', {
      method: 'POST',
      headers: { origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ op: 'register', handle, password }),
    })
    assert.equal(res.status, 200)
    const cookie = res.headers.get('set-cookie').split(';')[0]
    const id = (await state.stmt('SELECT id FROM accounts WHERE handle=?').get(handle)).id
    accounts.push({ id, cookie, password, handle })
  }
  const c = await setup(state, 'owner', 'Okul', 2)
  for (const [i, x] of c.s.kids.entries()) {
    accounts[i].kid = x.id
    await c.attach('Oyuncu', accounts[i].id, x.id)
  }
  let e = await c.start(true),
    g = e.rounds[0][0]
  async function connect(acc) {
    const ws = new WebSocket(origin.replace('http', 'ws') + '/live?school=' + c.s.id, {
      headers: { cookie: acc.cookie, origin },
    })
    assert.equal(String((await once(ws, 'message'))[0]), 'refresh')
    return ws
  }
  for (let acc of accounts) acc.ws = await connect(acc)
  for (let [ply, m] of ['f2f3', 'e7e5', 'g2g4', 'd8h4'].entries()) {
    let acc = accounts.find((x) => x.kid === (ply % 2 ? g.b : g.a))
    if (ply === 2) {
      acc.ws.close()
      acc.ws = await connect(acc)
    }
    const message = new Promise((resolve, reject) => {
      function accept(buf) {
        const data = String(buf)
        if (data === 'refresh' || data.includes('patch')) return
        acc.ws.off('message', accept)
        if (data === 'ok') resolve()
        else reject(Error(data))
      }
      acc.ws.on('message', accept)
    })
    acc.ws.send(JSON.stringify({ op: 'move', ...meta(e), ply, from: m.slice(0, 2), to: m.slice(2) }))
    await message
  }
  assert.equal((await c.send('read')).events[0].rounds[0][0].result, '0-1')
  const { cookie, handle, password } = accounts[0]
  const auth = (op, o = origin) =>
    fetch(origin + '/api/auth', {
      method: 'POST',
      headers: { origin: o, cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ op, password, handle }),
    })
  assert.equal((await auth('logout', 'https://example.org')).status, 403)
  assert.equal((await auth('logout')).status, 200)
  assert.equal((await (await fetch(origin + '/api/session', { headers: { cookie } })).json()).logged, false)
  assert.equal((await auth('login')).status, 200)
})
test('Örnek finalin hamleleri ve analize uygun mat', async () => {
  const { demo } = await import('../lib/demo.mjs')
  const game = demo()
    .events.find((e) => e.type === 'Eleme')
    .rounds.at(-1)[0]
  const c = new Chess()
  for (const san of game.moves) c.move(san)
  assert.ok(c.isCheckmate())
})
test('Stockfish WASM motoru sunulan konuma yasal hamle üretiyor', { timeout: 18000 }, async (t) => {
  const { spawn } = await import('node:child_process')
  const proc = spawn(process.execPath, ['academy-v19/vendor/stockfish/stockfish-17.1-lite-single-03e3232.js'])
  t.after(() => proc.kill())
  const answer = await new Promise((resolve, reject) => {
    proc.on('error', reject)
    proc.on('exit', () => reject(Error('Motor yanıt vermedi.')))
    let output = ''
    proc.stdout.on('data', (b) => {
      output += String(b)
      const move = output.match(/bestmove ([a-h][1-8][a-h][1-8])/)
      if (move) resolve(move[1])
    })
    proc.stdin.write('uci\nisready\nposition startpos\ngo depth 8\n')
  })
  assert.equal(new Chess().move(answer).lan, answer)
})
test('Yönetici devri ve eski yöneticinin hesap silmesi', async () => {
  const c = await setup()
  await c.attach('Öğretmen', 'teacher')
  await assert.rejects(async () => await c.db.removeAccount('owner'))
  const member = c.s.members.find((x) => x.role === 'Öğretmen').id
  await c.send('transfer', { member })
  await assert.rejects(async () => await c.send('erase', { kid: c.s.kids[0].id }))
  await c.db.removeAccount('owner')
  await assert.rejects(async () => await c.send('read'))
  assert.equal((await c.db.command('teacher', { op: 'read', school: c.s.id })).me.role, 'Yönetici')
})
