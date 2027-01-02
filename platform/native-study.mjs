import {randomUUID} from 'node:crypto'
import {Chess} from '../lib/chess.mjs'
import {library,tasks} from './tasks.mjs'
import {libraryLeaves} from '../academy-v19/library-index.mjs'
import {access,isPlayerMode} from './access.mjs'
import {ProError} from './progress-pro.mjs'
import {stockfishMove} from './native-stockfish.mjs'
import {chapters} from '../academy-v19/insight11.mjs'
import {tablebaseCases} from '../academy-v19/tablebase-v6.mjs'
import {extraFinals} from '../academy-v19/finals9.mjs'
const finals=[...tablebaseCases,...extraFinals]
const seas=['Zümrüt Denizi','Mercan Denizi','Kehribar Denizi','Gök Denizi','Gece Denizi','Kutup Denizi']
function questData(p){try{const q=JSON.parse(p.data['sk-quest11']||'{}');return q&&typeof q==='object'&&!Array.isArray(q)?q:{}}catch{return {}}}
const unlocked=(q,i)=>chapters.slice(0,i).every((_,n)=>q['boss'+n]===true)
function chapter(i){return Number.isInteger(i)&&i>=0&&i<chapters.length?chapters[i]:null}
async function markQuest(progress,uid,key){const p=await progress.read(uid,'personal');const q=questData(p);q[key]=true;await progress.write(uid,'personal',p.revision,{...p.data,'sk-quest11':JSON.stringify(q)})}

