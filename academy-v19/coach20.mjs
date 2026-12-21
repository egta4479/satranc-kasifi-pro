// Advisory coach: never modifies the verified curriculum/exam evidence.
// All recommendations are derived from the existing account/school scope.
import {ROADMAP,guidedHref} from './roadmap.mjs'
import {bandNames,groups} from './coach6-data.mjs'
import {personalPractice} from './personal-practice.mjs'
export const DAY=86400000
export const styles={
 short:{label:'5–7 yaş · Kısa anlatım',minutes:10,instruction:'Önce taşına dokun. Sonra hedef kareyi seç.'},
 standard:{label:'8–10 yaş · Adım adım',minutes:15,instruction:'Rakibin tehdidine bak, sonra hamleni seç.'},
 guided:{label:'11–14 yaş · Açıklamalı',minutes:20,instruction:'En az iki aday hamle düşün, rakibin cevabını karşılaştır.'},
 detailed:{label:'15+ yaş · Ayrıntılı',minutes:25,instruction:'Aday hamleleri, rakibin en güçlü savunmasını ve sonucu hesapla.'}
}
export const styleFor=x=>styles[Object.hasOwn(styles,x)?x:'standard']
export function placementPool(bank,attempts,band,blocked=new Set(),seed=0){
 const known=new Set(attempts.map(x=>x.id))
 const pool=bank.filter(p=>p.band===band&&!p.exam&&!blocked.has(p.id)&&!known.has(p.id))
 const sorted=pool.slice().sort((a,b)=>a.rating-b.rating||a.id.localeCompare(b.id))
 // spread the sample over three parts of the band, preferring different topics
 const selected=[]
 for(let i=0;i<3;i++){
  const segment=sorted.slice(Math.floor(i*sorted.length/3),Math.floor((i+1)*sorted.length/3))
  const diverse=segment.filter(p=>!selected.some(x=>x.group===p.group)),options=diverse.length?diverse:segment
  if(options.length)selected.push(options[Math.abs(seed+i*17)%options.length])
 }
 return selected
}
export function placementDecision(band,answers){
 if(!Number.isInteger(band)||band<0||band>5||answers.length!==3||answers.some(x=>typeof x!=='boolean'))throw Error('Ölçüm tamamlanmadı.')
 const passed=answers.filter(Boolean).length>=2
 return {next:passed&&band<5?band+1:null,band:band===0&&!passed?-1:band,passed}
}
export function validPlacement(p){
 return !!p&&Number.isInteger(p.band)&&p.band>=-1&&p.band<=5&&p.mode==='practice'&&Number.isFinite(p.ts)
}
const localDate=t=>new Date(t).toDateString()
const task=(title,label,href,detail,kind)=>({title,label,href,detail,kind,guidedHref:guidedHref(href)})
export function coachPlan({path,state,bank,blocked=new Set(),placement=null,due=[],now=Date.now()}){
 const officialBand=path.stage?.course?.id??(path.complete?5:-1)
 const placementBand=validPlacement(placement)?placement.band:-1
 const band=Math.max(officialBand,placementBand)
 const fast=placementBand>officialBand
 const recent=state.attempts.filter(a=>!a.exam&&a.ts<=now&&localDate(a.ts)===localDate(now))
 const lastById=new Map()
 for(const a of state.attempts.filter(a=>a.kind==='error'&&a.ts<=now).sort((a,b)=>a.ts-b.ts))lastById.set(a.id,a)
 const error=state.errors.filter(e=>!e.demo&&e.depth>=6&&e.ts<=now&&now-e.ts<=30*DAY&&!lastById.get(e.id)?.ok).sort((a,b)=>b.ts-a.ts)[0]
 const reviewedToday=recent.some(a=>['error','real','film','tablebase','opening','deviation'].includes(a.kind))
 // A single remediation can take priority before the next curriculum action;
 // a failed attempt doesn't trap the learner in a remediation loop.
 if(band>=0&&!reviewedToday&&path.next.href?.startsWith('#exam:')!==true){
  if(error)return {band,fast,next:task('Kendi maçından öğren','Hata kartını çöz','#errors:'+error.id,'Motorun maçında belirlediği bir konumu yeniden düşün.','error')}
  const r=due.find(x=>x&&typeof x.href==='string'&&/^#(real|errors|finals|film|deviation|repertoire):[\w.-]+$/.test(x.href))
  if(r)return {band,fast,next:task('Öğrendiğini hatırla','Tekrarı çöz',r.href,'Vakti gelen bir konumu yeniden çalış.','review')}
 }
 if(fast){
  const stage=path.stages[band+1]
  const lesson=stage.lessons.find(l=>!l.done)
  const next=lesson?{...task('Seviyene uygun sesli ders','Dersi aç','#film:'+lesson.id,'Seviye tespitine göre önerilen çalışma.','lesson'),film:lesson.id}
   :!stage.status.theory?task('Bilgini kontrol et','Teori testini çöz','#theory:'+band,'Seçili çalışma düzeyinin kurallarını hatırla.','theory')
   :task('Seviyene uygun alıştırma','Bulmaca çöz','#guided:'+band,'Farklı konumları çözerek bu düzeyde deneyim kazan.','practice')
  return {band,fast,next}
 }
 return {band,fast,next:path.next}
}
export function coachPuzzle(state,bank,band,now,blocked){
 // Reuse the normal adaptive difficulty selector, but a recent unresolved
 // engine-confirmed game mistake may provide a topic if puzzle evidence is sparse.
 const choice=personalPractice(state.attempts,bank,band,now,blocked)
 if(choice.topic)return choice
 const targets={'Kaçırılan mat':'mate','Mat savunması':'defense','Taş güvenliği':'tactic','Taktik fırsatı':'tactic','Hesaplama ve karar':'mixed'}
 const solved=new Set(state.attempts.filter(a=>a.kind==='real'&&a.ok&&!a.exam).map(a=>a.id))
 const fixed=new Set(state.attempts.filter(a=>a.kind==='error'&&a.ok&&!a.exam).map(a=>a.id))
 const error=state.errors.filter(e=>!e.demo&&e.depth>=6&&!fixed.has(e.id)&&e.ts<=now&&now-e.ts<=30*DAY&&Object.hasOwn(targets,e.theme)).sort((a,b)=>b.ts-a.ts)[0]
 if(!error)return choice
 const topic=targets[error.theme],pool=bank.filter(p=>p.band===band&&p.group===topic&&!p.exam&&!blocked.has(p.id)&&!solved.has(p.id))
 if(!pool.length)return choice
 return {puzzle:pool.sort((a,b)=>Math.abs(a.rating-(choice.puzzle?.rating??a.rating))-Math.abs(b.rating-(choice.puzzle?.rating??b.rating))||a.id.localeCompare(b.id))[0],topic,source:'match'}
}
