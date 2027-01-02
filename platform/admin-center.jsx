import {useEffect,useState} from 'react'
import {BarChart3,BookOpen,ChevronRight,Download,FilePlus,Radio,RefreshCw,School,Users} from 'lucide-react'
import {Lesson} from './tools.jsx'

export async function adminRequest(body){
 const r=await fetch('/api/pro/admin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
 const d=await r.json();if(!r.ok)throw Error(d.error||'İşlem tamamlanamadı.');return d
}
export const number=n=>Number(n||0).toLocaleString('tr-TR')
const date=v=>new Date(v).toLocaleString('tr-TR')
function useQuery(body){
 const key=JSON.stringify(body),[data,D]=useState(null),[error,E]=useState(''),[loading,L]=useState(true),[v,V]=useState(0)
 useEffect(()=>{let alive=true;L(true);E('');D(null);adminRequest(JSON.parse(key)).then(x=>{if(alive)D(x)}).catch(e=>{if(alive)E(e.message)}).finally(()=>{if(alive)L(false)});return()=>{alive=false}},[key,v])
 return {data,error,loading,reload:()=>V(x=>x+1)}
}
function Status({error,loading}){return <>{error&&<p role="alert" className="ad-error">{error}</p>}{loading&&<p role="status" className="ad-muted">Yükleniyor…</p>}</>}
function Pager({page,setPage,total}){return <div className="ad-pagination"><button disabled={!page} onClick={()=>setPage(n=>n-1)}>Önceki</button><span>Sayfa {page+1} / {Math.max(1,Math.ceil(total/25))}</span><button disabled={(page+1)*25>=total} onClick={()=>setPage(n=>n+1)}>Sonraki</button></div>}
function csv(rows){
 const value=v=>'"'+String(v??'').replaceAll('"','""')+'"'
 const url=URL.createObjectURL(new Blob(['\uFEFF'+rows.map(r=>r.map(value).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}))
 const a=document.createElement('a');a.href=url;a.download='kasif-haftalik-rapor.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
export function Analytics({compact=false}){
 const {data,error,loading,reload}=useQuery({op:'analytics'})
 const [series,S]=useState('games')
 const label=series==='games'?'Tamamlanan maç':'CAPTCHA eşiği'
 const max=Math.max(1,...(data?.days||[]).map(x=>x[series]))
 return <section className="ad-panel ad-analytics"><header className="ad-section-header"><div><h2>Haftalık platform etkinliği</h2><p className="ad-muted">Türkiye saati · Son 7 takvim günü</p></div><div className="ad-shortcuts"><button onClick={reload}><RefreshCw/> Yenile</button>{data&&!compact&&<button onClick={()=>csv([['Tarih','Tamamlanan maç','CAPTCHA eşiği'],...data.days.map(x=>[x.day,x.games,x.captcha])])}><Download/> CSV</button>}</div></header>
 <Status error={error} loading={loading}/>{data&&<><div className="ad-kpis"><div><strong>{number(data.roles.student)}</strong><span>Öğrenci hesabı</span></div><div><strong>{number(data.roles.staff)}</strong><span>Personel</span></div><div><strong>{number(data.roles.parent)}</strong><span>Arşivlenmiş eski hesap</span></div><div><strong>{number(data.activeLearning)}</strong><span>7 günde eğitim kaydı güncellenen kişi</span></div></div>
 <div className="ad-chart-head"><h3>{label}</h3><select aria-label="Grafik ölçütü" value={series} onChange={e=>S(e.target.value)}><option value="games">Tamamlanan maçlar</option><option value="captcha">CAPTCHA eşiği olayları</option></select></div>
 <div className="ad-bars" role="list" aria-label={label}>{data.days.map(x=><div key={x.day} role="listitem" className="ad-bar"><strong>{number(x[series])}</strong><div className="ad-bar-track"><div style={{height:(x[series]/max)*100+'%'}}/></div><span>{x.day.slice(8)}.{x.day.slice(5,7)}</span></div>)}</div><p className="ad-muted">Eğitim kaydı güncellemesi, dersin tamamlandığı veya başarıyla öğrenildiği anlamına gelmez.</p></>}</section>
}
export function AccountDetails({handle,onClose}){
 const {data,error,loading}=useQuery({op:'accountDetail',handle})
 return <div className="ad-detail"><header className="ad-section-header"><h2>{handle} · Hesap ayrıntıları</h2><button onClick={onClose}>Kapat</button></header><Status error={error} loading={loading}/>{data&&<><div className="ad-kpis"><div><strong>{number(data.activeGames)}</strong><span>Açık maç</span></div><div><strong>{number(data.completedGames)}</strong><span>Tamamlanan maç</span></div><div><strong>{number(data.learningRecords)}</strong><span>Eğitim alanı kaydı</span></div></div><h3>Üyelikler</h3>{data.institutions.length?data.institutions.map((x,i)=><div className="ad-config" key={i}>{x.name}<span>{x.role}</span></div>):<p>Kurum üyeliği yok.</p>}<h3>Geçerli oturumlar</h3>{data.sessions.length?<ul>{data.sessions.map((v,i)=><li key={i}>Son geçerlilik: {date(v)}</li>)}</ul>:<p>Geçerli oturum yok.</p>}<p className="ad-muted">Oturum anahtarları, özel mesajlar ve kişisel e-posta adresleri gösterilmez.</p></>}</div>
}
export function SchoolDetails({school,onClose,onChange}){
 const {data,error,loading,reload}=useQuery({op:'schoolDetail',school})
 const [name,N]=useState(''),[busy,B]=useState(false),[fault,F]=useState('')
 useEffect(()=>{if(data)N(data.name)},[data])
 async function rename(e){e.preventDefault();if(!confirm('Kurumun görünen adını değiştirmek istiyor musunuz?'))return;B(true);F('');try{await adminRequest({op:'schoolRename',school,name,revision:data.revision});reload();onChange()}catch(e){F(e.message)}finally{B(false)}}
 return <div className="ad-detail"><header className="ad-section-header"><h2>Kurum ayrıntıları</h2><button onClick={onClose}>Kapat</button></header><Status error={error||fault} loading={loading}/>{data&&<>
 <form className="ad-search" onSubmit={rename}><label>Kurum adı<input required minLength={3} maxLength={80} value={name} onChange={e=>N(e.target.value)}/></label><button disabled={busy||name===data.name}>Adı güncelle</button></form>
 <div className="ad-kpis"><div><strong>{number(data.kids)}</strong><span>Öğrenci kaydı</span></div><div><strong>{number(data.groups.length)}</strong><span>Sınıf</span></div><div><strong>{number(data.assignments)}</strong><span>Ödev</span></div><div><strong>{number(data.events)}</strong><span>Turnuva</span></div></div>
 <h3>Üye dağılımı</h3>{Object.entries(data.roles).map(([k,v])=><div className="ad-config" key={k}>{k}<strong>{number(v)}</strong></div>)}<h3>Sınıflar</h3><p>{data.groups.join(' · ')||'Sınıf yok'}</p><h3>Lisans</h3><p>{data.license?data.license.plan+' · '+data.license.seats+' kontenjan · '+data.license.expires:'Etkinleştirilmiş lisans bulunamadı.'}</p></>}</div>
}
const blank={title:'',fen:'start',level:'Temel',line:'',steps:''}
const statusNames={draft:'Taslak',published:'Yayında',archived:'Arşivlendi'}
export function LessonCenter(){
 const [page,P]=useState(0),{data,error,loading,reload}=useQuery({op:'lessonList',page}),[edit,E]=useState(null),[busy,B]=useState(false),[fault,F]=useState(''),[preview,V]=useState(null)
 const set=(k,v)=>E(s=>({...s,[k]:v}))
 async function action(op,row){if(op!=='lessonSave'&&!confirm(op==='lessonPublish'?'Bu dersi öğrencilerin ek dersler alanında yayımla?':'Dersi yayından kaldır?'))return;B(true);F('');try{await adminRequest({op,...row});E(null);V(null);reload()}catch(e){F(e.message)}finally{B(false)}}
 return <section className="ad-panel"><header className="ad-section-header"><div><h2>Ek ders stüdyosu</h2><p className="ad-muted">Yeni dersleri taslak oluştur, tahtada incele ve yayımla. Orijinal akademi değişmez.</p></div><button onClick={()=>{E({...blank});V(null);F('')}}><FilePlus/> Yeni ders</button></header><Status error={error||fault} loading={loading}/>
 {edit&&<form className="ad-editor" onSubmit={e=>{e.preventDefault();action('lessonSave',{...edit,line:edit.line.trim().split(/\s+/),steps:edit.steps.split(/\r?\n/)})}}>
 <h3>{edit.id?'Taslağı düzenle':'Yeni ders'}</h3><label>Başlık<input required maxLength={100} value={edit.title} onChange={e=>set('title',e.target.value)}/></label>
 <label>Seviye<select value={edit.level} onChange={e=>set('level',e.target.value)}>{['Temel','Orta','İleri'].map(x=><option key={x}>{x}</option>)}</select></label>
 <label>Başlangıç FEN (veya start)<input required maxLength={150} value={edit.fen} onChange={e=>set('fen',e.target.value)}/></label>
 <label>UCI biçiminde hamleler (e2e4 e7e5)<textarea required rows={2} value={edit.line} onChange={e=>set('line',e.target.value)}/></label>
 <label>Adım açıklamaları · Her satır ayrı adım; ilk satır başlangıç konumu<textarea required rows={5} value={edit.steps} onChange={e=>set('steps',e.target.value)}/></label>
 <div className="ad-shortcuts"><button type="submit" disabled={busy}>Taslağı kaydet ve doğrula</button><button type="button" onClick={()=>E(null)}>Vazgeç</button></div></form>}
 {preview&&<div className="ad-detail"><div className="ad-section-header"><h3>Tahta önizlemesi</h3><button onClick={()=>V(null)}>Kapat</button></div><Lesson key={preview.id+':'+preview.revision} task={preview}/></div>}
 {data&&<><div className="ad-table"><table><thead><tr><th>Ders</th><th>Seviye</th><th>Durum</th><th>İşlemler</th></tr></thead><tbody>{data.rows.map(r=><tr key={r.id}><th>{r.title}</th><td>{r.level}</td><td>{statusNames[r.status]}</td><td><div className="ad-shortcuts"><button onClick={()=>V(r)}>Önizle</button>{r.status==='draft'&&<><button onClick={()=>E({...r,line:r.line.join(' '),steps:r.steps.join('\n')})}>Düzenle</button><button disabled={busy} onClick={()=>action('lessonPublish',{id:r.id,revision:r.revision})}>Yayımla</button></>}{r.status==='published'&&<button disabled={busy} onClick={()=>action('lessonArchive',{id:r.id,revision:r.revision})}>Arşivle</button>}<button onClick={()=>E({...blank,title:r.title+' (yeni)',fen:r.fen,level:r.level,line:r.line.join(' '),steps:r.steps.join('\n')})}>Kopyala</button></div></td></tr>)}</tbody></table></div>{!data.rows.length&&<p>Henüz ek ders oluşturulmadı.</p>}<Pager page={page} setPage={P} total={data.total}/></>}
 <p className="ad-muted">Yayımlanmış dersler web öğrenci ana sayfasındaki ek ders alanına eklenir. Yayımlanan metin ve eğitim niteliği editörün sorumluluğundadır.</p></section>
}
const audience={all:'Tüm hesaplar',student:'Öğrenciler',staff:'Personel'}
export function Announcements(){
 const {data,error,loading,reload}=useQuery({op:'announcementList'}),[busy,B]=useState(false),[fault,F]=useState('')
 async function run(body){B(true);F('');try{await adminRequest(body);reload();return true}catch(e){F(e.message);return false}finally{B(false)}}
 return <section className="ad-panel"><h2>Platform duyuruları</h2><p className="ad-muted">Web ana sayfasında hedef kitleye süreli duyuru göster.</p><Status error={error||fault} loading={loading}/>
 <form className="ad-editor" onSubmit={async e=>{e.preventDefault();const f=e.currentTarget,v=Object.fromEntries(new FormData(f));if(confirm('Duyuruyu yayımla?')&&await run({op:'announcementPublish',...v,days:Number(v.days)}))f.reset()}}><label>Başlık<input name="title" required minLength={3} maxLength={100}/></label><label>Duyuru<textarea name="body" required minLength={3} maxLength={800} rows={3}/></label><div className="ad-search"><label>Hedef kitle<select name="audience">{Object.entries(audience).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label>Yayın süresi (gün)<input name="days" type="number" min="1" max="30" defaultValue="7" required/></label></div><button disabled={busy}>Yayımla</button></form>
 {data&&<div className="ad-table"><table><thead><tr><th>Başlık</th><th>Kitle</th><th>Geçerlilik</th><th>Durum</th><th>İşlem</th></tr></thead><tbody>{data.rows.map(r=><tr key={r.id}><th>{r.title}</th><td>{audience[r.audience]}</td><td>{date(r.expires)}</td><td>{r.expires>Date.now()?'Yayında':'Sona erdi'}</td><td>{r.expires>Date.now()&&<button disabled={busy} onClick={()=>confirm('Duyuruyu yayından kaldır?')&&run({op:'announcementEnd',id:r.id})}>Yayından kaldır</button>}</td></tr>)}</tbody></table></div>}</section>
}
const eventNames={schoolRename:'Kurum adı değişikliği',lessonSave:'Ders taslağı kaydedildi',lessonPublish:'Ders yayımlandı',lessonArchive:'Ders arşivlendi',announcementPublish:'Duyuru yayımlandı',announcementEnd:'Duyuru kaldırıldı',communicationPause:'Maç iletişimi durduruldu',communicationResume:'Maç iletişimi engeli kaldırıldı',supportResolve:'Destek talebi sonuçlandırıldı'}
export function CenterAudit(){const [page,P]=useState(0),{data,error,loading}=useQuery({op:'centerAudit',page});return <section className="ad-panel"><h2>İçerik ve kurum işlem geçmişi</h2><Status error={error} loading={loading}/>{data&&<><div className="ad-table"><table><thead><tr><th>Tarih</th><th>Yönetici</th><th>İşlem</th><th>Kayıt kimliği</th></tr></thead><tbody>{data.rows.map(r=><tr key={r.id}><td>{date(r.stamp)}</td><td>{r.actor||'Silinmiş hesap'}</td><td>{eventNames[r.kind]||r.kind}</td><td>{r.target}</td></tr>)}</tbody></table></div>{!data.rows.length&&<p>Henüz işlem yok.</p>}<Pager page={page} setPage={P} total={data.total}/></>}</section>}
const categories={account:'Hesap / giriş',lesson:'Eğitim',game:'Maç / turnuva',media:'Sesli veya görüntülü görüşme',safety:'Güvenlik',other:'Diğer'}
const ticketStatus={open:'Bekliyor',resolved:'Çözüldü',closed:'Kapatıldı'}
export function SupportCenter(){
 const [page,P]=useState(0),{data,error,loading,reload}=useQuery({op:'supportList',page}),[busy,B]=useState(false),[fault,F]=useState('')
 async function resolve(r,status){if(!confirm('Destek talebini '+ticketStatus[status]+' olarak işaretle?'))return;B(true);F('');try{await adminRequest({op:'supportResolve',id:r.id,status});reload()}catch(e){F(e.message)}finally{B(false)}}
 return <section className="ad-panel"><header className="ad-section-header"><h2>Destek talepleri</h2><button onClick={reload}><RefreshCw/> Yenile</button></header><Status error={error||fault} loading={loading}/>{data&&<><div className="ad-table"><table><thead><tr><th>Kullanıcı</th><th>Konu</th><th>Tarih</th><th>Durum</th><th>İşlem</th></tr></thead><tbody>{data.rows.map(r=><tr key={r.id}><th>{r.handle}</th><td>{categories[r.category]}{r.body&&<details><summary>Açıklama</summary><p style={{whiteSpace:'pre-wrap',maxWidth:'35ch'}}>{r.body}</p></details>}</td><td>{date(r.stamp)}</td><td>{ticketStatus[r.status]}</td><td>{r.status==='open'&&<div className="ad-shortcuts"><button disabled={busy} onClick={()=>resolve(r,'resolved')}>Çözüldü</button><button disabled={busy} onClick={()=>resolve(r,'closed')}>Kapat</button></div>}</td></tr>)}</tbody></table></div>{!data.rows.length&&<p>Destek talebi yok.</p>}<Pager page={page} setPage={P} total={data.total}/></>}</section>
}
export function CenterSettings(){
 const {data,error,loading,reload}=useQuery({op:'centerSettings'}),[busy,B]=useState(false),[fault,F]=useState('')
 async function setPaused(paused){if(!confirm(paused?'Tüm maçlardaki sohbet ve görüşmeleri durdur?':'Maç iletişimi üzerindeki platform engelini kaldır?'))return;B(true);F('');try{await adminRequest({op:'communicationSet',paused});reload()}catch(e){F(e.message)}finally{B(false)}}
 return <section className="ad-panel"><h2>Maç iletişimi · acil durum kontrolü</h2><Status error={error||fault} loading={loading}/>{data&&<><div className="ad-config"><strong>Etkin platform engeli</strong><span className={'ad-status '+(!data.paused?'ok':'')}>{data.paused?'Durduruldu':'Engel yok'}</span></div><p>Maç sohbeti, sesli mesaj ve yeni görüşme izinlerini engeller. Mevcut P2P görüşmeleri istemcinin izin denetimiyle kapanır; anlık fiziksel kesinti garanti edilmez. Sınıf canlı yayınları bu düğmeden etkilenmez.</p><p className="ad-muted">Kaldırmak, aile ve okul izinlerini değiştirmez. {data.envLocked?'Sunucu ortamı iletişimi kapatmış; panel bu ayarı geçersiz kılamaz.':''}</p><button disabled={busy||data.envLocked} className={data.databasePaused?'':'ad-danger'} onClick={()=>setPaused(!data.databasePaused)}>{data.databasePaused?'Platform engelini kaldır':'Maç iletişimini durdur'}</button></>}</section>
}
