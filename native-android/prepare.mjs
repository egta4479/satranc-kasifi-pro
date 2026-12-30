import {fileURLToPath} from 'node:url'
import {configureLanSecurity,readLanCA} from '../mobile/lan-security.mjs'
const root=fileURLToPath(new URL('.',import.meta.url))
const origin=process.env.SCHOOL_ORIGIN
if(!origin)throw Error('SCHOOL_ORIGIN HTTPS adresini belirtin.')
const url=new URL(origin)
if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw Error('Yalnız HTTPS sunucu kökü kullanın.')
const ca=process.env.KASIF_LAN_CA?readLanCA(process.env.KASIF_LAN_CA,origin):null
configureLanSecurity(root,ca)
console.log('Native derleme hazır:',url.origin,ca?'LAN CA: '+ca.fingerprint:'Sistem CA')

// Bundle only already public lessons; local practice is deliberately not submitted as verified progress.
const {library}=await import('../platform/tasks.mjs')
const {Chess}=await import('../lib/chess.mjs')
const {mkdirSync,writeFileSync}=await import('node:fs')
const {join}=await import('node:path')
const dir=join(root,'app/src/main/assets')
mkdirSync(dir,{recursive:true})
const lessons=library.filter(t=>t.id.startsWith('film-')).map(t=>{
 const c=t.fen==='start'?new Chess():new Chess(t.fen),side=c.turn(),frames=[]
 for(let i=0;i<=t.line.length;i++){
  frames.push({fen:c.fen(),instruction:t.steps[i]||'Çalışma tamamlandı.',move:t.line[i]||'',legalMoves:i<t.line.length?c.moves({verbose:true}).map(m=>m.from+m.to+(m.promotion||'')):[]})
  if(i<t.line.length){const u=t.line[i];c.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]})}
 }
 return {id:t.id,title:t.title,side,frames}
})
writeFileSync(join(dir,'offline-lessons.json'),JSON.stringify(lessons))

// Shared specialist curriculum, opening repertoire, master games and exact final snapshots.
const {lessons:mastery,lessonFen,groups}=await import('../academy-v19/mastery-lessons.mjs')
const {repertoire,archive}=await import('../academy-v19/mastery-archive.mjs')
const {curriculum}=await import('../academy-v19/coach6-data.mjs')
const {tablebaseCases}=await import('../academy-v19/tablebase-v6.mjs')
const {extraFinals}=await import('../academy-v19/finals9.mjs')
const gameFrames=san=>{const c=new Chess(),frames=[c.fen()];for(const m of san.split(' ')){if(!m)continue;c.move(m);frames.push(c.fen())}return frames}
writeFileSync(join(dir,'specialist.json'),JSON.stringify({
 mastery:mastery.map(x=>({...x,fen:lessonFen(x),category:groups[x.group]})),
 curriculum,
 openings:repertoire.map(x=>({...x,frames:gameFrames(x.san)})),
 archive:archive.map(x=>({...x,frames:gameFrames(x.san)})),
 finals:[...tablebaseCases,...extraFinals].map(x=>({id:x.id,name:x.name,fen:x.fen,category:x.category,moves:x.moves.map(m=>({uci:m.uci,san:m.san,category:m.category})),source:x.source}))
}))

await import('./piece-assets.mjs')
