// Recommendations use only server-verified attempts from the selected school.
export function teacherPlan(s,library,group=''){
 const kids=new Set(s.kids.filter(k=>!group||k.group===group).map(k=>k.id))
 if(!kids.size)return {ids:[],reason:'Bu sınıfta öğrenci yok.'}
 const byId=new Map(library.map(p=>[p.id,p])), latest=new Map()
 for(const a of s.attempts||[]){
  if(!kids.has(a.kid)||!byId.has(a.task))continue
  const k=a.kid+':'+a.task
  if(!latest.has(k)||latest.get(k).stamp<a.stamp)latest.set(k,a)
 }
 const evidence=new Map()
 for(const a of latest.values()){
  const p=byId.get(a.task)
  if(!p.group||p.exam)continue
  const g=evidence.get(p.group)||{n:0,ok:0,ratings:[]}
  g.n++;g.ok+=Number(a.ok===true);if(Number.isFinite(p.rating))g.ratings.push(p.rating)
  evidence.set(p.group,g)
 }
 const weak=[...evidence].filter(([,g])=>g.n>=3&&g.ok/g.n<0.75).sort((a,b)=>a[1].ok/a[1].n-b[1].ok/b[1].n||b[1].n-a[1].n)[0]
 const finished=new Set((s.attempts||[]).filter(a=>a.assignment&&a.ok).map(a=>a.assignment+':'+a.kid))
 const active=new Set((s.assignments||[]).filter(j=>j.ids.some(id=>kids.has(id)&&!finished.has(j.id+':'+id))).map(j=>j.task))
 const known=new Set([...latest.values()].map(a=>a.task)),topic=weak?.[0]||'mate'
 const ratings=weak?.[1].ratings.slice().sort((a,b)=>a-b)||[]
 const target=ratings[Math.floor(ratings.length/2)]||900
 const lessonId=({mate:'film-11',tactic:'film-0',defense:'film-6',endgame:'film-72',quiet:'film-57',attack:'film-9',mixed:'film-4'})[topic]||'film-4'
 const candidates=library.filter(p=>!p.exam&&!active.has(p.id)&&!known.has(p.id)&&p.group===topic&&Number.isFinite(p.rating)).sort((a,b)=>Math.abs(a.rating-target)-Math.abs(b.rating-target)||a.id.localeCompare(b.id))
 const ids=[...(!active.has(lessonId)&&byId.has(lessonId)?[lessonId]:[]),...candidates.slice(0,2).map(p=>p.id)]
 return {ids,topic,reason:weak?'Sınıfın farklı çalışma sonuçlarında destek gerektiren konu seçildi.':'Yeterli farklı deneme yok; başlangıç çalışması önerildi.'}
}
export function parentSummary(summary,labels={}){
 const week=summary.periods?.find(p=>p.days===7)
 const weak=(summary.topics||[]).filter(t=>t.attempts>=3&&t.correct/t.attempts<0.75).sort((a,b)=>a.correct/a.attempts-b.correct/b.attempts)[0]
 return {days:week?.activeDays??0,attempts:week?.attempts??0,accuracy:week?.accuracy??null,
   note:weak&&Object.hasOwn(labels,weak.topic)?labels[weak.topic]+' konusunda ek alıştırma faydalı olabilir.':week?.attempts?'Düzenli çalışmayı sürdürmesini destekleyin.':'Bu hafta okul eğitim alanına henüz çalışma kaydı yapılmadı.'}
}
