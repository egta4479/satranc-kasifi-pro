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
export async function createNativeStudy(db,progress,schoolCommand){
 const {stmt,tx,postgres}=db
 await db.exec('CREATE TABLE IF NOT EXISTS native_study(account TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,task TEXT NOT NULL,attempt TEXT NOT NULL,cursor INTEGER NOT NULL,mistakes INTEGER NOT NULL,done INTEGER NOT NULL)')
 await db.exec('CREATE TABLE IF NOT EXISTS native_assignment(account TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,attempt TEXT NOT NULL,school TEXT NOT NULL,assignment TEXT NOT NULL)')
 return async (uid,a)=>{
  require((await access(db,uid)).mode==='student','Bu bölüm öğrenci hesaplarına aittir.',403)
  if(a.op==='recommend'){
   const p=await progress.read(uid,'personal')
   let history=[];try{history=JSON.parse(p.data['sk-events-v4']||'[]');if(!Array.isArray(history))history=[]}catch{}
   const last=new Map(history.filter(x=>x&&typeof x.id==='string').map(x=>[x.id,x]))
   const now=Date.now(), intervals=[1,3,7,14,30], review=lessons.find(t=>last.has(t.id)&&(!last.get(t.id).clean||now-last.get(t.id).ts>=intervals[Math.min(4,Math.max(0,history.filter(x=>x.id===t.id&&x.clean).length-1))]*86400000))
   const next=lessons.find(t=>!last.get(t.id)?.clean)||lessons[0]
   const recent=history.slice(-20),accuracy=recent.length?recent.filter(x=>x.clean).length/recent.length:0
   const rating=800+Math.floor(accuracy*1000), puzzle=puzzles.find(t=>t.rating>=rating&&!last.get(t.id)?.clean)||puzzles[0]
   return {items:[{id:next.id,title:next.title,reason:'Sıradaki ders'},...(review?[{id:review.id,title:review.title,reason:'Tekrar zamanı'}]:[]),{id:puzzle.id,title:puzzle.title,reason:'Sana uygun bulmaca'}],completed:lessons.filter(t=>last.get(t.id)?.clean).length,total:lessons.length}
  }
  if(a.op==='bot'){
   require(Array.isArray(a.moves)&&a.moves.length<=300&&a.moves.every(u=>typeof u==='string'&&/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(u)),'Geçersiz oyun.')
   const c=new Chess(),moves=[...a.moves]
   for(const u of moves)move(c,u)
   require(c.turn()==='w'||c.isGameOver(),'Sıra bilgisi hatalı.')
   if(a.move){
    require(!c.isGameOver()&&legalUci(c).includes(a.move),'Geçersiz hamle.')
    move(c,a.move);moves.push(a.move)
    if(!c.isGameOver()){
     const options=c.moves({verbose:true}),values={p:1,n:3,b:3,r:5,q:9,k:0}
     const sorted=options.map(m=>({m,score:(values[m.captured]||0)*10+(m.promotion?8:0)+(m.san.includes('+')?1:0)+Math.random()})).sort((x,y)=>y.score-x.score)
     const choice=a.level==='easy'?options[Math.floor(Math.random()*options.length)]:sorted[0].m
     const u=choice.from+choice.to+(choice.promotion||'');move(c,u);moves.push(u)
    }
   }
   return {fen:c.fen(),moves,legalMoves:c.isGameOver()?[]:legalUci(c),result:c.isCheckmate()?(c.turn()==='w'?'0-1':'1-0'):c.isDraw()?'½':''}
  }
  if(a.op==='tournament'){
   const s=await schoolCommand(uid,{op:'read',school:a.school})
   const e=s.events.find(e=>e.id===a.event),round=e?.rounds.at(-1)||[]
   const index=round.findIndex(g=>g.a===s.me.kid||g.b===s.me.kid),g=round[index]
   require(s.me.role==='Oyuncu'&&e&&g&&e.online&&g.b,'Aktif masa bulunamadı.',404)
   const c=new Chess();for(const m of g.moves)c.move(m)
   const side=g.a===s.me.kid?'w':'b'
   return {id:g.id,title:e.name,index,round:e.rounds.length,side,fen:c.fen(),moves:g.moves,legalMoves:!g.result&&c.turn()===side?legalUci(c):[],result:g.result||'',replay:g.replays||0,previous:g.result,time:g.time,since:g.since,now:Date.now()}
  }
  if(a.op==='catalog'){
   const list=a.kind==='lesson'?lessons:puzzles
   const offset=Number.isSafeInteger(a.offset)?Math.max(0,a.offset):0
   return {total:list.length,items:list.slice(offset,offset+40).map(({id,title,rating})=>({id,title,rating}))}
  }
  return tx(async()=>{
   if(a.op==='start'||a.op==='startAssignment'){
    let assignment=null
    if(a.op==='startAssignment'){
     const s=await schoolCommand(uid,{op:'read',school:a.school})
     assignment=s.assignments.find(x=>x.id===a.assignment&&x.ids.includes(s.me.kid))
     require(s.me.role==='Oyuncu'&&assignment&&!s.attempts.some(x=>x.assignment===assignment.id&&x.ok),'Ödev bulunamadı veya tamamlandı.',403)
    }
    const t=tasks.get(assignment?.task||a.id);require(t,'Çalışma bulunamadı.',404)
    const row={attempt:randomUUID(),cursor:0,mistakes:0,done:0}
    await stmt('INSERT INTO native_study(account,task,attempt,cursor,mistakes,done) VALUES(?,?,?,?,?,?) ON CONFLICT(account) DO UPDATE SET task=excluded.task,attempt=excluded.attempt,cursor=0,mistakes=0,done=0').run(uid,t.id,row.attempt,0,0,0)
    await stmt('DELETE FROM native_assignment WHERE account=?').run(uid)
    if(assignment)await stmt('INSERT INTO native_assignment VALUES(?,?,?,?)').run(uid,row.attempt,a.school,assignment.id)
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
    const assignment=await stmt('SELECT * FROM native_assignment WHERE account=? AND attempt=?').get(uid,row.attempt)
    if(assignment)await schoolCommand(uid,{op:'answer',school:assignment.school,assignment:assignment.assignment,moves:t.line.filter((_,i)=>i%2===0)})
    for(const scope of ['personal',...(assignment?[assignment.school]:[])]){
     const p=await progress.read(uid,scope)
     let events=[];try{const old=JSON.parse(p.data['sk-events-v4']||'[]');if(Array.isArray(old))events=old}catch{}
     await progress.write(uid,scope,p.revision,{...p.data,'sk-events-v4':JSON.stringify([...events,{id:t.id,ts:Date.now(),clean:row.mistakes===0}].slice(-5000))})
    }
   }
   await stmt('UPDATE native_study SET cursor=?,mistakes=?,done=? WHERE account=?').run(row.cursor,row.mistakes,row.done,uid)
   return view(row,t,{correct})
  })
 }
}
