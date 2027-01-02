import {useEffect,useState} from 'react'
import {Lesson} from './tools.jsx'
export function CenterHome({student}){
 const [data,D]=useState(null),[selected,S]=useState('')
 useEffect(()=>{let active=true;fetch('/api/pro/center',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).then(r=>r.ok?r.json():null).then(v=>{if(active)D(v)}).catch(()=>{});return()=>{active=false}},[])
 if(!data)return null
 const lesson=data.lessons.find(x=>x.id===selected)
 return <>{data.announcements.map((a,i)=><section key={i} className="pro-progress-card"><h2>{a.title}</h2><p style={{whiteSpace:'pre-wrap'}}>{a.body}</p></section>)}{student&&data.lessons.length>0&&<section className="pro-progress-card"><h2>Ek satranç dersleri</h2><label>Ders seç<select value={selected} onChange={e=>S(e.target.value)}><option value="">Ders seçiniz</option>{data.lessons.map(l=><option key={l.id} value={l.id}>{l.level} · {l.title}</option>)}</select></label>{lesson&&<Lesson key={lesson.id+':'+lesson.revision} task={lesson}/>}</section>}</>
}
const topics={account:'Hesap veya giriş',lesson:'Eğitim',game:'Maç veya turnuva',media:'Görüşme',safety:'Güvenlik',other:'Diğer'}
const statuses={open:'Bekliyor',resolved:'Çözüldü',closed:'Kapatıldı'}
async function support(a){const r=await fetch('/api/pro/support',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(a)});const d=await r.json();if(!r.ok)throw Error(d.error||'İşlem tamamlanamadı.');return d}
export function SupportHome({student}){
 const [rows,R]=useState(null),[error,E]=useState(''),[busy,B]=useState(false)
 async function load(){try{R((await support({op:'list'})).rows);E('')}catch(e){E(e.message)}}
 async function submit(e){e.preventDefault();const f=e.currentTarget;B(true);E('');try{await support({op:'create',...Object.fromEntries(new FormData(f))});f.reset();await load()}catch(e){E(e.message)}finally{B(false)}}
 return <section className="pro-account"><details onToggle={e=>{if(e.currentTarget.open&&rows===null)load()}}><summary>Destek taleplerim</summary><p>Bir konu seç. Güvenlik bildirimi için maçtaki oyuncuyu bildir seçeneğini de kullanabilirsin.</p><form onSubmit={submit}><label>Konu<select name="category">{Object.entries(topics).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>{!student&&<label>Açıklama<textarea name="body" rows={3} maxLength={1000} minLength={3} required placeholder="Parola veya kişisel bilgi paylaşmayın."/></label>}<button disabled={busy}>Destek talebi oluştur</button></form>{error&&<p role="alert">{error}</p>}{rows&&<><h3>Talepler</h3>{rows.length?rows.map(r=><div key={r.id}><strong>{topics[r.category]}</strong> · {statuses[r.status]} · {new Date(r.stamp).toLocaleDateString('tr-TR')}</div>):<p>Henüz talep yok.</p>}</>}</details></section>
}
