// Run only against a disposable test database. Uses synthetic, expiring sessions.
import { launch } from './server.mjs'
import {fixtureAccount} from './test-fixture.mjs'
import { once } from 'node:events'
import { randomUUID, randomBytes, createHash } from 'node:crypto'
import { WebSocket } from 'ws'
import assert from 'node:assert/strict'
const file = process.env.TEST_DB,
  redisUrl = process.env.TEST_REDIS
if (!file || !redisUrl) throw Error('TEST_DB ve TEST_REDIS gerekli. Ayrı bir test ortamı kullanın.')
const servers = [],
  clients = new Map()
try {
  for (let i = 0; i < 2; i++) {
    let app = await launch({ file, redisUrl,authTest:true })
    servers.push(app)
    await once(app.server, 'listening')
  }
  const { command, stmt } = servers[0].state,
    owner = randomUUID()
  await fixtureAccount(servers[0].state,owner,'staff',true)
  let s = await command(owner, { op: 'create', name: 'Yük testi', nick: 'Deneme' })
  async function send(a) {
    s = await command(owner, { school: s.id, rev: s.rev, ...a })
  }
  await send({ op: 'group', name: 'Takım' })
  await send({
    op: 'kid',
    group: 'Takım',
    name: Array.from({ length: 100 }, (_, i) => 'Test ' + i).join('\n'),
  })
  const sessions = new Map()
  for (const k of s.kids) {
    const uid = randomUUID(),
      key = randomBytes(32).toString('hex')
    await stmt('INSERT INTO accounts VALUES(?,?,?,?)').run(
      uid,
      uid,
      randomUUID(),
      randomBytes(64).toString('hex'),
    )
    await stmt('INSERT INTO sessions VALUES(?,?,?)').run(
      createHash('sha256').update(key).digest('hex'),
      uid,
      Date.now() + 180000,
    )
    await stmt('INSERT INTO members(school,k,data) VALUES(?,?,?)').run(
      s.id,
      uid,
      JSON.stringify({ uid, id: randomUUID(), role: 'Oyuncu', kid: k.id, name: k.name }),
    )
    sessions.set(k.id, key)
  }
  await send({
    op: 'event',
    name: 'Lig testi',
    type: 'Lig',
    ids: s.kids.map((k) => k.id),
    online: true,
    minutes: 5,
    increment: 3,
  })
  await send({ op: 'start', event: s.events[0].id })
  const event = s.events[0],
    games = event.rounds[0],
    origin = (i) => 'http://127.0.0.1:' + servers[i].server.address().port
  await Promise.all(
    games.flatMap((g) =>
      [g.a, g.b].map(async (id, i) => {
        const ws = new WebSocket(origin(i).replace('http', 'ws') + '/live?school=' + s.id, {
          headers: { origin: origin(i), cookie: 'okul=' + sessions.get(id) },
        })
        clients.set(id, ws)
        assert.equal(String((await once(ws, 'message'))[0]), 'refresh')
      }),
    ),
  )
  const times = [],
    start = performance.now()
  const timeout = AbortSignal.timeout(30000)
  for (let [ply, m] of ['e2e4', 'e7e5', 'g1f3', 'b8c6'].entries()) {
    await Promise.all(
      games.map(
        (g, index) =>
          new Promise((ok, bad) => {
            const [sender, receiver] = ply % 2 ? [g.b, g.a] : [g.a, g.b],
              before = performance.now()
            const fail = () => bad(Error('Bekleme süresi doldu.'))
            timeout.addEventListener('abort', fail, { once: true })
            function recv(buf) {
              if (String(buf) === 'refresh' || String(buf) === 'ok') return
              let data = JSON.parse(String(buf))
              if (data.error) return bad(Error(data.error))
              if (data.patch?.game?.id === g.id && data.patch.game.moves.length === ply + 1) {
                times.push(performance.now() - before)
                clients.get(receiver).off('message', recv)
                timeout.removeEventListener('abort', fail)
                ok()
              }
            }
            clients.get(receiver).on('message', recv)
            clients
              .get(sender)
              .send(
                JSON.stringify({
                  op: 'move',
                  event: event.id,
                  round: 1,
                  index,
                  game: g.id,
                  previous: '',
                  ply,
                  from: m.slice(0, 2),
                  to: m.slice(2),
                }),
              )
          }),
      ),
    )
  }
  const duration = performance.now() - start
  const snapshot = await command(owner, { op: 'read', school: s.id })
  assert.ok(snapshot.events[0].rounds[0].every((g) => g.moves.length === 4))
  times.sort((a, b) => a - b)
  console.log({
    connections: clients.size,
    games: games.length,
    delivered: times.length,
    totalMs: Math.round(duration),
    p95Ms: Math.round(times[189]),
  })
} finally {
  for (let ws of clients.values()) ws.terminate()
  for (let { server, sockets } of servers) {
    for (const ws of sockets.clients) ws.terminate()
    server.close()
  }
}
