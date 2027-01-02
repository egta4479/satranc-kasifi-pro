import {publishedCenter,supportAction} from './operator-center.mjs'
import { createServer } from 'node:http'
import { randomBytes, randomUUID, scrypt, timingSafeEqual, createHash } from 'node:crypto'
import { promisify } from 'node:util'
import {isIP} from 'node:net'
import { mkdirSync, readFileSync, existsSync, statSync, createReadStream } from 'node:fs'
import { resolve, extname, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import Redis from 'ioredis'
import { WebSocketServer } from 'ws'
import { store, ensure } from './store.mjs'
import { createProgress, ProError, MAX_STATE } from './progress-pro.mjs'
import {suspended} from './operator-controls.mjs'
import {isOperator,operatorAction} from './operator.mjs'
import {normalizeAdmission} from '../lib/onboarding.mjs'
import {createPlay} from './play-store.mjs'
import {access,pinMode,modeForRegistration,isPlayerMode} from './access.mjs'
import {validTheme,licensedFile} from './piece-theme-model.mjs'
import {tasks} from './tasks.mjs'
import {createNativeStudy} from './native-study.mjs'
import {createQuality} from './quality22.mjs'
import {createClassMedia} from './class-media.mjs'
import {createAuthSecurity} from './auth-security.mjs'
const digest = (x) => createHash('sha256').update(x).digest('hex')
const derive = (pw, salt) => promisify(scrypt)(pw, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 67108864 })
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain',
  '.webmanifest': 'application/manifest+json',
}
export function validateBind(host,port,origin,localTest=false){
  if(localTest){
    if(host!=='0.0.0.0'||port!==8787||origin!=='http://127.0.0.1:8787')throw Error('Yerel Docker testi yalnız http://127.0.0.1:8787 için kullanılabilir.')
  }else if(host!=='127.0.0.1'&&!origin?.startsWith('https://'))throw Error('Dış erişim için HTTPS ORIGIN zorunludur.')
}
export async function launch({ redisUrl, file = ':memory:', port = 0, host = '127.0.0.1', origin, localTest=false, authTest=false, authOptions={} } = {}) {
  const state = await store(file),
    { stmt, command, tick, authorized } = state
  const authSecurity=await createAuthSecurity(state.db,{origin,...authOptions})
  const progress = await createProgress(state.db)
  const nativeStudy = await createNativeStudy(state.db,progress,command)
  await state.db.exec('CREATE TABLE IF NOT EXISTS piece_preferences(account TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE, theme TEXT NOT NULL)')
  const play = await createPlay(state.db)
  const classMedia=await createClassMedia(state.db)
  const sfuConnect=process.env.CLASS_SFU_URL? ' '+new URL(process.env.CLASS_SFU_URL).origin.replace(/^wss:/,'https:'):''
  const quality=await createQuality(state.db)
  const academy = resolve('academy-v19')
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 32768, perMessageDeflate: false })
  const rates = new Map()
  let pending = 0
  const requestOrigin=()=>origin?new URL(origin).origin:'http://127.0.0.1:'+server.address().port
  const authSourceFor=req=>{
    // Only enable behind a trusted proxy that overwrites forwarded addresses.
    const forwarded=String(req.headers['x-forwarded-for']||'').trim()
    return process.env.AUTH_TRUST_PROXY==='1'&&isIP(forwarded)?forwarded:req.socket.remoteAddress
  }
  const matches = (req) => req.headers.origin === (origin || 'http://127.0.0.1:' + server.address().port)
  const session = (req) => digest(req.headers.cookie?.match(/(?:^|; *)okul=([a-f0-9]{64})(?:;|$)/)?.[1] || '')
  const user = async (token) =>
    (await stmt(`SELECT s.account FROM sessions s WHERE s.token=? AND s.until>? AND NOT EXISTS (SELECT 1 FROM platform_account_holds h WHERE h.account=s.account) AND NOT EXISTS (SELECT 1 FROM account_modes m WHERE m.account=s.account AND m.mode='parent')`).get(token, Date.now()))?.account
  const redis = redisUrl ? new Redis(redisUrl, { maxRetriesPerRequest: 1 }) : null
  const sub = redis?.duplicate()
  if (sub) {
    sub.on('message', (_, data) => {
      try {
        const { school, patch, playUsers } = JSON.parse(data)
        if(Array.isArray(playUsers))broadcastPlay(playUsers).catch(()=>{})
        else broadcast(school, patch).catch(() => {})
      } catch {}
    })
    await sub.subscribe('kasif:v3:change')
  }
  async function limit(key, max) {
    if (redis) {
      const n = await redis.eval(
        "local n=redis.call('INCR',KEYS[1]) if n==1 then redis.call('EXPIRE',KEYS[1],60) end return n",
        1,
        'kasif:limit:' + digest(key),
      )
      ensure(n <= max, 'Çok fazla istek. Bir dakika bekleyin.')
      return
    }

    const item = rates.get(key) || { until: 0, count: 0 }
    if (item.until < Date.now()) {
      item.until = Date.now() + 60000
      item.count = 0
    }
    rates.set(key, item)
    ensure(++item.count <= max, 'Çok fazla istek. Bir dakika bekleyin.')
  }
  function notify(school, patch = null) {
    if (redis)
      redis
        .publish('kasif:v3:change', JSON.stringify({ school, patch }))
        .catch(() => broadcast(school))
        .catch(() => {})
    else broadcast(school, patch).catch(() => {})
  }
  function notifyPlay(users){
    if(!users.length)return
    if(redis)redis.publish('kasif:v3:change',JSON.stringify({playUsers:users})).catch(()=>broadcastPlay(users)).catch(()=>{})
    else broadcastPlay(users).catch(()=>{})
  }
  async function broadcastPlay(users){
    const targets=new Set(users)
    for(const ws of sockets.clients){
      if(!ws.play||!targets.has(ws.uid)||ws.readyState!==1)continue
      if(await user(ws.token)!==ws.uid){ws.close(4001);continue}
      if(ws.bufferedAmount>262144){ws.close(4002);continue}
      ws.send('refresh')
    }
  }
  async function broadcast(school, patch) {
    const targets = Array.from(sockets.clients).filter((ws) => ws.school === school && ws.readyState === 1)
    for (let i = 0; i < targets.length; i += 200) {
      const batch = targets.slice(i, i + 200)
      const rows = await stmt(
        'SELECT token,account,data FROM sessions JOIN members ON members.k=sessions.account WHERE until>? AND school=? AND token IN (' +
          batch.map(() => '?').join(',') +
          ')',
      ).all(Date.now(), school, ...batch.map((x) => x.token))
      const allowed = new Map(rows.map((x) => [x.token, x]))
      for (const ws of batch) {
        const row = allowed.get(ws.token)
        if (!row || ws.uid !== row.account) {
          ws.close(4001)
          continue
        }
        if (ws.readyState !== 1) continue
        if (ws.bufferedAmount > 262144) {
          ws.close(4002)
          continue
        }
        const member = JSON.parse(row.data)
        if (!patch) ws.send('refresh')
        else if (
          ['Öğretmen', 'Yönetici'].includes(member.role) ||
          [patch.game.a, patch.game.b].includes(member.kid)
        )
          ws.send(JSON.stringify({ patch }))
        else ws.send(JSON.stringify({ patch: { rev: patch.rev, now: patch.now } }))
      }
    }
  }
  const failure = (e) => (e.code || e.constructor !== Error ? 'İstek işlenemedi.' : e.message)
  // Dependency probe is single-flight; slow dependencies cannot accumulate probes.
  let probe=null
  function ready(){
    if(!probe)probe=Promise.all([stmt('SELECT 1 AS ok').get(),...(redis?[redis.ping()]:[])]).then(()=>true,()=>false).finally(()=>{probe=null})
    let timer
    return Promise.race([probe,new Promise(resolve=>{timer=setTimeout(()=>resolve(false),1800)})]).finally(()=>clearTimeout(timer))
  }
  const server = createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; media-src 'self' blob:; connect-src 'self' ws: wss:"+sfuConnect+"; frame-src 'self'",
    )
    function reply(data, status = 200) {
      res.writeHead(status, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(data))
    }
    try {
      if(localTest&&req.headers.host!=='127.0.0.1:8787')return reply({error:'Yerel test yalnız bu bilgisayarda kullanılabilir.'},403)
      const url = new URL(req.url, 'http://localhost'),
        path = url.pathname
      if(req.method==='GET'&&path==='/health/live')return reply({status:'ok'})
      if(req.method==='GET'&&path==='/health/ready'){
        const ok=await ready()
        return reply({status:ok?'ready':'unavailable'},ok?200:503)
      }
      if(req.method==='GET'&&path==='/api/auth/settings')return reply(authSecurity.settings(requestOrigin()))
      if(req.method==='GET'&&path==='/api/auth/challenge'){
        const source=authSourceFor(req)
        await limit('captcha-challenge:'+source,20)
        return reply(await authSecurity.challenge(url.searchParams.get('action'),source))
      }
      if(req.method==='GET'&&path==='/auth-captcha'){
        const page=authSecurity.page(url.searchParams.get('action'))
        if(!page)return reply({error:'Güvenlik doğrulaması kullanılamıyor.'},503)
        res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'self'; base-uri 'none'; object-src 'none'; script-src 'self'; frame-src 'none'; connect-src 'self'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data:")
        res.writeHead(200,{'Content-Type':types['.html']});return res.end(page.html)
      }
      const token = session(req),
        uid = await user(token)
      if (req.method === 'GET') {
        // A student-facing projection, not the full school roster or answer keys.
        if(path==='/api/student/assignments'){
          if(!uid)return reply({error:'Önce giriş yapın.'},401)
          if(!isPlayerMode((await access(state.db,uid)).mode))return reply({error:'Bu bölüm oyuncu hesabına aittir.'},403)
          await limit('student-assignments:'+uid,120)
          const {list}=await command(uid,{op:'list'})
          const schools=[],assignments=[]
          for(const member of list.filter(x=>x.role==='Oyuncu')){
            const school=await command(uid,{op:'read',school:member.id})
            if(school.me.role!=='Oyuncu'||!school.me.kid)continue
            const own=new Map((school.attempts||[]).filter(x=>x.kid===school.me.kid&&x.assignment).map(x=>[x.assignment,x]))
            const jobs=(school.assignments||[]).filter(x=>x.ids.includes(school.me.kid)&&tasks.has(x.task))
            schools.push({id:school.id,name:school.name,live:(school.lessons||[]).length>0})
            for(const job of jobs)assignments.push({id:job.id,school:school.id,schoolName:school.name,title:tasks.get(job.task).title,due:job.due,completed:!!own.get(job.id)?.ok})
          }
          assignments.sort((a,b)=>Number(a.completed)-Number(b.completed)||a.due.localeCompare(b.due))
          return reply({schools,assignments})
        }
        if(path==='/api/piece-theme'){
          const row=uid?await stmt('SELECT theme FROM piece_preferences WHERE account=?').get(uid):null
          return reply({logged:!!uid,theme:validTheme(row?.theme)?row.theme:'classic'})
        }
        const art=path.match(/^\/piece-assets\/([a-z-]+)\/([^/]+)$/)
        if(art){
          let file;try{file=decodeURIComponent(art[2])}catch{return reply({},404)}
          if(!licensedFile(art[1],file))return reply({},404)
          const target=resolve('public','piece-assets',art[1],file)
          if(!existsSync(target)||!statSync(target).isFile())return reply({},404)
          res.setHeader('Content-Type',types[extname(file)]||'text/plain; charset=utf-8')
          res.setHeader('Cache-Control','public, max-age=86400')
          return createReadStream(target).pipe(res)
        }
        if (path === '/api/session'){
          const rights=await access(state.db,uid)
          return reply({logged:!!uid,...rights,operator:rights.mode==='staff'&&isOperator(uid),...(uid?{handle:(await stmt('SELECT handle FROM accounts WHERE id=?').get(uid))?.handle||''}:{})})
        }
        const study = path.match(/^\/learn\/([^/]+)\/(.*)$/)
        if (study) {
          const [,scope,raw] = study
          const name=raw || 'coach6.html'
          if (!/^(guest|personal|[a-f0-9-]{36})$/.test(scope) || !name.split('/').every(x=>/^[a-zA-Z0-9_.-]+$/.test(x)&&x!=='.'&&x!=='..')) return reply({},404)
          const target=resolve(academy,name)
          if (!target.startsWith(academy+sep)||!existsSync(target)||!statSync(target).isFile()) return reply({},404)
          res.setHeader('Cross-Origin-Resource-Policy','same-origin')
          if (name==='profiles14.js') {
            const boot={...await progress.read(uid,scope),logged:!!uid,mode:(await access(state.db,uid)).mode}
            const safe=JSON.stringify(boot).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029')
            res.writeHead(200,{'Content-Type':types['.js']})
            return res.end('window.__PRO_BOOT__='+safe+';\n'+readFileSync(target,'utf8'))
          }
          if (name.endsWith('.html')) {
            try { await progress.read(uid,scope) } catch(e) {
              if(e.status===401||e.status===403) { res.writeHead(302,{Location:'/'});return res.end() }
              throw e
            }
            // Original educational pages use inline styles, generated SVG and audio.
            res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; worker-src 'self' blob:; connect-src 'self'")
          } else if (/\.(mp3|ogg|wav|png|jpe?g|webp|wasm)$/i.test(name)) res.setHeader('Cache-Control','private, max-age=3600')
          // Mutable academy scripts, styles and HTML must never reuse an older release.
          res.setHeader('Content-Type',types[extname(name)] || 'application/octet-stream')
          return createReadStream(target).pipe(res)
        }
        let name = path === '/' ? 'index.html' : path.slice(1)
        let target = resolve('school-web', name)
        if (!/^[a-zA-Z0-9_.-]+$/.test(name) || !existsSync(target) || !statSync(target).isFile())
          return reply({}, 404)
        res.setHeader('Content-Type', types[extname(name)] || 'application/octet-stream')
        return createReadStream(target).pipe(res)
      }
      if (req.method !== 'POST' || !matches(req) || req.headers['content-type'] !== 'application/json')
        return reply({}, 403)
      if(path.startsWith('/api/pro/')) {
        if(!uid) return reply({error:'Oturum sona erdi. Tekrar giriş yapın.'},401)
        await limit('pro:'+uid,240)
      }
      let chunks = [],
        size = 0
      for await (const x of req) {
        size += x.length
        if(size > (path==='/api/pro/save'?MAX_STATE+65536:path==='/api/play'?270000:32768)) throw new ProError('İstek çok büyük.',413)
        chunks.push(x)
      }
      const a = JSON.parse(Buffer.concat(chunks).toString())
      if(path==='/api/piece-theme'){
        if(!uid)return reply({error:'Önce hesabınıza giriş yapın.'},401)
        if(!validTheme(a?.theme))return reply({error:'Geçersiz taş teması.'},400)
        await limit('piece-theme:'+uid,30)
        await stmt('INSERT INTO piece_preferences(account,theme) VALUES(?,?) ON CONFLICT(account) DO UPDATE SET theme=excluded.theme').run(uid,a.theme)
        return reply({theme:a.theme})
      }
      if (path === '/api/auth') {
        const cookie = (v, age) =>
          res.setHeader(
            'Set-Cookie',
            'okul=' +
              v +
              '; Path=/; Max-Age=' +
              age +
              '; HttpOnly; SameSite=Strict' +
              (origin?.startsWith('https:') ? '; Secure' : ''),
          )
        if (a.op === 'logout') {
          await stmt('DELETE FROM sessions WHERE token=?').run(token)
          cookie('', 0)
          for (let ws of sockets.clients) if (ws.token === token) ws.close(4001)
          return reply({})
        }
        // Trust forwarded addresses only when explicitly deployed behind the trusted proxy.
        const authSource=authSourceFor(req)
        await limit(authSource, 40)
        ensure(pending < 4, 'Sunucu meşgul. Tekrar deneyin.')
        if (a.op === 'delete') {
          ensure(uid && typeof a.password === 'string' && a.password.length <= 128)
          const account = await stmt('SELECT * FROM accounts WHERE id=?').get(uid)
          ensure(
            account &&
              timingSafeEqual(await derive(a.password, account.salt), Buffer.from(account.digest, 'hex')),
            'Parola hatalı.',
          )
          ensure((await user(token)) === uid)
          await state.removeAccount(uid)
          cookie('', 0)
          for (const ws of sockets.clients) if (ws.uid === uid) ws.close(4001)
          return reply({})
        }
        ensure(typeof a.handle === 'string'&&a.handle.length<=128)
        const name = a.handle.trim().toLowerCase()
        if(a.op==='registerStart'){
          ensure(/^[a-z0-9._-]{4,32}$/.test(name),'Kullanıcı adını kontrol edin.')
          await limit('register-email:'+authSource,12)
          return reply(await authSecurity.startEmail(a,name,authSource))
        }
        ensure(
          ['register', 'login', 'reset', 'rotate'].includes(a.op) &&
            /^[a-z0-9._-]{4,32}$/.test(name) &&
            typeof a.password === 'string' &&
            a.password.length >= (a.op==='login'?1:12) &&
            a.password.length <= 128,
          'Kullanıcı adını ve parolayı kontrol edin.',
        )
        await limit('name:' + a.op + ':' + name, 8)
        const admission = normalizeAdmission(a)
        const verification=a.op==='register'&&!authTest?await authSecurity.checkEmail(a,name):null
        if(a.op==='login'&&!authTest){
          if(await authSecurity.blocked(authSource))return reply({error:'Bu bağlantıdan çok fazla hatalı giriş denendi. Bir süre sonra tekrar deneyin.',code:'LOGIN_TEMPORARILY_BLOCKED'},429)
          if(await authSecurity.required(name,authSource))await authSecurity.captcha(a.captchaToken,'login',authSource)
        }
        const account = await stmt('SELECT * FROM accounts WHERE handle=?').get(name)
        if(a.op==='rotate')ensure(uid&&account?.id===uid,'Bu işlem için yetkiniz yok.')
        const salt = (a.op === 'reset' ? null : account?.salt) || randomBytes(16).toString('hex')
        pending++
        let value
        try {
          value = await derive(a.password, salt)
        } finally {
          pending--
        }
        if(a.op==='login'&&(!account||!timingSafeEqual(value,Buffer.from(account.digest,'hex')))){
          const captchaRequired=!authTest&&await authSecurity.failed(name,authSource)
          return reply({error:'Kullanıcı adı veya parola hatalı.',code:captchaRequired?'CAPTCHA_REQUIRED':'LOGIN_FAILED'},captchaRequired?403:400)
        }
        const recovery = randomBytes(20).toString('hex')
        const raw = randomBytes(32).toString('hex')
        let id = account?.id, admitted = null
        await state.tx(async () => {
          if (a.op === 'register') {
            ensure(!account, 'Bu kullanıcı adı alınmış.')
            id = randomUUID()
            await stmt('INSERT INTO accounts VALUES(?,?,?,?)').run(id, name, salt, value.toString('hex'))
            if(verification)await authSecurity.consumeEmail(verification,id)
            const {mode,createSchool}=modeForRegistration(admission)
            await pinMode(state.db,id,mode,createSchool)
          } else {
            const current = await stmt(
              'SELECT * FROM accounts WHERE handle=?' + (state.db.postgres ? ' FOR UPDATE' : ''),
            ).get(name)
            ensure(current && current.digest === account?.digest, 'Kullanıcı adı veya parola hatalı.')
            if (a.op === 'reset') {
              const used = await stmt('DELETE FROM recovery WHERE account=? AND proof=?').run(
                id,
                digest(
                  String(a.code || '')
                    .trim()
                    .toLowerCase(),
                ),
              )
              ensure(used.changes === 1, 'Kullanıcı adı veya kurtarma kodu geçersiz.')
              await stmt('UPDATE accounts SET salt=?,digest=? WHERE id=?').run(
                salt,
                value.toString('hex'),
                id,
              )
              await stmt('DELETE FROM sessions WHERE account=?').run(id)
            } else {
              ensure(
                timingSafeEqual(value, Buffer.from(current.digest, 'hex')),
                'Kullanıcı adı veya parola hatalı.',
              )
              if (a.op === 'rotate') ensure(uid === id)
            }
          }
          if((await access(state.db,id)).mode==='parent')throw new ProError('Eski veli hesapları artık kullanılmıyor. Yeni oyuncu hesabı açabilir veya platform yöneticisiyle görüşebilirsiniz.',403)
          if(await suspended(state.db,id))throw new ProError('Bu hesap geçici olarak kullanıma kapatılmıştır. Platform yöneticisiyle görüşün.',403)
          if(a.expectedOperator===true)ensure(['login','reset'].includes(a.op)&&isOperator(id)&&(await access(state.db,id)).mode==='staff','Platform yöneticisi yetkisi gerekli.')
          if(a.op==='login'&&a.expectedMode!=null)ensure((await access(state.db,id)).mode===a.expectedMode,'Bu hesap seçtiğiniz giriş türüne ait değil.')
          // A failed or mismatched invitation rolls back account creation, recovery and session.
          if (admission) admitted = await command(id, admission)
          if(a.op==='register'&&a.showUsername===false&&isPlayerMode((await access(state.db,id)).mode))await play.command(id,{op:'playerName',show:false})
          if (a.op !== 'login')
            await stmt(
              'INSERT INTO recovery VALUES(?,?) ON CONFLICT(account) DO UPDATE SET proof=excluded.proof',
            ).run(id, digest(recovery))
          await stmt('DELETE FROM sessions WHERE token=? OR until<=?').run(token, Date.now())
          const age=a.rememberDevice===true&&!isOperator(id)&&(await access(state.db,id)).mode==='student'?2592000:43200
          await stmt('INSERT INTO sessions VALUES(?,?,?)').run(digest(raw), id, Date.now() + age*1000)
        })
        if(a.op==='login'&&!authTest)await authSecurity.succeeded(name)
        if (a.op === 'reset') for (const ws of sockets.clients) if (ws.uid === id) ws.close(4001)
        cookie(raw, a.rememberDevice===true&&!isOperator(id)&&(await access(state.db,id)).mode==='student'?2592000:43200)
        if (admitted) notify(admitted.id)
        const rights=await access(state.db,id)
        return reply({ logged:true,...rights,operator:rights.mode==='staff'&&isOperator(id), recovery:a.op==='login'?undefined:recovery,
          school: admitted ? {id:admitted.id,name:admitted.name,role:admitted.me.role} : undefined })
      }
      if (!uid) return reply({ error: 'Oturum sona erdi. Tekrar giriş yapın.' }, 401)
      if (path.startsWith('/api/pro/')) {
        if(path==='/api/pro/support') return reply(await supportAction(state.db,uid,(await access(state.db,uid)).mode,a))
        if(path==='/api/pro/center') return reply(await publishedCenter(state.db,(await access(state.db,uid)).mode))
        if(path==='/api/pro/save') return reply(await progress.write(uid,a.scope,a.revision,a.data))
        if(path==='/api/pro/report') return reply(await progress.report(uid,a.scope))
        if(path==='/api/pro/admin'){
          const result=await operatorAction(state.db,uid,a)
          if(a.op==='system'){result.dependencyReady=await ready();result.redisConfigured=!!redis;result.database=state.db.postgres?'PostgreSQL':'SQLite'}
          if(result.revokedAccount){
            for(const ws of sockets.clients)if(ws.uid===result.revokedAccount)ws.close(4001)
            const affected=await stmt('SELECT white,black FROM play_games WHERE closed=0 AND (white=? OR black=?)').all(result.revokedAccount,result.revokedAccount)
            notifyPlay([...new Set(affected.flatMap(x=>[x.white,x.black]))])
            delete result.revokedAccount
          }
          return reply(result)
        }
        return reply({},404)
      }
      if(path==='/api/native/study'){await limit('native-study:'+uid,120);return reply(await nativeStudy(uid,a))}
      if(path==='/api/play'){
        ensure(size<=32768||a.op==='chatSend'&&a.kind==='voice','İstek çok büyük.')
        if(a.op==='chatICE')await limit('play-ice:'+uid,240)
        else{
          await limit('play:'+uid,240)
          if(!['lobby','game','leaderboard','blocks','chatVoice','chatRTC','chatHeartbeat','chatReports'].includes(a.op))await limit('play-action:'+uid,100)
        }
        if(a.op==='chatCall')await limit('play-call:'+uid,5)
        if(['friendRequest','challenge','rematch','queue'].includes(a.op))await limit('play-invite:'+uid,15)
        const {result,changed}=await play.command(uid,a)
        reply(result,result.error?400:200);notifyPlay(changed);return
      }
      if(path==='/api/quality'){await limit('quality:'+uid,100);return reply(await quality.command(uid,a))}
      if(path==='/api/class-media'){await limit('class-media:'+uid,180);return reply(await classMedia.command(uid,a))}
      if(path==='/api/guest-league'){
        await limit('guest-league:'+uid,180)
        if(a.op==='list')return reply({events:await state.guestLeagues(uid)})
        ensure(['move','resign'].includes(a.op))
        const own=(await state.guestLeagues(uid)).find(e=>e.school===a.school&&e.event===a.event)
        ensure(own&&own.game?.id===a.game&&!own.closed&&!own.game.bye,'Bu masaya erişim yok.')
        const patch=await state.liveMove(uid,a)
        notify(a.school,patch)
        return reply({events:await state.guestLeagues(uid)})
      }
      if (path !== '/api/school') return reply({}, 404)
      await limit(uid, 500)
      if (['create', 'join', 'team', 'invite','quickInvite'].includes(a.op)) await limit('access:' + uid, 25)
      const data = await command(uid, a)
      reply(data)
      if (!['list', 'read'].includes(a.op)) {
        notify(data.id)
        if (a.op === 'team') notify(a.code.split('.')[0])
      }
    } catch (e) {
      reply({ error: e.authCode?e.message:e instanceof ProError?e.message:failure(e), ...(e.authCode?{code:e.authCode}:{}) }, e.authCode?e.status:e instanceof ProError?e.status:400)
    }
  })
  server.on('upgrade', async (req, socket, head) => {
    if(localTest&&req.headers.host!=='127.0.0.1:8787'){socket.destroy();return}
    try {
      const token = session(req),
        uid = await user(token),
        url = new URL(req.url, 'http://localhost'),
        school = url.searchParams.get('school')
      if(matches(req)&&url.pathname==='/play-live'&&uid){
        sockets.handleUpgrade(req,socket,head,ws=>{
          Object.assign(ws,{play:true,uid,token,alive:true})
          ws.on('error',()=>ws.terminate());ws.on('pong',()=>{ws.alive=true})
          // Gameplay mutations use authenticated HTTP; this channel sends refresh notices only.
          ws.on('message',()=>ws.close(1008))
          ws.send('refresh')
        })
        return
      }
      if (!matches(req) || url.pathname !== '/live' || !uid || !school || !(await authorized(uid, school)))
        return socket.destroy()
      sockets.handleUpgrade(req, socket, head, (ws) => {
        Object.assign(ws, { school, uid, token, alive: true })
        ws.on('error', () => ws.terminate())
        ws.on('pong', () => (ws.alive = true))
        ws.on('message', async (raw) => {
          try {
            ensure((await user(token)) === uid && (await authorized(uid, school)))
            await limit('ws:' + uid, 150)
            const a = JSON.parse(raw.toString())
            ensure(['move', 'resign'].includes(a.op))
            const patch = await state.liveMove(uid, { ...a, school })
            ws.send('ok')
            notify(school, patch)
          } catch (e) {
            ws.send(JSON.stringify({ error: failure(e) }))
          }
        })
        ws.send('refresh')
      })
    } catch {
      socket.destroy()
    }
  })
  const heartbeat = setInterval(async () => {
    for (let ws of sockets.clients) {
      try {
        if (!ws.alive || (await user(ws.token))!==ws.uid || (!ws.play && !(await authorized(ws.uid, ws.school)))) {
          ws.terminate()
          continue
        }
        ws.alive = false
        ws.ping()
      } catch {
        ws.terminate()
      }
    }
    for (let [k, v] of rates) if (v.until < Date.now()) rates.delete(k)
  }, 20000)
  let ticking = false,lastMediaSweep=0
  const timer = setInterval(async () => {
    if (ticking) return
    ticking = true
    try {
      for (let id of await tick()) notify(id)
      notifyPlay(await play.tick())
      if(Date.now()-lastMediaSweep>5000){lastMediaSweep=Date.now();await classMedia.sweep(lastMediaSweep)}
    } catch (e) {
      console.error('Saat hatası', e.code)
    } finally {
      ticking = false
    }
  }, 500)
  server.on('close', () => {
    clearInterval(timer)
    clearInterval(heartbeat)
    sub?.disconnect()
    redis?.disconnect()
    state.db.close()
  })
  server.listen(port, host)
  return { server, state, sockets }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.umask(0o077)
  mkdirSync('school-data', { recursive: true, mode: 0o700 })
  const host = process.env.HOST || '127.0.0.1',
    port = Number(process.env.PORT || 8787),
    origin = process.env.ORIGIN
  const localTest=process.env.LOCAL_DOCKER_TEST==='1'
  validateBind(host,port,origin,localTest)
  await launch({
    host,
    port,
    origin,
    localTest,
    redisUrl: process.env.REDIS_URL,
    file: process.env.DATABASE_URL || 'school-data/kasif.sqlite',
  })
  console.log('Satranç Kaşifi Pro', origin || 'http://127.0.0.1:' + port)
}
