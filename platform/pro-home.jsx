import {PlatformChatReports} from './communication.jsx'
import {ContentReview,Subscription,PilotStudy} from './quality22.jsx'
import {parentSummary} from '../lib/teacher-plan.mjs'
import {BoardAppearance} from './board-access.jsx'
import {useState,useEffect} from 'react'
import {BookOpen, GraduationCap, Trophy, Brain, Target, ChartNoAxesCombined, Clock, ArrowRight, School, LogOut, UserRound, Volume2, Compass} from 'lucide-react'
import {Recovery,Account} from './tools.jsx'
import {studyHref} from './shell.mjs'
export const trainingURL = studyHref
async function post(path,data) {
  const res=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
  const value=await res.json()
  if(!res.ok)throw Error(value.error||'İşlem tamamlanamadı.')
  return value
}
function Tile({icon:Icon,title,description,href,action,tone='mint'}) {
  const body=<><span className={'pro-icon '+tone}><Icon/></span><span className="pro-tile-copy"><strong>{title}</strong><small>{description}</small></span><ArrowRight className="pro-tile-arrow"/></>
  return href?<a className="pro-tile" href={href}>{body}</a>:<button className="pro-tile" onClick={action}>{body}</button>
}
const topicLabels={basic:'Temel kurallar',mate:'Mat',tactic:'Taktik',attack:'Saldırı',defense:'Savunma',quiet:'Ara hamle',mixed:'Hesaplama',opening:'Açılış',endgame:'Oyun sonu',tablebase:'Kesin finaller',fork:'Çatal',pin:'Açmaz',film:'Sesli dersler'}
const empty={attempts:0,weekly:0,accuracy:null,levels:0}
export function ProHome({logged,accountMode,canCreate,operator,openSchool,openPlay,joinSchool,createSchool,exit,initialSettings=false}) {
  const [summary,S]=useState(null),[schools,L]=useState([]),[err,E]=useState(''),settings=initialSettings,[admin,A]=useState(false)
  const scope=logged?'personal':'guest'
  useEffect(()=>{
    if(!logged)return
    let active=true
    Promise.all([post('/api/pro/report',{scope:'personal'}),post('/api/school',{op:'list'})]).then(([a,b])=>{
      if(active){S(a.summary);L(b.list)}
    }).catch(e=>active&&E(e.message))
    return()=>{active=false}
  },[logged])
  const stats=summary||empty
  const student=!logged||!['staff','parent'].includes(accountMode)
  const parent=accountMode==='parent'
  if(settings&&logged)return <div className="pro-shell role-home"><main className="pro-content">
    <h1>Ayarlar</h1><p>Hesap güvenliği ve üyelik.</p><section className="pro-account"><h2>Tahta görünümü</h2><BoardAppearance/><button onClick={()=>window.kasifPieceThemes?.open()}>Taş temasını seç</button></section><section className="pro-account"><Recovery/><Account/></section>
    {student&&<a className="link" href={trainingURL(scope,'settings')}>Çalışma ayarlarına dön <ArrowRight/></a>}
    <button onClick={exit}><LogOut/> Çıkış yap</button></main></div>
  // Signed-in learners never render institutional panels, action buttons, or empty-school demos.
  if(student||parent)return <div className="pro-shell role-home">
    <header className="pro-header"><span className="pro-workspace-label">{parent?'Veli hesabı':logged?'Öğrenci hesabı':'Misafir'}</span><div className="pro-header-actions"><button onClick={exit}><LogOut/><span>{logged?'Çıkış yap':'Giriş yap'}</span></button></div></header>
    <main className="pro-content">
      <div className="pro-heading"><div><h1>{parent?'Çocuğumun satranç gelişimi':'Satranç Kaşifi Pro'}</h1><p>{parent?'Bağlı öğrencinin derslerini, gelişimini ve turnuvalarını izle.':'Öğren, geliş ve satranç oyna.'}</p></div><span className="pro-heading-tag"><UserRound/>{parent?'Veli':logged?'Öğrenci':'Misafir'}</span></div>
      {err&&<p role="alert">{err}</p>}{settings&&logged&&<section className="pro-account"><h2>Hesabım</h2><Recovery/><Account/></section>}
      {student&&<><section className="student-start"><div><h2>Satranç öğren</h2><p>İlk dersten başlayarak adım adım ilerle. Daha önce çalıştıysan kaldığın yerden devam et.</p><a className="student-start-link" href={trainingURL(scope,'learn')}>Eğitime başla / devam et <ArrowRight/></a></div><GraduationCap aria-hidden="true"/></section>{logged&&schools.some(s=>s.role==='Oyuncu')&&<a className="role-homework-shortcut" href={trainingURL(scope,'learn:odevler')}><BookOpen aria-hidden="true"/> Öğretmenimin ödevleri <ArrowRight aria-hidden="true"/></a>}
      <div className="role-primary-grid role-secondary-grid"><button className="role-action role-play" onClick={openPlay}><Trophy/><strong>Maç yap</strong><small>Arkadaşınla veya bilgisayarla</small><ArrowRight/></button><a className="role-action role-tactics" href={trainingURL(scope,'library')}><BookOpen/><strong>Ders kütüphanesi</strong><small>Serbest çalışma ve bulmacalar</small><ArrowRight/></a></div>
      <section className="pro-progress-card"><div className="line"><h2>Gelişimim</h2><a className="link" href={trainingURL(scope,'skills')}>Gelişimimi gör <ArrowRight/></a></div><div className="pro-metrics role-metrics"><div><b>{logged&&summary?stats.attempts:'—'}</b><small>Deneme</small></div><div><b>{logged&&summary?stats.weekly:'—'}</b><small>Son 7 gün</small></div><div><b>{logged&&summary&&stats.accuracy!==null?'%'+stats.accuracy:'—'}</b><small>Yardımsız başarı</small></div><div><b>{logged&&summary?stats.levels+'/6':'—'}</b><small>Geçilen seviye</small></div></div></section></>}
      {logged&&<section><div className="line"><h2>{parent?'Bağlı öğrencilerim':'Okulum ve sınıfım'}</h2><button onClick={joinSchool}><School/> {parent?'Veli daveti gir':'Okul koduyla katıl'}</button></div>{schools.length?<div className="pro-school-list">{schools.filter(x=>parent?x.role==='Veli':x.role==='Oyuncu').map(s=><Tile key={s.id} icon={GraduationCap} title={s.name} description={parent?'Çocuğumun gelişimi ve ödevleri':'Ödevlerim · Turnuvalarım · Sınıfım'} action={()=>openSchool(s.id)}/>)}</div>:<p>{parent?'Çocuğunun veli davetiyle bağlantı kur.':'Öğretmeninin verdiği davet kodun varsa sınıfına katılabilirsin.'}</p>}</section>}
      {parent&&<section><h2>Güvenli oyun izinleri</h2><p>Bağlı çocuğunun maç, yazışma, sesli mesaj ve görüşme izinlerini yönet.</p><button className="primary" onClick={openPlay}>Oyun güvenliği <ArrowRight/></button></section>}
    </main></div>
  return <div className="pro-shell">
    <header className="pro-header"><span className="pro-workspace-label">Okul çalışma alanı</span>
      <div className="pro-header-actions">{operator&&<button onClick={()=>A(!admin)} aria-expanded={admin}><School/><span>Platform</span></button>}<button onClick={exit}><LogOut/><span>{logged?'Çıkış yap':'Giriş yap'}</span></button></div>
    </header>
    <main className="pro-content">
      <div className="pro-heading"><div><span className="pro-overline">KURUM ÇALIŞMA ALANI</span><h1>Okul ve kulüp panelin</h1><p>Okulunu seçerek öğrencilerini, sınıflarını, ödevlerini ve turnuvalarını yönet.</p></div><div className="pro-heading-tag"><UserRound/>{logged?'Üye hesabı':'Misafir'}</div></div>
      {err&&<p role="alert">{err}</p>}
      {admin&&operator&&<><OperatorPanel/><PlatformChatReports/><Subscription operator/><ContentReview/></>}
      {settings&&logged&&<section className="pro-account"><h2>Hesap güvenliği</h2><Recovery/><Account/></section>}
      {logged&&schools.length>0&&<section className="pro-school-block"><div><span className="pro-section-icon"><School/></span><h2>Okullarım ve kulüplerim</h2></div><div className="pro-school-list">{schools.map(s=><Tile key={s.id} icon={GraduationCap} title={s.name} description={s.role==='Oyuncu'?'Öğrenci · Ödev ve turnuvalarım':s.role==='Veli'?'Veli · Çocuğumun gelişimi':(s.role||'Üye')+' · Okul yönetimi'} action={()=>openSchool(s.id)}/>)}</div><button onClick={joinSchool}>Başka okula davetle katıl <ArrowRight/></button></section>}
      {logged&&!schools.length&&<div className="entry-note line"><span><b>Okulundan davet aldın mı?</b><small>Hesabını öğretmeninin sınıfına bağla.</small></span><button onClick={joinSchool}>Davet koduyla katıl <ArrowRight/></button></div>}
      <section className="pro-play-entry"><div><span className="pro-section-title"><Trophy/><h2>Oyun ve iletişim izinleri</h2></span><p>Okul veya sınıf için yazışma, sesli mesaj ve canlı görüşme izinlerini yönet.</p></div><button className="primary" onClick={openPlay}>İzinleri yönet <ArrowRight/></button></section>
      <div className="pro-hero-grid">
        <section className="pro-hero"><div className="pro-hero-content"><span className="pro-hero-kicker"><Compass/> KİŞİSEL ANTRENÖR</span><h2>Bugün ne öğrenelim?</h2><p>Seviyene uygun çalışmalar, sesli dersler ve aralıklı tekrarlarla kendi eğitim yolunu izle.</p><a className="pro-start" href={trainingURL(scope,'learn')}>Satranç öğren <ArrowRight/></a></div><div className="pro-chess-art" aria-hidden="true">{Array.from({length:16},(_,i)=><span key={i} className={(i+Math.floor(i/4))%2?'dark':'light'}>{['','','♞','','','♜','','','','','♘','','♖','','',''][i]}</span>)}</div></section>
        <section className="pro-progress-card"><div className="pro-section-title"><ChartNoAxesCombined/><h2>Gelişimim</h2></div><p>{logged?'Hesabındaki bireysel çalışmalar':'Ücretsiz deneyim. Kalıcı hesap kaydı için üye ol.'}</p><div className="pro-metrics"><div><b>{logged&&summary?stats.attempts:'—'}</b><small>Deneme</small></div><div><b>{logged&&summary?stats.weekly:'—'}</b><small>Son 7 gün</small></div><div><b>{logged&&summary&&stats.accuracy!==null?'%'+stats.accuracy:'—'}</b><small>Yardımsız başarı</small></div><div><b>{logged&&summary?stats.levels+'/6':'—'}</b><small>Geçilen seviye</small></div></div><a href={trainingURL(scope,'skills')} className="pro-text-link">Beceri haritamı aç <ArrowRight/></a></section>
      </div>
      <div className="pro-section-title"><BookOpen/><h2>Akademi</h2></div>
      <div className="pro-tiles">
        <Tile icon={Volume2} title="Sesli dersler" description="103 animasyonlu eğitim" href={trainingURL(scope,'films')} tone="mint"/>
        <Tile icon={Target} title="Taktik antrenmanı" description="6.000 gerçek oyun bulmacası" href={trainingURL(scope,'real')} tone="amber"/>
        <Tile icon={Brain} title="Öğrenme yolum" description="7 aşama, hedefler ve sınavlar" href={trainingURL(scope,'roadmap')} tone="violet"/>
        <Tile icon={Compass} title="Satranç macerası" description="36 ada ve bölüm sonu rakipleri" href={trainingURL(scope,'adventure')} tone="blue"/>
        <Tile icon={Clock} title="Oyun sonları ve açılışlar" description="440 konum ve kişisel repertuvar" href={trainingURL(scope,'library')} tone="mint"/>
        <Tile icon={Trophy} title="Turnuva hazırlığı" description="Bilgisayara karşı oyun ve kamp" href={trainingURL(scope,'camp')} tone="amber"/>
      </div>
      <section className="pro-school-block"><div><span className="pro-section-icon"><School/></span><h2>Okul ve kulüp merkezi</h2><p>Sınıflar, öğretmenler, veli bağlantıları, sunucuda doğrulanan ödevler, canlı maçlar ve turnuvalar.</p></div>
        {schools.length>0?<p>Yukarıdaki okul listesinden ilgili okuluna geç.</p>:<p>Okulunun kurum davet koduyla katıl.</p>}<div className="line">{canCreate&&<button className="primary" onClick={createSchool}>Yeni okul oluştur <ArrowRight/></button>}<button onClick={joinSchool}>Kurum davetiyle katıl</button></div></section>
      <footer>Satranç Kaşifi Pro · Bireysel gelişim ve okul eğitimi aynı hesapta.</footer>
    </main>
  </div>
}
export function ProSchoolLearning({s,test,logged,page}) {
  const [rows,R]=useState(null),[error,E]=useState(''),[refresh,Q]=useState(0)
  const student=s.me.role==='Oyuncu',scope=test?'guest':student?s.id:'personal'
  useEffect(()=>{
    if(test||!logged||page!==6||student)return
    let live=true
    post('/api/pro/report',{scope:s.id}).then(x=>live&&R(x.students)).catch(e=>live&&E(e.message))
    return()=>{live=false}
  },[s.id,test,logged,page,refresh,student])
  if(page===5)return null
  if(page!==6)return null
  if(student)return <section className="pro-study-report"><h2>Okul çalışmalarımdaki gelişimim</h2><p>Okulunda yaptığın eğitimleri ve tekrarlarını gör.</p><a className="primary" href={trainingURL(scope,'skills')}>Gelişimimi aç <ArrowRight/></a></section>
  if(s.me.role==='Veli')return <section className="pro-study-report"><div className="line"><h2>Bu haftaki gelişim</h2>{!test&&<button onClick={()=>{E('');Q(n=>n+1)}}>Yenile</button>}</div>
    {error?<p role="alert">{error}</p>:rows===null?<p role="status">Gelişim yükleniyor…</p>:!rows.length?<p>Bağlı öğrenci yok.</p>:rows.map(({id,name,summary})=>{const week=parentSummary(summary,topicLabels);return <article key={id} className="pro-progress-card"><h3>{name}</h3><div className="pro-metrics"><div><b>{week.days}/7</b><small>Aktif gün</small></div><div><b>{week.attempts}</b><small>Çalışma</small></div><div><b>{week.accuracy===null?'—':'%'+week.accuracy}</b><small>Yardımsız başarı</small></div><div><b>{summary.levels}/6</b><small>Geçilen sınav</small></div></div><p>{week.note}</p><details><summary>Dönem ve konu ayrıntıları</summary>{(summary.periods||[]).map(p=><p key={p.days}>Son {p.days} gün: {p.attempts} deneme · {p.accuracy===null?'Henüz ölçüm yok':'%'+p.accuracy+' başarı'}</p>)}{(summary.topics||[]).map(t=><p key={t.topic}>{Object.hasOwn(topicLabels,t.topic)?topicLabels[t.topic]:t.topic}: {t.correct}/{t.attempts} doğru</p>)}</details></article>})}
    <p>Yalnızca okul eğitim alanındaki çalışmalar gösterilir. Bu kayıtlar cihazdan gelir; ödev sonuçları ayrıca sunucuda doğrulanır.</p><a href="/?view=play" className="btn">Oyun ve iletişim güvenliği</a></section>
  return <section className="pro-study-report"><div className="line"><h2>Ayrıntılı eğitim raporları</h2>{!test&&<button onClick={()=>{E('');Q(n=>n+1)}}>Yenile</button>}</div>
    {!test&&<PilotStudy school={s.id} groups={s.groups||[]}/>}<p>Yalnızca yetkili olduğunuz öğrencilerin okul çalışma alanına kaydedilen eğitimleri gösterilir. Bu denemeler cihaz kayıtlarına dayanır; sunucuda doğrulanan ödevlerden farklıdır.</p>
    {test?<p>Örnek okulda hesap kayıtları bulunmaz.</p>:error?<p role="alert">{error}</p>:rows===null?<p>Gelişim yükleniyor…</p>:!rows.length?<p>Henüz bağlantılı öğrenci yok.</p>:<div className="pro-report-table"><table><thead><tr><th>Öğrenci</th><th>Deneme</th><th>Son 7 gün</th><th>Yardımsız başarı</th><th>Seviye</th><th>Son kayıt</th></tr></thead><tbody>{rows.map(({id,name,group,summary:a})=><tr key={id}><td><b>{name}</b><small>{group}</small></td><td>{a.attempts}</td><td>{a.weekly}</td><td>{a.accuracy===null?'—':'%'+a.accuracy}</td><td>{a.levels}/6</td><td>{a.updated?new Date(a.updated).toLocaleDateString('tr-TR'):'—'}</td></tr>)}</tbody></table></div>}
    {!test&&!error&&rows?.map(({id,name,summary:a})=><details className="pro-person-report" key={id}><summary>{name} · Dönem ve konu ayrıntıları</summary>
      <div className="pro-report-table"><table><caption>Çalışma dönemleri</caption><thead><tr><th>Dönem</th><th>Deneme</th><th>Aktif gün (UTC)</th><th>Yardımsız başarı</th></tr></thead><tbody>{(a.periods||[]).map(p=><tr key={p.days}><td>Son {p.days} gün</td><td>{p.attempts}</td><td>{p.activeDays}</td><td>{p.accuracy===null?'—':'%'+p.accuracy}</td></tr>)}</tbody></table></div>
      <p>{a.games} kayıtlı eğitim maçı · {a.levels}/6 geçilen sınav</p>
      {a.topics?.length?<div className="pro-report-table"><table><caption>Konu bazında çalışmalar</caption><thead><tr><th>Konu</th><th>Deneme</th><th>Doğru</th></tr></thead><tbody>{a.topics.map(t=><tr key={t.topic}><td>{Object.hasOwn(topicLabels,t.topic)?topicLabels[t.topic]:t.topic}</td><td>{t.attempts}</td><td>{t.correct}</td></tr>)}</tbody></table></div>:<p>Henüz konu kaydı yok.</p>}
    </details>)}
  </section>
}
function OperatorPanel(){
 const [data,D]=useState(null),[err,E]=useState(''),[code,C]=useState(''),[busy,B]=useState(false)
 async function load(){try{E('');D(await post('/api/pro/admin',{op:'overview'}))}catch(e){E(e.message)}}
 useEffect(()=>{load()},[])
 async function license(ev){ev.preventDefault();B(true);E('');C('');try{const form=Object.fromEntries(new FormData(ev.target));C((await post('/api/pro/admin',{op:'issue',...form})).code)}catch(e){E(e.message)}finally{B(false)}}
 return <section className="pro-account"><div className="line"><h2>Platform yönetimi</h2><button onClick={load}>Yenile</button></div>
 {err&&<p role="alert">{err}</p>}{data&&<><div className="pro-metrics">{Object.entries({accounts:'Hesap',schools:'Okul',kids:'Öğrenci',events:'Turnuva',pro_learning:'Eğitim kaydı'}).map(([k,v])=><div key={k}><b>{data.counts[k]}</b><small>{v}</small></div>)}</div>
 <p>Kurumsal lisans oluştur. Okul yöneticisi kodu okul panelinde etkinleştirmelidir.</p>
 {data.licenseConfigured&&data.schools.length?<form onSubmit={license}><label>Okul<select name="school" required>{data.schools.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label>Plan<select name="plan"><option>Okul</option><option>Kulüp</option></select></label><label>Kontenjan<input name="seats" type="number" min="1" max="10000" defaultValue="30" required/></label><label>Son geçerlilik günü<input type="date" name="expires" required/></label><button className="primary" disabled={busy}>Lisans kodu oluştur</button></form>:<p>Lisans oluşturmak için sunucu anahtarını yapılandırın ve en az bir okul oluşturun.</p>}
 {code&&<label>Etkinleştirme kodu<textarea value={code} readOnly rows={3}/><button onClick={()=>navigator.clipboard?.writeText(code)}>Kopyala</button></label>}
 <div className="pro-report-table"><table><thead><tr><th>Okul</th><th>Plan</th><th>Kontenjan</th><th>Geçerlilik</th></tr></thead><tbody>{data.schools.map(s=><tr key={s.id}><td>{s.name}</td><td>{s.plan||'Deneme'}</td><td>{s.seats??'—'}</td><td>{s.expires||'—'}</td></tr>)}</tbody></table></div></>}
 </section>
}
