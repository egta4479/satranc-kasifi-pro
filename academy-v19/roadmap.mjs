// Guided path: no duplicate progress counter. Read the same real learning
// evidence used by the academy; older passed level exams remain valid.
import {curriculum} from './coach6-data.mjs'
import {readiness} from './coach6-store.mjs'
export const FOUNDATION=[
 ['At','moves-1','At, iki kare bir yönde ve bir kare yana ilerler. L şeklini çizer ve taşların üzerinden atlayabilir.'],
 ['Fil','moves-2','Fil çapraz ilerler; yolu açık olduğu sürece istediği kadar kare gidebilir.'],
 ['Kale','moves-3','Kale düz ilerler: yatay ya da dikey. Başka taşların üzerinden atlayamaz.'],
 ['Vezir','moves-4','Vezir hem düz hem çapraz ilerler. Yolu açık olduğu sürece istediği kadar kare gidebilir.'],
 ['Piyon','moves-5','Piyon düz ileri gider, rakip taşı bir kare çaprazından alır. İlk hamlesinde yolu açıksa iki kare ilerleyebilir.'],
 ['Şah','moves-6','Şah her yöne bir kare gidebilir, ancak rakibin tehdit ettiği kareye gidemez.'],
 ['Taş kazanma','capture','Rakibin taşını alabileceğin kareye git. Önce kendi taşının güvende olup olmadığını kontrol et.'],
 ['Şahı koruma','defend','Şahın tehdit altındaysa tehdidi kaldırmalısın: güvenli kareye kaç, saldıran taşı al veya araya taş koy.'],
 ['Piyon terfisi','promotion','Piyon son sıraya ulaşınca vezir, kale, fil veya at olur.'],
 ['Rok','castle','Şah ve kale daha önce oynamamışsa, aralarında taş yoksa ve şah tehdit altında değilse rok yapılabilir. Şah kale yönünde iki kare gider; tehdit edilen kareden geçemez veya orada duramaz.'],
 ['Geçerken alma','enpassant','Rakip piyon ilk hamlesinde iki kare gidip senin piyonunun yanında durursa, onu sanki bir kare gitmiş gibi yalnızca hemen sonraki hamlede alabilirsin.'],
 ['Tek hamlede mat','mate','Rakip şahı tehdit et. Rakibin tehdidi engelleyecek hiçbir yasal hamlesi kalmazsa mat olur.'],
 ['Patı önleme','stalemate','Şah tehdit altında değilken oyuncunun hiçbir yasal hamlesi yoksa oyun berabere biter. Kazanırken rakibine kaçış karesi bırakmayı unutma.']
].map(([label,id,concept])=>({label,id,concept,exact:id.startsWith('moves-'),href:'basics.html?'+(id.startsWith('moves-')?'puzzle=':'focus=')+id+'&road=1'}))
// Only wrap lesson targets that are part of the measured sequence. Free
// exercises and waiting-day activities stay in their ordinary modes.
export const guidedHref=href=>/^#(?:film|theory|guided|real|exam):.+$/.test(href)?'#step:'+href.slice(1):href
export const ROADMAP=[
 {title:'Tahtayla tanış',outcome:'Taşları doğru hareket ettir, şahını koru ve özel kuralları öğren.',practice:'Tahtayı kurmayı, kare adlarını ve taşları tanı. Her alıştırmayı yardım almadan yap.'},
 {title:'İlk maçımı oynuyorum',outcome:'Açılışta merkez, taş gelişimi ve şah güvenliğini sağla; tek hamlede matı bul.',films:[4,5,6,11,12],practice:'İlk gerçek maçını bilgisayara karşı süresiz oyna.',apply:'play.html?bot=1'},
 {title:'Taktikleri keşfediyorum',outcome:'Çatal, açmaz, şiş ve iki hamleli taktikleri gör.',films:[0,2,9,37,47,52],practice:'Her hamleden önce şah çekme, taş alma ve tehditleri kontrol et.',apply:'#real:band-1'},
 {title:'Savunuyor ve oyunu bitiriyorum',outcome:'Tehditleri durdur, geçer piyonu ilerlet ve temel oyun sonlarını kazan.',films:[72,77,79,81],practice:'Bir oyun sonunu sonuna kadar oyna.',apply:'#finals'},
 {title:'Birkaç hamle sonrasını hesaplıyorum',outcome:'Aday hamleleri, ara hamleyi, fedayı ve rakibin en güçlü cevabını hesapla.',films:[57,62,67,82,87,92],practice:'Hamleyi yapmadan önce kafanda iki farklı devamı hesapla.',apply:'#think'},
 {title:'Plan kuruyor ve açılışımı seçiyorum',outcome:'Piyon yapısı, zayıf kareler, taş etkinliği ve kişisel açılış repertuvarı üzerinde çalış.',films:[18,24,26,97,101],practice:'Açılışın ardından hangi planı oynayacağını açıklamaya çalış.',apply:'#repertoire'},
 {title:'Turnuvaya hazırlanıyorum',outcome:'Karma konumları çöz, zamanını yönet ve kendi maç hatalarını analiz et.',films:[94,96,98,100,102],practice:'Süreli maçlar oyna; ardından kritik hatalarını yeniden çöz.',apply:'#camp'}
]
export const REPEAT_MS=86400000
export function foundationProgress(state,events=[]){
 // An existing successful level exam is recognized, so upgrades don't reset the journey.
 events=Array.isArray(events)?events:[]
 const recognized=state.exams.some(x=>x.band===0&&x.passed===true)
 const solved=FOUNDATION.map(task=>({...task,done:events.some(e=>e?.clean===true&&(task.exact?e.id===task.id:e.cat===task.id))}))
 return {recognized,solved,done:recognized||solved.every(t=>t.done),count:solved.filter(t=>t.done).length}
}
export function repeatTargets(state,band,now=Date.now(),available=null){
 const first=new Map(),remembered=new Set()
 for(const a of state.attempts.filter(a=>a.kind==='real'&&!a.exam&&a.ok===true&&a.band===band&&Number.isFinite(a.ts)&&a.ts<=now).sort((a,b)=>a.ts-b.ts)){
  if(!first.has(a.id))first.set(a.id,a.ts)
  else if(a.ts-first.get(a.id)>=REPEAT_MS)remembered.add(a.id)
 }
 const remaining=[...first].filter(([id])=>!remembered.has(id)&&(!available||available.has(id))).map(([id,ts])=>({id,at:ts+REPEAT_MS}))
 return {ready:remaining.filter(x=>x.at<=now),next:remaining.find(x=>x.at>now)||null}
}
export function learningPath(state,events=[],now=Date.now(),available=null){
 const base=foundationProgress(state,events)
 const stages=[{...ROADMAP[0],complete:base.done,foundation:base},...curriculum.map((c,i)=>{
  const r=readiness(state,c),lessons=ROADMAP[i+1].films.map(id=>({id,done:state.attempts.some(a=>a.kind==='film'&&a.id===String(id)&&!a.exam&&a.ok===true)}))
  return {...ROADMAP[i+1],course:c,complete:r.passed,status:r,lessons,repeat:repeatTargets(state,c.id,now,available)}
 })]
 let contiguous=true
 for(const stage of stages){
  stage.state=contiguous?(stage.complete?'complete':'current'):'later'
  if(!stage.complete)contiguous=false
 }
 const index=stages.findIndex(s=>s.state==='current'),stage=stages[index]
 let next
 if(!stage)next={title:'Yolunu tamamladın!',label:'Turnuva hazırlığını sürdür',href:'#camp',detail:'Öğrenmeye, maçlarını analiz etmeye ve tekrar yapmaya devam et.'}
 else if(index===0){
  const t=base.solved.find(x=>!x.done)
  next={title:t.label+' '+(t.exact?'nasıl hareket eder?':'· Temel kural'),label:base.count===0?'İlk derse başla':'Sıradaki derse başla',href:t.href,detail:t.concept,part:base.count+1,total:FOUNDATION.length}
 }else{
  const {course:c,status:r,lessons,repeat}=stage
  const l=lessons.find(x=>!x.done)
  if(l)next={title:'Sıradaki sesli ders',label:'Dersi aç',href:'#film:'+l.id,film:l.id,detail:'Dersi izle, ardından “Şimdi ben oynayayım” ile yardım almadan tamamla.'}
  else if(!r.theory)next={title:'Bilgini ölç',label:'Teori testini çöz',href:'#theory:'+c.id,detail:'3 sorunun en az 2’sini doğru cevapla.'}
  else if(r.correct<c.min)next={title:'Tahtada uygula',label:'Seviyeme uygun bulmaca çöz',href:'#guided:'+c.id,detail:(c.min-r.correct)+' farklı konumu daha hatasız ve yardımsız çöz.'}
  else if(r.remembered<2){
   next=repeat.ready.length?{title:'Hatırlama antrenmanı',label:'Önceki konumu yeniden çöz',href:'#real:'+repeat.ready[0].id,detail:'En az 24 saat geçmiş iki farklı konumu yardımsız çöz.'}
    :{title:'Biraz zaman geçmesi gerekiyor',label:'Serbest uygulama yap',href:stage.apply,detail:'En az 24 saat sonra iki eski konumu yeniden çöz. Bu sırada yeni çalışmalar yapabilirsin.',at:repeat.next?.at}
  }else next={title:'Seviye sınavına hazırsın',label:'Sınava başla',href:'#exam:'+c.id,detail:'5 ayrı sınav konumunun en az 4’ünü doğru çöz.'}
 }
 return {stages,index,stage,next:{...next,guidedHref:guidedHref(next.href)},complete:index===-1,completed:index===-1?stages.length:index}
}
