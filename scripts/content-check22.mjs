import {library} from '../platform/tasks.mjs'
import {Chess} from '../lib/chess.mjs'
import {createHash} from 'node:crypto'
const ids=new Set(),bad=[],counts={lesson:0,puzzle:0}
for(const t of library){
 const kind=t.id.startsWith('film-')?'lesson':'puzzle'
 counts[kind]++
 try{
  if(ids.has(t.id))throw Error('Yinelenen kimlik')
  ids.add(t.id)
  if(!t.title||!Array.isArray(t.line)||!t.line.length)throw Error('Başlık veya çözüm eksik')
  const chess=t.fen==='start'?new Chess():new Chess(t.fen)
  for(const m of t.line)chess.move(m)
 }catch(e){bad.push({id:t.id,error:e.message})}
}
console.log(JSON.stringify({counts,checked:library.length,errors:bad,catalogHash:createHash('sha256').update(JSON.stringify(library)).digest('hex'),scope:'Yasal hamle kontrolü; pedagojik veya motor doğruluğu onayı değildir.'},null,2))
if(bad.length)process.exitCode=1
