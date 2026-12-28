import {randomUUID} from 'node:crypto'
import {Chess} from '../lib/chess.mjs'
import {library,tasks} from './tasks.mjs'
import {access} from './access.mjs'
import {ProError} from './progress-pro.mjs'
const lessons=library.filter(t=>t.id.startsWith('film-'))
const puzzles=library.filter(t=>t.id.startsWith('p-')).sort((a,b)=>a.rating-b.rating)
const require=(ok,message,status=400)=>{if(!ok)throw new ProError(message,status)}
const move=(c,u)=>c.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]})
export const legalUci=c=>c.moves({verbose:true}).map(m=>m.from+m.to+(m.promotion||''))
function position(t,cursor){
 const c=t.fen==='start'?new Chess():new Chess(t.fen)
 for(const u of t.line.slice(0,cursor))move(c,u)
 return c
}
function view(row,t,extra={}){
 const c=position(t,row.cursor),done=Boolean(row.done)
 return {attempt:row.attempt,id:t.id,title:t.title,cursor:row.cursor,total:t.line.length,done,mistakes:row.mistakes,fen:c.fen(),side:position(t,0).turn(),legalMoves:done?[]:legalUci(c),instruction:t.steps?.[row.cursor]||(done?'Çalışma tamamlandı.':'En iyi hamleyi bul.'),...extra}
}
export async function createNativeStudy(db,progress){
 const {stmt,tx,postgres}=db
 await db.exec('CREATE TABLE IF NOT EXISTS native_study(account TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,task TEXT NOT NULL,attempt TEXT NOT NULL,cursor INTEGER NOT NULL,mistakes INTEGER NOT NULL,done INTEGER NOT NULL)')
 return async (uid,a)=>{
  require((await access(db,uid)).mode==='student','Bu bölüm öğrenci hesaplarına aittir.',403)
  if(a.op==='catalog'){
   const list=a.kind==='lesson'?lessons:puzzles
   const offset=Number.isSafeInteger(a.offset)?Math.max(0,a.offset):0
   return {total:list.length,items:list.slice(offset,offset+40).map(({id,title,rating})=>({id,title,rating}))}
  }
  return tx(async()=>{
   if(a.op==='start'){
    const t=tasks.get(a.id);require(t,'Çalışma bulunamadı.',404)
    const row={attempt:randomUUID(),cursor:0,mistakes:0,done:0}
    await stmt('INSERT INTO native_study(account,task,attempt,cursor,mistakes,done) VALUES(?,?,?,?,?,?) ON CONFLICT(account) DO UPDATE SET task=excluded.task,attempt=excluded.attempt,cursor=0,mistakes=0,done=0').run(uid,t.id,row.attempt,0,0,0)
    return view(row,t)
   }
   const row=await stmt('SELECT * FROM native_study WHERE account=?'+(postgres?' FOR UPDATE':'')).get(uid)
   require(row&&row.attempt===a.attempt,'Çalışma değişti. Yeniden açın.',409)
   const t=tasks.get(row.task)
   require(t,'Çalışma bulunamadı.',404)
   if(a.op==='resume'||row.done)return view(row,t)
   require(a.cursor===row.cursor,'Çalışma ilerledi. Yeniden açın.',409)
   require(['hint','move'].includes(a.op),'Geçersiz işlem.')
   if(a.op==='hint'){
    row.mistakes++
    await stmt('UPDATE native_study SET mistakes=? WHERE account=?').run(row.mistakes,uid)
    return view(row,t,{hint:t.line[row.cursor]})
   }
   require(typeof a.move==='string'&&legalUci(position(t,row.cursor)).includes(a.move),'Bu hamle kurallara uygun değil.')
   const correct=a.move===t.line[row.cursor]
   if(correct)row.cursor=Math.min(t.line.length,row.cursor+2)
   else row.mistakes++
   row.done=Number(row.cursor===t.line.length)
   if(row.done){
    const p=await progress.read(uid,'personal')
    let events=[];try{const old=JSON.parse(p.data['sk-events-v4']||'[]');if(Array.isArray(old))events=old}catch{}
    await progress.write(uid,'personal',p.revision,{...p.data,'sk-events-v4':JSON.stringify([...events,{id:t.id,ts:Date.now(),clean:row.mistakes===0}].slice(-5000))})
   }
   await stmt('UPDATE native_study SET cursor=?,mistakes=?,done=? WHERE account=?').run(row.cursor,row.mistakes,row.done,uid)
   return view(row,t,{correct})
  })
 }
}
