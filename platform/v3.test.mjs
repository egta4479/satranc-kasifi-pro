import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { next, done } from '../lib/school.mjs'
import { store } from './store.mjs'
import {fixtureAccount} from './test-fixture.mjs'
import { launch } from './server.mjs'
import { issue } from './license.mjs'
import { library, tasks } from './tasks.mjs'
import { recommend, weekly, teamScores } from '../lib/progress.mjs'
test('2–100 kişilik liglerde tek eşleşme, renk farkı en çok bir ve seri en çok iki', () => {
  for (let n = 2; n <= 100; n++) {
    const e = {
      type: 'Lig',
      limit: n - 1 + (n % 2),
      players: Array.from({ length: n }, (_, i) => ({ id: 'p' + i })),
      rounds: [],
    }
    const seen = new Set(),
      colors = new Map(e.players.map((x) => [x.id, '']))
    while (!done(e)) {
      next(e)
      for (const g of e.rounds.at(-1))
        if (g.b) {
          const key = [g.a, g.b].sort().join()
          assert.ok(!seen.has(key))
          seen.add(key)
          colors.set(g.a, colors.get(g.a) + 'B')
          colors.set(g.b, colors.get(g.b) + 'S')
          g.result = '½'
        }
    }
    assert.equal(seen.size, (n * (n - 1)) / 2)
    for (const s of colors.values()) {
      assert.equal(s.length, n - 1)
      assert.doesNotMatch(s, /BBB|SSS/)
      assert.ok(Math.abs(s.length - 2 * (s.split('B').length - 1)) <= 1)
    }
  }
})
test('Kurtarma kodu tek kullanımlıktır ve eski oturumları sonlandırır', async (t) => {
  const { server } = await launch({authTest:true})
  await once(server, 'listening')
  t.after(() => server.close())
  const origin = 'http://127.0.0.1:' + server.address().port
  const handle = 'deneme',
    first = crypto.randomUUID(),
    second = crypto.randomUUID()
  const request = (op, password, code, cookie = '') =>
    fetch(origin + '/api/auth', {
      method: 'POST',
      headers: { origin, cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ op, handle, password, code }),
    })
  const created = await request('register', first),
    cookie = created.headers.get('set-cookie').split(';')[0]
  const old = (await created.json()).recovery
  const renewed = await request('rotate', first, null, cookie)
  const { recovery } = await renewed.json()
  assert.notEqual(recovery, old)
  const active = renewed.headers.get('set-cookie').split(';')[0]
  assert.equal((await request('reset', second, old)).status, 400)
  assert.equal((await request('reset', second, recovery)).status, 200)
  assert.equal((await request('reset', first, recovery)).status, 400)
  assert.equal((await request('login', first)).status, 400)
  assert.equal((await request('login', second)).status, 200)
  assert.equal(
    (await (await fetch(origin + '/api/session', { headers: { cookie: active } })).json()).logged,
    false,
  )
})
test('Lisans kontenjanı, ikinci kullanım ve yanlış okul', async (t) => {
  const db = await store(':memory:'),
    prior = process.env.LICENSE_KEY
  process.env.LICENSE_KEY = crypto.randomUUID()
  t.after(() => {
    if (prior) process.env.LICENSE_KEY = prior
    else delete process.env.LICENSE_KEY
    db.db.close()
  })
  await fixtureAccount(db,'u','staff',true)
  let s = await db.command('u', { op: 'create', name: 'Deneme', nick: 'Yetkili' })
  const send = async (a) => (s = await db.command('u', { school: s.id, rev: s.rev, ...a }))
  const code = issue(s.id, 2, '2099-12-31')
  await assert.rejects(send({ op: 'license', code: issue('farkli', 20, '2099-12-31') }))
  await send({ op: 'license', code })
  await assert.rejects(send({ op: 'license', code }))
  await send({ op: 'group', name: '2A' })
  await assert.rejects(send({ op: 'kid', name: 'Ada\nBora\nCem', group: '2A' }))
  await send({ op: 'kid', name: 'Ada\nBora', group: '2A' })
  assert.equal(s.kids.length, 2)
})
test('Sınıf yayını yalnızca ilgili sınıfta görünür ve öğrenci dersi değiştiremez', async (t) => {
  const db = await store(':memory:')
  t.after(() => db.db.close())
  await fixtureAccount(db,'u','staff',true)
  let s = await db.command('u', { op: 'create', name: 'Okul', nick: 'Öğretmen' })
  async function send(user, a) {
    const data = await db.command(user, { school: s.id, rev: s.rev, ...a })
    s = await db.command('u', { op: 'read', school: s.id })
    return data
  }
  for (const group of ['2A', '2B']) {
    await send('u', { op: 'group', name: group })
    await send('u', { op: 'kid', name: 'Sporcu ' + group, group })
    await send('u', { op: 'invite', kid: s.kids.at(-1).id, role: 'Oyuncu' })
    await fixtureAccount(db,group,'student')
    await send(group, { op: 'join', name: 'Oyuncu', code: s.invites[0].code })
  }
  const lesson = { op: 'classroom', task: 'film-0', step: 1, group: '2A' }
  await send('u', lesson)
  await assert.rejects(send('2A', lesson))
  assert.equal((await send('2A', { op: 'read' })).lessons[0].step, 1)
  assert.equal((await send('2B', { op: 'read' })).lessons.length, 0)
  const kid = s.kids[0].id,
    task = recommend(s, kid, library).task
  await send('2A', { op: 'practice', task, moves: tasks.get(task).line.filter((_, i) => i % 2 === 0) })
  assert.equal(weekly(s, kid).first, 1)
  assert.notEqual(recommend(s, kid, library).task, task)
  await send('u', { ...lesson, end: true })
  assert.equal(s.lessons.length, 0)
})
test('Aynı okulun oyuncuları takım puanı üretmez', () => {
  const e = {
    players: [{ id: 'a' }, { id: 'b' }, { id: 'c', team: 'Konuk' }],
    rounds: [
      [
        { a: 'a', b: 'b', result: '1-0' },
        { a: 'a', b: 'c', result: '½' },
      ],
    ],
  }
  assert.deepEqual(
    teamScores(e, 'Ev').map((x) => x.pts),
    [0.5, 0.5],
  )
})
test('Hakem göstergesi açılışı ve az seçenekli konumları dışarıda tutar', async () => {
  const { evidence } = await import('../lib/progress.mjs')
  const rows = Array.from({ length: 40 }, (_, i) => ({
    i,
    legal: 5,
    m: 'e2e4',
    best: 'e2e4',
    loss: 0,
    ms: 2050,
  }))
  assert.equal(evidence(rows, 0).inspect, true)
  rows[12].legal = 1
  assert.equal(evidence(rows, 0).enough, false)
  assert.equal(
    evidence(
      rows.map((x) => ({ ...x, ms: null })),
      1,
    ).inspect,
    false,
  )
})
