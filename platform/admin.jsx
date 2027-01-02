import {Analytics,AccountDetails,SchoolDetails,LessonCenter,Announcements,CenterAudit,SupportCenter,CenterSettings} from './admin-center.jsx'
import {useEffect,useState} from 'react'
import {LayoutDashboard,Users,School,Swords,ShieldCheck,CreditCard,BookOpen,Settings,ArrowLeft,LogOut,RefreshCw,Search,ClipboardList,Activity,BarChart3,Megaphone,Headset} from 'lucide-react'
import {PlatformChatReports} from './communication.jsx'
import {ContentReview,Subscription} from './quality22.jsx'
import {OperatorPanel} from './pro-home.jsx'
import './admin.css'
const tabs=[['overview','Genel bakış',LayoutDashboard],['accounts','Kullanıcılar',Users],['schools','Okullar ve kulüpler',School],['games','Maçlar ve görüşmeler',Swords],['safety','Güvenlik bildirimleri',ShieldCheck],['licenses','Abonelik ve lisans',CreditCard],['content','Eğitim içerikleri',BookOpen],['announcements','Duyurular',Megaphone],['analytics','Analitik ve raporlar',BarChart3],['support','Destek merkezi',Headset],['settings','Platform ayarları',Settings],['system','Sistem durumu',Settings],['audit','İşlem geçmişi',ClipboardList]]
const groups=[['Platform',['overview','analytics']],['Kurum ve eğitim',['accounts','schools','content','licenses']],['Oyun ve güvenlik',['games','safety','support','announcements']],['Sistem',['system','settings','audit']]]
const roles={student:'Oyuncu',staff:'Oyuncu (eski kurum hesabı)',parent:'Eski veli (arşiv)'}
const fmt=n=>Number(n).toLocaleString('tr-TR')
const actionLabels={suspend:'Hesabı askıya al',restore:'Hesabı etkinleştir',revokeSessions:'Oturumları sonlandır'}
const reasonLabels={safety:'Çocuk güvenliği',abuse:'Kural ihlali',security:'Hesap güvenliği',support:'Destek / idari işlem'}
const callLabels={ringing:'Arama bekliyor',hybrid:'Hibrit izinli',relay:'TURN zorunlu'}
const date=v=>v?new Date(v).toLocaleString('tr-TR'):'—'
function Pages({page,total,setPage}){return <div className="ad-pagination"><button disabled={!page} onClick={()=>setPage(v=>v-1)}>Önceki</button><span>Sayfa {page+1} / {Math.max(1,Math.ceil(total/25))}</span><button disabled={(page+1)*25>=total||page>=10000} onClick={()=>setPage(v=>v+1)}>Sonraki</button></div>}
function AccountAction({target,onCancel,onDone}){
 const [action,A]=useState(target.suspended?'restore':'suspend'),[reason,R]=useState(''),[busy,B]=useState(false),[error,E]=useState('')
 async function submit(e){e.preventDefault();if(!reason||!window.confirm(target.handle+' için '+actionLabels[action]+' işlemini onaylıyor musunuz?'))return;B(true);E('');try{await request({op:'accountControl',handle:target.handle,action,reason});onDone()}catch(e){E(e.message)}finally{B(false)}}
 return <form className="ad-account-action" onSubmit={submit}><h2>{target.handle} · Hesap işlemi</h2><p>Oturumlar sonlandırıldığında kullanıcı yeniden giriş yapabilir; askıya alma ise etkinleştirilene kadar girişi engeller. Eğitim ve maç kayıtları silinmez.</p><div className="ad-search"><label>İşlem<select value={action} onChange={e=>A(e.target.value)}>{(target.suspended?['restore','revokeSessions']:['suspend','revokeSessions']).map(k=><option value={k} key={k}>{actionLabels[k]}</option>)}</select></label><label>Gerekçe<select required value={reason} onChange={e=>R(e.target.value)}><option value="">Seçiniz</option>{Object.entries(reasonLabels).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></label></div>{error&&<p role="alert">{error}</p>}<div className="ad-shortcuts"><button disabled={busy||!reason} type="submit" className={action==='suspend'?'ad-danger':''}>{actionLabels[action]}</button><button disabled={busy} type="button" onClick={onCancel}>Vazgeç</button></div></form>
}
async function request(body){
 const r=await fetch('/api/pro/admin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
 const d=await r.json()
 if(!r.ok)throw Error(d.error||'İşlem tamamlanamadı.')
 return d
}
function Directory({kind}){
 const [input,I]=useState(''),[query,Q]=useState(''),[mode,M]=useState(''),[page,P]=useState(0),[data,D]=useState(null),[err,E]=useState(''),[loading,L]=useState(true),[refresh,R]=useState(0),[selected,S]=useState(null),[notice,N]=useState(''),[detail,X]=useState(null)
 useEffect(()=>{let alive=true;L(true);E('');D(null);request({op:kind,page,query,mode}).then(d=>{if(alive)D(d)}).catch(e=>{if(alive)E(e.message)}).finally(()=>{if(alive)L(false)});return()=>{alive=false}},[kind,page,query,mode,refresh])
 const accounts=kind==='accounts'
 return <section className="ad-panel">
 <form className="ad-search" onSubmit={e=>{e.preventDefault();P(0);Q(input);R(v=>v+1)}}>
 <label><span>{accounts?'Kullanıcı adı':'Okul adı'}</span><input value={input} onChange={e=>I(e.target.value)} maxLength={80} placeholder="Ara…"/></label>
 {accounts&&<label><span>Hesap türü</span><select value={mode} onChange={e=>{P(0);M(e.target.value)}}><option value="">Tümü</option>{Object.entries(roles).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>}
 <button type="submit"><Search/> Ara</button></form>
 {detail&&(accounts?<AccountDetails key={detail.handle} handle={detail.handle} onClose={()=>X(null)}/>:<SchoolDetails key={detail.id} school={detail.id} onClose={()=>X(null)} onChange={()=>R(v=>v+1)}/>)}{notice&&<p role="status">{notice}</p>}{selected&&<AccountAction key={selected.handle} target={selected} onCancel={()=>S(null)} onDone={()=>{S(null);N('İşlem tamamlandı ve kayda alındı.');R(v=>v+1)}}/>}
 {err&&<p role="alert">{err}</p>}{loading&&<p role="status">Kayıtlar yükleniyor…</p>}
 {data&&<><p className="ad-muted">{fmt(data.total)} kayıt</p><div className="ad-table"><table><thead><tr>{(accounts?['Kullanıcı adı','Hesap türü','E-posta doğrulaması','Kurum üyeliği','Geçerli oturum','Durum','İşlem']:['Kurum','Öğrenci kaydı','Üye','Turnuva','Plan','Kontenjan','Geçerlilik','İşlem']).map(v=><th key={v} scope="col">{v}</th>)}</tr></thead><tbody>
 {data.rows.map(r=>accounts?<tr key={r.handle}><th scope="row">{r.handle}</th><td>{roles[r.mode]||'Belirsiz'}</td><td><span className={'ad-status '+(r.verified?'ok':'')}>{r.verified?'Doğrulandı':'Doğrulanmadı'}</span></td><td>{r.memberships}</td><td>{r.sessions}</td><td><span className={'ad-status '+(!r.suspended?'ok':'')}>{r.operator?'Platform yöneticisi':r.suspended?'Askıda':'Etkin'}</span></td><td><button onClick={()=>X(r)}>Ayrıntılar</button> {!r.operator&&<button type="button" onClick={()=>{S(r);N('')}}>Yönet</button>}</td></tr>:<tr key={r.id}><th scope="row">{r.name}</th><td>{r.kids}</td><td>{r.members}</td><td>{r.events}</td><td>{r.plan||'Deneme'}</td><td>{r.seats??'—'}</td><td>{r.expires||'—'}</td><td><button onClick={()=>X(r)}>Yönet</button></td></tr>)}
 </tbody></table></div>{!data.rows.length&&<p>Kayıt bulunamadı.</p>}
 <div className="ad-pagination"><button disabled={!page} onClick={()=>P(v=>v-1)}>Önceki</button><span>Sayfa {page+1} / {Math.max(1,Math.ceil(data.total/25))}</span><button disabled={(page+1)*25>=data.total||page>=10000} onClick={()=>P(v=>v+1)}>Sonraki</button></div></>}
 {accounts&&<p className="ad-muted">Geçerli oturum, kullanıcının şu anda çevrimiçi olduğunu göstermez. Kişisel e-posta adresleri ve kimlik doğrulama bilgileri listelenmez.</p>}
 </section>
}
const metrics=[['accounts','Toplam hesap',Users],['schools','Okul ve kulüp',School],['kids','Öğrenci kaydı',Users],['events','Turnuva',Swords],['activeSessions','Geçerli oturumu olan hesap',Users],['activeGames','Devam eden çevrimiçi maç',Swords],['pro_learning','Eğitim kaydı',BookOpen],['verified','E-postası doğrulanmış hesap',ShieldCheck],['newReports','Yeni platform bildirimi',ShieldCheck],['pendingSubscriptions','Bekleyen abonelik talebi',CreditCard],['suspended','Askıya alınmış hesap',ShieldCheck],['recentLobby','Son 30 sn oyun merkezi etkinliği',Activity]]
function Metrics({data,items=metrics}){return <div className="ad-metrics">{items.map(([k,title,Icon])=><div className="ad-metric" key={k}><Icon aria-hidden="true"/><strong>{fmt(data.counts[k])}</strong><span>{title}</span></div>)}</div>}
function ActivityTable({type}){
 const [data,D]=useState(null),[err,E]=useState(''),[page,P]=useState(0),[refresh,R]=useState(0)
 useEffect(()=>{let active=true;let pending=false;async function load(){if(pending)return;pending=true;try{const v=await request({op:type,page});if(active){D(v);E('')}}catch(e){if(active)E(e.message)}finally{pending=false}}load();const timer=type==='live'?setInterval(load,15000):null;return()=>{active=false;if(timer)clearInterval(timer)}},[type,page,refresh])
 return <section className="ad-panel"><header className="ad-section-header"><h2>{type==='live'?'Devam eden maçlar':'Yönetici hesap işlemleri'}</h2><button onClick={()=>R(x=>x+1)}><RefreshCw/> Yenile</button></header>
 {err&&<p role="alert">{err}</p>}{!data&&!err&&<p role="status">Yükleniyor…</p>}{data&&<>
 {type==='live'&&<><h3>Aktif görüşmeler · cihaz gözlemi</h3><div className="ad-kpis">{Object.entries(data.telemetry||{}).map(([k,v])=><div key={k}><strong>{fmt(v)}</strong><span>{{direct:"Doğrudan P2P",relay:"TURN aktarımı",unknown:"Ölçülmedi / belirsiz"}[k]}</span></div>)}</div><p className="ad-muted">Son 75 saniyedeki cihaz bildirimleri; P2P için iki tarafın doğrulaması gerekir. Eski istemciler ölçülmemiş kalabilir.</p><h3>Sinyalleşme ve izin modu</h3><div className="ad-metrics">{Object.entries({...data.counts}).map(([k,v])=><div className="ad-metric" key={k}><strong>{fmt(v)}</strong><span>{callLabels[k]||'Belirsiz görüşme modu'}</span></div>)}</div><p className="ad-muted">Hibrit ve TURN zorunlu görüşme kayıtları bağlantı tercihini gösterir; gerçek P2P/TURN seçimini veya medya trafiğini ölçmez.</p></>}
 <div className="ad-table"><table><thead><tr>{(type==='live'?['Beyaz','Siyah','Süre türü','Dereceli','Hamle','Başlangıç','Görüşme']:['Tarih','Yönetici','Hedef hesap','İşlem','Gerekçe']).map(x=><th key={x} scope="col">{x}</th>)}</tr></thead><tbody>{data.rows.map(r=>type==='live'?<tr key={r.id}><th scope="row">{r.white}</th><td>{r.black}</td><td>{r.control}</td><td>{r.rated?'Evet':'Hayır'}</td><td>{r.ply}</td><td>{date(r.started)}</td><td>{callLabels[r.call]||'—'}</td></tr>:<tr key={r.id}><th scope="row">{date(r.stamp)}</th><td>{r.actor||'Silinmiş hesap'}</td><td>{r.target||'Silinmiş hesap'}</td><td>{actionLabels[r.action]||r.action}</td><td>{reasonLabels[r.reason]||r.reason}</td></tr>)}</tbody></table></div>{!data.rows.length&&<p>Kayıt bulunamadı.</p>}<Pages page={page} total={data.total} setPage={P}/></>}</section>
}
function SystemMetrics(){
 const [data,D]=useState(null),[error,E]=useState('')
 useEffect(()=>{let active=true,pending=false;async function load(){if(pending)return;pending=true;try{const d=await request({op:'system'});if(active){D(d);E('')}}catch(e){if(active)E(e.message)}finally{pending=false}}load();const timer=setInterval(load,15000);return()=>{active=false;clearInterval(timer)}},[])
 const mb=v=>v===null?'—':fmt(Math.round(v/1048576))+' MB'
 return <section className="ad-panel"><h2>Uygulama çalışma göstergeleri</h2><p className="ad-muted">Uygulama süreci ve konteyner dosya sistemi ölçümleri; tüm fiziksel sunucu veya diğer Docker servislerinin kullanımını göstermez.</p>{error&&<p role="alert">{error}</p>}{data&&<div className="ad-metrics">{[['Süre (dakika)',fmt(Math.round(data.uptime/60))],['Süreç CPU ortalaması (tek çekirdek = %100)',data.cpuPercent+'%'],['Süreç bellek (RSS)',mb(data.rss)],['V8 heap kullanımı',mb(data.heapUsed)+' / '+mb(data.heapTotal)],['Konteyner bellek sınırı',mb(data.memoryLimit)],['Dosya sistemi boş alan',mb(data.diskFree)],['Veritabanı basit sorgu',data.dbLatencyMs+' ms'],['Node.js',data.version],['Veritabanı',data.database],['Redis yapılandırması',data.redisConfigured?'Var':'Yok'],['Uygulama bağımlılık kontrolü',data.dependencyReady?'Başarılı':'Başarısız']].map(([k,v])=><div className="ad-metric" key={k}><strong>{v}</strong><span>{k}</span></div>)}</div>}</section>
}
export function PlatformAdmin({exit}){
 const [tab,T]=useState('overview'),[data,D]=useState(null),[err,E]=useState(''),[busy,B]=useState(false)
 async function load(){B(true);E('');try{D(await request({op:'overview',summaryOnly:true}))}catch(e){D(null);E(e.message)}finally{B(false)}}
 useEffect(()=>{load();const timer=setInterval(()=>{if(!document.hidden)load()},30000);return()=>clearInterval(timer)},[])
 return <div className="kasif-admin"><aside className="ad-sidebar"><a className="ad-brand" href="/"><img src="/favicon.svg" alt="" width="38" height="38"/><span>Satranç Kaşifi Pro<small>Yönetim Merkezi 3.0</small></span></a><nav aria-label="Yönetim menüsü">{groups.map(([group,keys])=><div className="ad-nav-group" key={group}><span className="ad-nav-label">{group}</span>{keys.map(k=>{const [,title,Icon]=tabs.find(x=>x[0]===k);return <button key={k} aria-current={tab===k?'page':undefined} onClick={()=>{T(k);window.scrollTo({top:0})}}><Icon aria-hidden="true"/>{title}</button>})}</div>)}</nav><div className="ad-sidebar-bottom"><a href="/"><ArrowLeft/> Ana sayfaya dön</a><button onClick={exit}><LogOut/> Çıkış yap</button></div></aside>
 <main className="ad-main"><header className="ad-header"><h1>{tabs.find(t=>t[0]===tab)[1]}</h1><button onClick={load} disabled={busy}><RefreshCw/> {busy?'Yükleniyor…':'Özeti yenile'}</button></header>
 {err&&<p role="alert">{err}</p>}
 {tab==='overview'&&!data&&!err&&<p role="status">Platform özeti yükleniyor…</p>}
 {tab==='overview'&&data&&<><Metrics data={data}/><Analytics compact/><section className="ad-panel"><h2>İşlem bekleyenler</h2><div className="ad-shortcuts"><button onClick={()=>T('safety')}>{fmt(data.counts.newReports)} yeni güvenlik bildirimi →</button><button onClick={()=>T('licenses')}>{fmt(data.counts.pendingSubscriptions)} abonelik talebi →</button><button onClick={()=>T('content')}>Eğitim içeriklerini incele →</button></div></section></>}
 {(tab==='accounts'||tab==='schools')&&<Directory key={tab} kind={tab}/>}
 {tab==='games'&&data&&<><Metrics data={data} items={[[ 'games','Toplam çevrimiçi maç',Swords],['activeGames','Devam eden maç',Swords],['callRecords','Süresi dolmamış görüşme kaydı',Users]]}/><p className="ad-muted">Görüşme kayıtları gerçek medya bağlantısı veya aktarım miktarı ölçümü değildir.</p></>}
 {tab==='games'&&<ActivityTable key="live" type="live"/>}
 {tab==='safety'&&<>{data&&<Metrics data={data} items={[[ 'captchaEvents','CAPTCHA eşiği olayı (24 sa.)',ShieldCheck],['blockEvents','Kaynak engelleme eşiği (24 sa.)',ShieldCheck],['suspended','Askıdaki hesap',Users]]}/>}<PlatformChatReports/></>}
 {tab==='audit'&&<><ActivityTable key="audit" type="audit"/><CenterAudit/></>}
 {tab==='system'&&<SystemMetrics/>}
 {tab==='licenses'&&<><Subscription operator/><OperatorPanel/></>}
 {tab==='content'&&<><LessonCenter/><ContentReview/></>}
 {tab==='announcements'&&<Announcements/>}
 {tab==='analytics'&&<Analytics/>}
 {tab==='support'&&<SupportCenter/>}
 {tab==='settings'&&<CenterSettings/>}
 {tab==='system'&&data&&<section className="ad-panel"><h2>Sunucu yapılandırması</h2><p className="ad-muted">Bu göstergeler yapılandırma durumunu belirtir; dış ağ, e-posta teslimi veya medya bağlantısı testi değildir.</p>{[['STUN',data.config.stun],['TURN',data.config.turn],['SMTP',data.config.smtp],['Lisans anahtarı',data.licenseConfigured]].map(([label,on])=><div className="ad-config" key={label}><strong>{label}</strong><span className={'ad-status '+(on?'ok':'')}>{on?'Yapılandırılmış':'Eksik'}</span></div>)}<div className="ad-config"><strong>Platform maç iletişimi</strong><span className={'ad-status '+(!data.config.communicationPaused?'ok':'')}>{data.config.communicationPaused?'Durdurulmuş':'Genel engel yok'}</span></div></section>}
 </main></div>
}