// Same topic order as the web lesson library, starting with basic rules.
const lessons=libraryLeaves().filter(x=>x.type==='film').map(x=>({...tasks.get('film-'+x.film),topic:x.trail.join(' · ')}))
const readJSON=(data,key,fallback)=>{try{return JSON.parse(data[key]||'null')??fallback}catch{return fallback}}
function historyOf(data){
 const events=readJSON(data,'sk-events-v4',[]),coach=readJSON(data,'sk-coach6-v1',{})
 return [...(Array.isArray(events)?events.filter(x=>x&&tasks.has(x.id)&&typeof x.clean==='boolean'):[]),
 ...(Array.isArray(coach?.attempts)?coach.attempts.filter(x=>x?.kind==='film'&&!x.exam&&tasks.has('film-'+x.id)&&typeof x.ok==='boolean').map(x=>({id:'film-'+x.id,clean:x.ok,ts:x.ts})):[])].sort((a,b)=>a.ts-b.ts)
}
function completionOf(data,history=historyOf(data)){
 const done=new Map(),stored=readJSON(data,'sk-native-study-done-v1',{})
 for(const [id,level] of Object.entries(stored||{}))if(tasks.has(id)&&[1,2].includes(level))done.set(id,level)
 for(const x of history)done.set(x.id,Math.max(done.get(x.id)||0,x.clean?2:1))
 return done
}
function itemView(t,done,active){
 const level=done.get(t.id)||0
 return {id:t.id,title:t.title,rating:t.rating,topic:t.topic,completed:level>0,mastered:level===2,inProgress:active?.task===t.id&&!active.done,number:(t.id.startsWith('film-')?lessons:puzzles).findIndex(x=>x.id===t.id)+1}
}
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
 const seq=t.id.startsWith('film-')?lessons:puzzles,i=seq.findIndex(x=>x.id===t.id),next=seq[i+1]
 return {attempt:row.attempt,id:t.id,title:t.title,cursor:row.cursor,total:t.line.length,done,mistakes:row.mistakes,fen:c.fen(),side:position(t,0).turn(),legalMoves:done?[]:legalUci(c),instruction:t.steps?.[row.cursor]||(done?'Çalışma tamamlandı.':'En iyi hamleyi bul.'),number:i+1,count:seq.length,topic:seq[i]?.topic,assignment:Boolean(row.assignment),next:!row.assignment&&done&&i>=0&&next?{id:next.id,title:next.title}:null,...extra}
}
export async function createNativeStudy(db,progress,schoolCommand){
 const {stmt,tx,postgres}=db
 await db.exec('CREATE TABLE IF NOT EXISTS native_study(account TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,task TEXT NOT NULL,attempt TEXT NOT NULL,cursor INTEGER NOT NULL,mistakes INTEGER NOT NULL,done INTEGER NOT NULL)')
 await db.exec('CREATE TABLE IF NOT EXISTS native_assignment(account TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,attempt TEXT NOT NULL,school TEXT NOT NULL,assignment TEXT NOT NULL)')
 await db.exec('CREATE TABLE IF NOT EXISTS native_boss(account TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,attempt TEXT NOT NULL,island INTEGER NOT NULL,moves TEXT NOT NULL,done INTEGER NOT NULL)')
 return async (uid,a)=>{
  require(isPlayerMode((await access(db,uid)).mode),'Bu bölüm öğrenci hesaplarına aittir.',403)
  if(a.op==='adventure'){
   const q=questData(await progress.read(uid,'personal'))
   return {islands:chapters.map((c,i)=>({index:i,name:c[0],topic:c[1],character:c[2],icon:c[3],sea:seas[Math.floor(i/6)],hint:c[7],unlocked:unlocked(q,i),done:q['boss'+i]===true,missions:[c[4],c[5]].map(id=>({id:'p-'+id,done:q[id]===true}))}))}
  }
  if(a.op==='bossStart'||a.op==='bossMove'){
   return tx(async()=>{
    const q=questData(await progress.read(uid,'personal')),c=chapter(a.island)
    require(c&&unlocked(q,a.island)&&q[c[4]]===true&&q[c[5]]===true,'Önce iki ada görevini tamamla.',403)
    const t=finals.find(t=>t.id===c[6]),initial=t?.fen||c[6],side=new Chess(initial).turn()
    let row
    if(a.op==='bossStart'){
     row={attempt:randomUUID(),moves:'[]',done:0}
     await stmt('INSERT INTO native_boss VALUES(?,?,?,?,?) ON CONFLICT(account) DO UPDATE SET attempt=excluded.attempt,island=excluded.island,moves=excluded.moves,done=0').run(uid,row.attempt,a.island,row.moves,0)
    }else{
     row=await stmt('SELECT * FROM native_boss WHERE account=?'+(postgres?' FOR UPDATE':'')).get(uid)
     require(row&&row.attempt===a.attempt&&row.island===a.island&&!row.done,'Karşılaşma değişti.',409)
    }
    const moves=JSON.parse(row.moves),g=new Chess(initial);for(const u of moves)move(g,u)
    if(a.op==='bossMove'){
     require(moves.length===a.ply&&moves.length<300&&g.turn()===side&&legalUci(g).includes(a.move),'Geçersiz hamle.')
     move(g,a.move);moves.push(a.move)
     if(!g.isGameOver()){const u=await stockfishMove(g.fen(),Math.min(20,Math.floor(a.island/2)),200);move(g,u);moves.push(u)}
    }
    const done=g.isGameOver()||moves.length>=300,win=g.isCheckmate()&&g.turn()!==side,draw=g.isDraw(),success=done&&(win||draw&&t?.category==='draw')
    if(success)await markQuest(progress,uid,'boss'+a.island)
    await stmt('UPDATE native_boss SET moves=?,done=? WHERE account=?').run(JSON.stringify(moves),Number(done),uid)
    return {attempt:row.attempt,island:a.island,title:c[0],character:c[2],hint:c[7],side,fen:g.fen(),moves,legalMoves:done?[]:legalUci(g),done,success}
   })
  }
  if(a.op==='recommend'){
   const p=await progress.read(uid,'personal')
   const history=historyOf(p.data),done=completionOf(p.data,history)
   const last=new Map(history.map(x=>[x.id,x]))
   const now=Date.now(), intervals=[1,3,7,14,30], review=lessons.find(t=>last.has(t.id)&&(!last.get(t.id).clean||now-last.get(t.id).ts>=intervals[Math.min(4,Math.max(0,history.filter(x=>x.id===t.id&&x.clean).length-1))]*86400000))
   const next=lessons.find(t=>!done.has(t.id))
   const recent=history.slice(-20),accuracy=recent.length?recent.filter(x=>x.clean).length/recent.length:0
   const rating=800+Math.floor(accuracy*1000), puzzle=puzzles.find(t=>t.rating>=rating&&!done.has(t.id))||puzzles[0]
   const active=await stmt('SELECT n.* FROM native_study n LEFT JOIN native_assignment a ON n.account=a.account WHERE n.account=? AND a.account IS NULL AND n.done=0').get(uid)
   const activeLesson=active&&lessons.find(t=>t.id===active.task)
   return {items:[...(activeLesson?[{...itemView(activeLesson,done,active),reason:'Kaldığın ders'}]:next?[{...itemView(next,done,active),reason:'Sıradaki ders'}]:[]),...(review&&review.id!==activeLesson?.id?[{...itemView(review,done,active),reason:'Tekrar zamanı'}]:[]),{...itemView(puzzle,done,active),reason:'Sana uygun bulmaca'}],completed:lessons.filter(t=>done.has(t.id)).length,mastered:lessons.filter(t=>done.get(t.id)===2).length,total:lessons.length}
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
     const difficulty={easy:0,medium:5,advanced:12,expert:20}
     const u=await stockfishMove(c.fen(),difficulty[a.level]??5,a.level==='expert'?600:220)
     move(c,u);moves.push(u)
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
   const done=completionOf((await progress.read(uid,'personal')).data)
   const active=await stmt('SELECT n.* FROM native_study n LEFT JOIN native_assignment a ON n.account=a.account WHERE n.account=? AND a.account IS NULL AND n.done=0').get(uid)
   return {total:list.length,completed:list.filter(t=>done.has(t.id)).length,mastered:list.filter(t=>done.get(t.id)===2).length,items:list.slice(offset,offset+40).map(t=>itemView(t,done,active))}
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
    if(!assignment&&a.resume===true){
     const current=await stmt('SELECT n.* FROM native_study n LEFT JOIN native_assignment a ON n.account=a.account WHERE n.account=? AND a.account IS NULL AND n.done=0').get(uid)
     if(current?.task===t.id)return view(current,t)
    }
    const row={attempt:randomUUID(),cursor:0,mistakes:0,done:0,assignment:Boolean(assignment)}
    await stmt('INSERT INTO native_study(account,task,attempt,cursor,mistakes,done) VALUES(?,?,?,?,?,?) ON CONFLICT(account) DO UPDATE SET task=excluded.task,attempt=excluded.attempt,cursor=0,mistakes=0,done=0').run(uid,t.id,row.attempt,0,0,0)
    await stmt('DELETE FROM native_assignment WHERE account=?').run(uid)
    if(assignment)await stmt('INSERT INTO native_assignment VALUES(?,?,?,?)').run(uid,row.attempt,a.school,assignment.id)
    return view(row,t)
   }
   const row=await stmt('SELECT * FROM native_study WHERE account=?'+(postgres?' FOR UPDATE':'')).get(uid)
   require(row&&row.attempt===a.attempt,'Çalışma değişti. Yeniden açın.',409)
   const t=tasks.get(row.task)
   const assignment=await stmt('SELECT * FROM native_assignment WHERE account=? AND attempt=?').get(uid,row.attempt)
   row.assignment=Boolean(assignment)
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
    if(assignment)await schoolCommand(uid,{op:'answer',school:assignment.school,assignment:assignment.assignment,moves:t.line.filter((_,i)=>i%2===0)})
    const q=questData(await progress.read(uid,'personal'))
    const island=chapters.findIndex((c,i)=>unlocked(q,i)&&[c[4],c[5]].includes(t.id.slice(2)))
    if(t.id.startsWith('p-')&&island>=0)await markQuest(progress,uid,t.id.slice(2))
    for(const scope of ['personal',...(assignment?[assignment.school]:[])]){
     const p=await progress.read(uid,scope)
     const data={...p.data},clean=row.mistakes===0,ts=Date.now(),done=completionOf(data)
     done.set(t.id,Math.max(done.get(t.id)||0,clean?2:1))
     data['sk-native-study-done-v1']=JSON.stringify(Object.fromEntries(done))
     if(t.id.startsWith('film-')){
      // Write the same record shape as the web lesson player, without double-counting in reports.
      const raw=readJSON(data,'sk-coach6-v1',{}),coach=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{}
      const id=t.id.slice(5)
      data['sk-coach6-v1']=JSON.stringify({...coach,version:1,attempts:[...(Array.isArray(coach.attempts)?coach.attempts:[]),{id,id2:row.attempt,kind:'film',group:'film',ts,ok:clean,sec:0,exam:false}].slice(-5000)})
      const rawReview=readJSON(data,'sk-srs-v5',{}),reviews=rawReview&&typeof rawReview==='object'&&!Array.isArray(rawReview)?rawReview:{},key='film:'+id,old=reviews[key]||{},day=86400000
      if(clean&&old.ok&&old.due>ts)reviews[key]={...old,attempts:(old.attempts||0)+1}
      else{
       const streak=clean?Math.min(6,(old.streak||0)+1):0,origin=clean?(old.ok?old.origin||old.last||ts:ts):null
       reviews[key]={type:'film',id,label:t.title,streak,lapses:(old.lapses||0)+(clean?0:1),attempts:(old.attempts||0)+1,last:ts,origin,due:clean?Math.max(ts+day,origin+[1,3,7,14,30,60][streak-1]*day):ts+600000,ok:clean}
      }
      data['sk-srs-v5']=JSON.stringify(reviews)
     }else{
      const events=readJSON(data,'sk-events-v4',[])
      data['sk-events-v4']=JSON.stringify([...(Array.isArray(events)?events:[]),{id:t.id,ts,clean}].slice(-5000))
     }
     await progress.write(uid,scope,p.revision,data)
    }
   }
   await stmt('UPDATE native_study SET cursor=?,mistakes=?,done=? WHERE account=?').run(row.cursor,row.mistakes,row.done,uid)
   return view(row,t,{correct})
  })
 }
}
