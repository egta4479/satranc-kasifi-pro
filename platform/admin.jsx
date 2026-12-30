import {useEffect,useState} from 'react'
import {LayoutDashboard,Users,School,Swords,ShieldCheck,CreditCard,BookOpen,Settings,ArrowLeft,LogOut,RefreshCw,Search} from 'lucide-react'
import {PlatformChatReports} from './communication.jsx'
import {ContentReview,Subscription} from './quality22.jsx'
import {OperatorPanel} from './pro-home.jsx'
import './admin.css'
const tabs=[['overview','Genel bakış',LayoutDashboard],['accounts','Kullanıcılar',Users],['schools','Okullar ve kulüpler',School],['games','Maçlar ve görüşmeler',Swords],['safety','Güvenlik bildirimleri',ShieldCheck],['licenses','Abonelik ve lisans',CreditCard],['content','İçerik denetimi',BookOpen],['system','Sistem durumu',Settings]]
const roles={student:'Öğrenci',staff:'Personel',parent:'Veli'}
const fmt=n=>Number(n).toLocaleString('tr-TR')
async function request(body){
 const r=await fetch('/api/pro/admin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
 const d=await r.json()
 if(!r.ok)throw Error(d.error||'İşlem tamamlanamadı.')
 return d
}
function Directory({kind}){
 const [input,I]=useState(''),[query,Q]=useState(''),[mode,M]=useState(''),[page,P]=useState(0),[data,D]=useState(null),[err,E]=useState(''),[loading,L]=useState(true),[refresh,R]=useState(0)
 useEffect(()=>{let alive=true;L(true);E('');D(null);request({op:kind,page,query,mode}).then(d=>{if(alive)D(d)}).catch(e=>{if(alive)E(e.message)}).finally(()=>{if(alive)L(false)});return()=>{alive=false}},[kind,page,query,mode,refresh])
 const accounts=kind==='accounts'
 return <section className="ad-panel">
 <form className="ad-search" onSubmit={e=>{e.preventDefault();P(0);Q(input);R(v=>v+1)}}>
 <label><span>{accounts?'Kullanıcı adı':'Okul adı'}</span><input value={input} onChange={e=>I(e.target.value)} maxLength={80} placeholder="Ara…"/></label>
 {accounts&&<label><span>Hesap türü</span><select value={mode} onChange={e=>{P(0);M(e.target.value)}}><option value="">Tümü</option>{Object.entries(roles).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>}
 <button type="submit"><Search/> Ara</button></form>
 {err&&<p role="alert">{err}</p>}{loading&&<p role="status">Kayıtlar yükleniyor…</p>}
 {data&&<><p className="ad-muted">{fmt(data.total)} kayıt</p><div className="ad-table"><table><thead><tr>{(accounts?['Kullanıcı adı','Hesap türü','E-posta doğrulaması','Kurum üyeliği','Geçerli oturum']:['Kurum','Öğrenci kaydı','Üye','Turnuva','Plan','Kontenjan','Geçerlilik']).map(v=><th key={v} scope="col">{v}</th>)}</tr></thead><tbody>
 {data.rows.map(r=>accounts?<tr key={r.handle}><th scope="row">{r.handle}</th><td>{roles[r.mode]||'Belirsiz'}</td><td><span className={'ad-status '+(r.verified?'ok':'')}>{r.verified?'Doğrulandı':'Doğrulanmadı'}</span></td><td>{r.memberships}</td><td>{r.sessions}</td></tr>:<tr key={r.id}><th scope="row">{r.name}</th><td>{r.kids}</td><td>{r.members}</td><td>{r.events}</td><td>{r.plan||'Deneme'}</td><td>{r.seats??'—'}</td><td>{r.expires||'—'}</td></tr>)}
 </tbody></table></div>{!data.rows.length&&<p>Kayıt bulunamadı.</p>}
 <div className="ad-pagination"><button disabled={!page} onClick={()=>P(v=>v-1)}>Önceki</button><span>Sayfa {page+1} / {Math.max(1,Math.ceil(data.total/25))}</span><button disabled={(page+1)*25>=data.total||page>=10000} onClick={()=>P(v=>v+1)}>Sonraki</button></div></>}
 {accounts&&<p className="ad-muted">Geçerli oturum, kullanıcının şu anda çevrimiçi olduğunu göstermez. Kişisel e-posta adresleri ve kimlik doğrulama bilgileri listelenmez.</p>}
 </section>
}
const metrics=[['accounts','Toplam hesap',Users],['schools','Okul ve kulüp',School],['kids','Öğrenci kaydı',Users],['events','Turnuva',Swords],['activeSessions','Geçerli oturumu olan hesap',Users],['activeGames','Devam eden çevrimiçi maç',Swords],['pro_learning','Eğitim kaydı',BookOpen],['verified','E-postası doğrulanmış hesap',ShieldCheck],['newReports','Yeni platform bildirimi',ShieldCheck],['pendingSubscriptions','Bekleyen abonelik talebi',CreditCard]]
function Metrics({data,items=metrics}){return <div className="ad-metrics">{items.map(([k,title,Icon])=><div className="ad-metric" key={k}><Icon aria-hidden="true"/><strong>{fmt(data.counts[k])}</strong><span>{title}</span></div>)}</div>}
export function PlatformAdmin({exit}){
 const [tab,T]=useState('overview'),[data,D]=useState(null),[err,E]=useState(''),[busy,B]=useState(false)
 async function load(){B(true);E('');try{D(await request({op:'overview'}))}catch(e){D(null);E(e.message)}finally{B(false)}}
 useEffect(()=>{load()},[])
 return <div className="kasif-admin"><aside className="ad-sidebar"><a className="ad-brand" href="/"><img src="/favicon.svg" alt="" width="38" height="38"/><span>Satranç Kaşifi Pro<small>Platform yönetimi</small></span></a><nav aria-label="Yönetim menüsü">{tabs.map(([k,title,Icon])=><button key={k} aria-current={tab===k?'page':undefined} onClick={()=>T(k)}><Icon aria-hidden="true"/>{title}</button>)}</nav><div className="ad-sidebar-bottom"><a href="/"><ArrowLeft/> Ana sayfaya dön</a><button onClick={exit}><LogOut/> Çıkış yap</button></div></aside>
 <main className="ad-main"><header className="ad-header"><h1>{tabs.find(t=>t[0]===tab)[1]}</h1><button onClick={load} disabled={busy}><RefreshCw/> {busy?'Yükleniyor…':'Özeti yenile'}</button></header>
 {err&&<p role="alert">{err}</p>}
 {tab==='overview'&&data&&<><Metrics data={data}/><section className="ad-panel"><h2>İşlem bekleyenler</h2><div className="ad-shortcuts"><button onClick={()=>T('safety')}>{fmt(data.counts.newReports)} yeni güvenlik bildirimi →</button><button onClick={()=>T('licenses')}>{fmt(data.counts.pendingSubscriptions)} abonelik talebi →</button><button onClick={()=>T('content')}>Eğitim içeriklerini incele →</button></div></section></>}
 {(tab==='accounts'||tab==='schools')&&<Directory key={tab} kind={tab}/>}
 {tab==='games'&&data&&<><Metrics data={data} items={[[ 'games','Toplam çevrimiçi maç',Swords],['activeGames','Devam eden maç',Swords],['callRecords','Süresi dolmamış görüşme kaydı',Users]]}/><p className="ad-muted">Görüşme kayıtları gerçek medya bağlantısı veya aktarım miktarı ölçümü değildir.</p></>}
 {tab==='safety'&&<PlatformChatReports/>}
 {tab==='licenses'&&<><Subscription operator/><OperatorPanel/></>}
 {tab==='content'&&<ContentReview/>}
 {tab==='system'&&data&&<section className="ad-panel"><h2>Sunucu yapılandırması</h2><p className="ad-muted">Bu göstergeler yapılandırma durumunu belirtir; dış ağ, e-posta teslimi veya medya bağlantısı testi değildir.</p>{[['STUN',data.config.stun],['TURN',data.config.turn],['SMTP',data.config.smtp],['Lisans anahtarı',data.licenseConfigured]].map(([label,on])=><div className="ad-config" key={label}><strong>{label}</strong><span className={'ad-status '+(on?'ok':'')}>{on?'Yapılandırılmış':'Eksik'}</span></div>)}<div className="ad-config"><strong>Platform iletişimi</strong><span className={'ad-status '+(!data.config.communicationPaused?'ok':'')}>{data.config.communicationPaused?'Durdurulmuş':'Genel engel yok'}</span></div></section>}
 </main></div>
}
