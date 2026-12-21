// Choose from the current curriculum band only. Recent distinct positions
// provide evidence; a repeated failed attempt cannot inflate topic weight.
export function personalPractice(attempts,bank,band,now=Date.now(),blocked=new Set()){
 const pool=bank.filter(p=>p.band===band&&!p.exam&&!blocked.has(p.id))
 const recent=new Map(),solved=new Set()
 for(const a of attempts){
  if(a.kind!=='real'||a.exam||a.band!==band||a.ts>now||!Number.isFinite(a.ts))continue
  if(a.ok)solved.add(a.id)
  if(a.ts<now-30*86400000)continue
  if(!recent.has(a.id)||recent.get(a.id).ts<=a.ts)recent.set(a.id,a)
 }
 const fresh=pool.filter(p=>!solved.has(p.id))
 const unseen=fresh.filter(p=>!recent.has(p.id))
 const candidates=unseen.length?unseen:fresh.length?fresh:pool
 const byGroup=new Map()
 for(const a of recent.values()){
  const r=byGroup.get(a.group)||{n:0,ok:0};r.n++;r.ok+=Number(a.ok===true);byGroup.set(a.group,r)
 }
 const weak=[...byGroup].filter(([g,r])=>r.n>=3&&r.ok/r.n<0.75&&candidates.some(p=>p.group===g))
  .sort((a,b)=>a[1].ok/a[1].n-b[1].ok/b[1].n||b[1].n-a[1].n||a[0].localeCompare(b[0]))[0]
 const focus=weak?candidates.filter(p=>p.group===weak[0]):candidates
 const ratings=pool.map(p=>p.rating).sort((a,b)=>a-b)
 const overall=[...recent.values()]
 const accuracy=overall.length>=3?overall.filter(a=>a.ok).length/overall.length:0.5
 const target=ratings[Math.floor(Math.max(0,ratings.length-1)*(accuracy<0.5?0.2:accuracy>=0.85?0.8:0.5))]
 const ranked=focus.slice().sort((a,b)=>Math.abs(a.rating-target)-Math.abs(b.rating-target)||a.id.localeCompare(b.id))
 return {puzzle:ranked[0]||null,topic:weak?.[0]||null,evidence:weak?.[1]||null}
}
