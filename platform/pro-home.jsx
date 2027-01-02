import {CenterHome,SupportHome} from './center-home.jsx'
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
  const [summary,S]=useState(null),[schools,L]=useState([]),[err,E]=useState(''),settings=initialSettings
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
  const student=true
  if(settings&&logged)return <div className="pro-shell role-home"><main className="pro-content">
    <h1>Ayarlar</h1><p>Hesap güvenliği ve üyelik.</p><section className="pro-account"><h2>Tahta görünümü</h2><BoardAppearance/><button onClick={()=>window.kasifPieceThemes?.open()}>Taş temasını seç</button></section><section className="pro-account"><Recovery/><Account/></section>
    {student&&<a className="link" href={trainingURL(scope,'settings')}>Çalışma ayarlarına dön <ArrowRight/></a>}
    <SupportHome student={accountMode!=='staff'}/><button onClick={exit}><LogOut/> Çıkış yap</button></main></div>
  // Signed-in learners never render institutional panels, action buttons, or empty-school demos.
  return <div className="pro-shell role-home">
    <header className="pro-header"><span className="pro-workspace-label">{logged?'Oyuncu hesabı':'Misafir'}</span><div className="pro-header-actions">{operator&&<button onClick={()=>location.assign("/?view=admin")}><School/><span>Yönetim merkezi</span></button>}<button onClick={exit}><LogOut/><span>{logged?'Çıkış yap':'Giriş yap'}</span></button></div></header>
    <main className="pro-content">
      <div className="pro-heading"><div><h1>{'Satranç Kaşifi Pro'}</h1><p>{'Öğren, geliş ve satranç oyna.'}</p></div><span className="pro-heading-tag"><UserRound/>{logged?'Oyuncu':'Misafir'}</span></div>
      {err&&<p role="alert">{err}</p>}{settings&&logged&&<section className="pro-account"><h2>Hesabım</h2><Recovery/><Account/></section>}
      {student&&<><section className="student-start"><div><h2>Satranç öğren</h2><p>İlk dersten başlayarak adım adım ilerle. Daha önce çalıştıysan kaldığın yerden devam et.</p><a className="student-start-link" href={trainingURL(scope,'learn')}>Eğitime başla / devam et <ArrowRight/></a></div><GraduationCap aria-hidden="true"/></section>{logged&&schools.some(s=>s.role==='Oyuncu')&&<a className="role-homework-shortcut" href={trainingURL(scope,'learn:odevler')}><BookOpen aria-hidden="true"/> Öğretmenimin ödevleri <ArrowRight aria-hidden="true"/></a>}
      <div className="role-primary-grid role-secondary-grid"><button className="role-action role-play" onClick={openPlay}><Trophy/><strong>Maç yap</strong><small>Arkadaşınla veya bilgisayarla</small><ArrowRight/></button><a className="role-action role-tactics" href={trainingURL(scope,'library')}><BookOpen/><strong>Ders kütüphanesi</strong><small>Serbest çalışma ve bulmacalar</small><ArrowRight/></a></div>
      <section className="pro-progress-card"><div className="line"><h2>Gelişimim</h2><a className="link" href={trainingURL(scope,'skills')}>Gelişimimi gör <ArrowRight/></a></div><div className="pro-metrics role-metrics"><div><b>{logged&&summary?stats.attempts:'—'}</b><small>Deneme</small></div><div><b>{logged&&summary?stats.weekly:'—'}</b><small>Son 7 gün</small></div><div><b>{logged&&summary&&stats.accuracy!==null?'%'+stats.accuracy:'—'}</b><small>Yardımsız başarı</small></div><div><b>{logged&&summary?stats.levels+'/6':'—'}</b><small>Geçilen seviye</small></div></div></section></>}
      {logged&&<CenterHome student={student}/>}{logged&&<section className="pro-school-block"><div className="line"><h2>Topluluklarım</h2></div><p>Kulüpler, okullar ve arkadaş grupları aynı hesapta.</p><div className="line">{canCreate&&<button className="primary" onClick={createSchool}><School/> Topluluk oluştur</button>}<button onClick={joinSchool}>Davet koduyla katıl</button></div>{schools.length?<div className="pro-school-list">{schools.map(s=><Tile key={s.id} icon={GraduationCap} title={s.name} description={s.role==='Oyuncu'?'Üye · Antrenman ve turnuvalar':'Topluluk yöneticisi'} action={()=>openSchool(s.id)}/>)}</div>:<p>Henüz bir topluluğa katılmadın.</p>}</section>}
    </main></div>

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
export function OperatorPanel(){
 const [data,D]=useState(null),[err,E]=useState(''),[code,C]=useState(''),[busy,B]=useState(false)
 async function load(){try{E('');D(await post('/api/pro/admin',{op:'overview'}))}catch(e){E(e.message)}}
 useEffect(()=>{load()},[])
 async function license(ev){ev.preventDefault();B(true);E('');C('');try{const form=Object.fromEntries(new FormData(ev.target));C((await post('/api/pro/admin',{op:'issue',...form})).code)}catch(e){E(e.message)}finally{B(false)}}
 return <section className="pro-account"><div className="line"><h2>Kurumsal lisanslar</h2><button onClick={load}>Yenile</button></div>
 {err&&<p role="alert">{err}</p>}{data&&<><div className="pro-metrics">{Object.entries({accounts:'Hesap',schools:'Okul',kids:'Öğrenci',events:'Turnuva',pro_learning:'Eğitim kaydı'}).map(([k,v])=><div key={k}><b>{data.counts[k]}</b><small>{v}</small></div>)}</div>
 <p>Kurumsal lisans oluştur. Okul yöneticisi kodu okul panelinde etkinleştirmelidir.</p>
 {data.licenseConfigured&&data.schools.length?<form onSubmit={license}><label>Okul<select name="school" required>{data.schools.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label>Plan<select name="plan"><option>Okul</option><option>Kulüp</option></select></label><label>Kontenjan<input name="seats" type="number" min="1" max="10000" defaultValue="30" required/></label><label>Son geçerlilik günü<input type="date" name="expires" required/></label><button className="primary" disabled={busy}>Lisans kodu oluştur</button></form>:<p>Lisans oluşturmak için sunucu anahtarını yapılandırın ve en az bir okul oluşturun.</p>}
 {code&&<label>Etkinleştirme kodu<textarea value={code} readOnly rows={3}/><button onClick={()=>navigator.clipboard?.writeText(code)}>Kopyala</button></label>}
 <div className="pro-report-table"><table><thead><tr><th>Okul</th><th>Plan</th><th>Kontenjan</th><th>Geçerlilik</th></tr></thead><tbody>{data.schools.map(s=><tr key={s.id}><td>{s.name}</td><td>{s.plan||'Deneme'}</td><td>{s.seats??'—'}</td><td>{s.expires||'—'}</td></tr>)}</tbody></table></div></>}
 </section>
}
