import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {once} from 'node:events'
import {launch} from './server.mjs'
import {PIECE_THEMES, PIECE_CODES, pieceFilename,pieceUrl,validTheme,licensedFile} from './piece-theme-model.mjs'
test('Five themes include classic and four complete, original licensed sets',()=>{
 assert.equal(PIECE_THEMES.length,5)
 assert.equal(pieceUrl('classic','wK'),null)
 const hashes=JSON.parse(readFileSync('platform/piece-asset-hashes.json','utf8'))
 assert.equal(hashes.length,52)
 for(const {dest,sha} of hashes){
  const data=readFileSync(dest)
  assert.equal(createHash('sha1').update('blob '+data.length+'\0').update(data).digest('hex'),sha,dest)
 }
 const css=readFileSync('platform/piece-themes.css','utf8')
 for(const t of PIECE_THEMES.slice(1)){
  assert.ok(licensedFile(t.id,t.licenseFile))
  for(const c of PIECE_CODES){
   assert.ok(licensedFile(t.id,pieceFilename(t.id,c)))
   assert.ok(css.includes(pieceUrl(t.id,c)))
   assert.ok(readFileSync('public/piece-assets/'+t.id+'/'+pieceFilename(t.id,c),'utf8').includes('<svg'))
  }
 }
 assert.ok(!validTheme('__proto__'));assert.ok(!licensedFile('shahi-white-gray','../LICENSE.txt'))
})
test('Theme preferences are private to each account, and all 48 SVGs are served with licenses',async t=>{
 const {server,sockets,state}=await launch({authTest:true})
 if(!server.listening)await once(server,'listening')
 t.after(()=>{for(const w of sockets.clients)w.terminate();server.close()})
 const origin='http://127.0.0.1:'+server.address().port
 const get=async(path,cookie='')=>fetch(origin+path,{headers:{cookie}})
 const post=async(path,data,cookie='',from=origin)=>fetch(origin+path,{method:'POST',headers:{'Content-Type':'application/json',origin:from,cookie},body:JSON.stringify(data)})
 const reg=async handle=>{const r=await post('/api/auth',{op:'register',handle,password:'test-only-pass-'+crypto.randomUUID()});assert.equal(r.status,200);return r.headers.get('set-cookie').split(';')[0]}
 const a=await reg('theme-player-one'),b=await reg('theme-player-two')
 assert.deepEqual(await (await get('/api/piece-theme')).json(),{logged:false,theme:'classic'})
 assert.deepEqual(await (await get('/api/piece-theme',a)).json(),{logged:true,theme:'classic'})
 assert.equal((await post('/api/piece-theme',{theme:'shahi-white-gray'})).status,401)
 assert.equal((await post('/api/piece-theme',{theme:'__proto__'},a)).status,400)
 assert.equal((await post('/api/piece-theme',{theme:'sahne'},a,'https://other.test')).status,403)
 assert.equal((await post('/api/piece-theme',{theme:'shahi-white-gray'},a)).status,200)
 assert.equal((await post('/api/piece-theme',{theme:'chessnut'},b)).status,200)
 assert.equal((await (await get('/api/piece-theme',a)).json()).theme,'shahi-white-gray')
 assert.equal((await (await get('/api/piece-theme',b)).json()).theme,'chessnut')
 assert.equal((await get('/api/piece-theme',a)).headers.get('cache-control'),'no-store')
 assert.equal((await post('/api/piece-theme',{theme:'classic'},a)).status,200)
 assert.equal((await (await get('/api/piece-theme',a)).json()).theme,'classic')
 for(const theme of PIECE_THEMES.slice(1)){
  const license=await get('/piece-assets/'+theme.id+'/'+theme.licenseFile);assert.equal(license.status,200)
  for(const code of PIECE_CODES){
   const r=await get(pieceUrl(theme.id,code));assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'image/svg+xml')
   assert.deepEqual(Buffer.from(await r.arrayBuffer()),readFileSync('public/piece-assets/'+theme.id+'/'+pieceFilename(theme.id,code)))
  }
 }
 assert.equal((await get('/piece-assets/shahi-white-gray/%2e%2e%2fLICENSE.txt')).status,404)
 assert.equal((await get('/piece-themes.css')).status,200)
 const account=(await state.stmt('SELECT id FROM accounts WHERE handle=?').get('theme-player-one')).id
 await state.removeAccount(account)
 assert.equal(await state.stmt('SELECT theme FROM piece_preferences WHERE account=?').get(account),undefined)
})
test('Theme preview has explicit save/cancel, and all board renderers provide side-aware piece codes',()=>{
 const ui=readFileSync('platform/piece-themes.mjs','utf8')
 assert.match(ui,/board\.dataset\.pieceTheme=theme\.id/)
 assert.match(ui,/await savePieceTheme\(select\.value\)/)
 assert.match(ui,/close\.addEventListener\('click',\(\)=>dialog\.close\(\)\)/)
 for(const file of ['academy-v19/analysis.mjs','academy-v19/mastery-app.mjs','academy-v19/app.js','academy-v19/play.js','academy-v19/pro-app.mjs','academy-v19/coach6-app.mjs'])assert.match(readFileSync(file,'utf8'),/dataset\.kasifPiece=/,file)
 for(const file of ['platform/play.jsx','platform/tools.jsx','app/panel.jsx'])assert.match(readFileSync(file,'utf8'),/data-kasif-piece=/,file)
})
