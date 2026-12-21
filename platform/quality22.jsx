import {useEffect,useState} from 'react'
async function req(a){const r=await fetch('/api/quality',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(a)});const j=await r.json();if(!r.ok)throw Error(j.error||'İşlem tamamlanamadı.');return j}
const status={pending:'Bekliyor',paid:'Ödeme doğrulandı',cancelled:'İptal',approved:'Onaylı',revision:'Düzeltme gerekli'}
export function Subscription({school,operator=false}){
 const [rows,R]=useState(null),[error,E]=useState(''),[busy,B]=useState(false)
 async function load(){try{R((await req({op:'orders',school})).rows)}catch(e){E(e.message)}}
 useEffect(()=>{load()},[school])
 async function submit(a){E('');B(true);try{await req(a);await load()}catch(e){E(e.message)}finally{B(false)}}
 return <section><h2>{operator?'Kurumsal abonelik talepleri':'Kurumsal abonelik'}</h2><p>Lisans talebi ve banka/fatura yoluyla manuel ödeme doğrulama. Burada kart bilgisi alınmaz, ödeme tahsil edilmez.</p>
 {!operator&&<form onSubmit={e=>{e.preventDefault();submit({op:'request',school,...Object.fromEntries(new FormData(e.currentTarget))})}}><label>Plan<select name="plan"><option>Okul</option><option>Kulüp</option></select></label><label>Öğrenci kontenjanı<input name="seats" type="number" min="1" max="10000" defaultValue="30" required/></label><label>Süre<select name="days"><option value="30">30 gün</option><option value="365">365 gün</option></select></label><button disabled={busy||rows?.some(r=>r.status==='pending')}>Abonelik talebi oluştur</button></form>}
 {error&&<p role="alert">{error}</p>}{rows===null?<p>Yükleniyor…</p>:!rows.length?<p>Henüz talep yok.</p>:rows.map(r=><article key={r.id} className="play-policy"><b>{operator?r.name+' · ':''}{r.plan} · {r.seats} öğrenci · {r.days} gün</b><p>{status[r.status]} · {new Date(r.created).toLocaleDateString('tr-TR')}</p>{r.amount_minor!==null&&<p>Doğrulanan tutar: {(r.amount_minor/100).toLocaleString('tr-TR',{style:'currency',currency:'TRY'})}</p>}
 {operator&&r.status==='pending'&&<form onSubmit={e=>{e.preventDefault();if(window.confirm('Ödemenin kurum hesabına ulaştığını doğruladınız mı? Lisans etkinleşecektir.'))submit({op:'confirm',id:r.id,...Object.fromEntries(new FormData(e.currentTarget))})}}><label>Doğrulanan tutar (kuruş)<input type="number" min="1" max="1000000000" name="amountMinor" required/></label><label>Tekil belge/ödeme referansı<input name="reference" minLength="4" maxLength="80" required/></label><button disabled={busy}>Ödemeyi doğrula ve lisansı etkinleştir</button><button type="button" disabled={busy} onClick={()=>submit({op:'cancel',id:r.id})}>Talebi iptal et</button></form>}</article>)}</section>
}
export function ContentReview(){
 const [kind,K]=useState('lesson'),[query,Q]=useState(''),[page,P]=useState(0),[data,D]=useState(null),[error,E]=useState(''),[busy,B]=useState(false)
 useEffect(()=>{let live=true;req({op:'catalog',kind,query,page}).then(v=>live&&D(v)).catch(e=>live&&E(e.message));return()=>{live=false}},[kind,query,page])
 async function mark(item,form){B(true);E('');try{await req({op:'review',id:item.id,hash:item.hash,...form});D(await req({op:'catalog',kind,query,page}))}catch(e){E(e.message)}finally{B(false)}}
 return <section><h2>Antrenör içerik denetimi</h2><p>Gerçek antrenörün inceleme sonucunu kaydedin. İçerik değişirse önceki onay geçersiz sayılır. Bu kayıt tek başına antrenör kimliğini doğrulamaz.</p>
 {data&&<p>Bekleyen: {data.summary.pending} · Onaylı: {data.summary.approved} · Düzeltme: {data.summary.revision}</p>}
 <label>İçerik türü<select value={kind} onChange={e=>{K(e.target.value);P(0)}}><option value="lesson">Dersler</option><option value="puzzle">Bulmacalar</option></select></label><label>Ara<input value={query} onChange={e=>{Q(e.target.value);P(0)}}/></label>{error&&<p role="alert">{error}</p>}
 {data?.items.map(t=><details key={t.id}><summary>{t.title} · {status[t.status]}</summary><p>İçerik kimliği: {t.id}</p><p>Konum: <code>{t.fen}</code></p><p>Çözüm: {t.line.join(" ")}</p>{t.steps.map((x,i)=><p key={i}>{x}</p>)}<form key={t.hash+t.status+t.note} onSubmit={e=>{e.preventDefault();mark(t,Object.fromEntries(new FormData(e.currentTarget)))}}><label>Sonuç<select name="status" defaultValue={t.status==='revision'?'revision':'approved'}><option value="approved">Onayla</option><option value="revision">Düzeltme gerekli</option></select></label><label>Antrenörün değerlendirme notu<textarea name="note" defaultValue={t.note} minLength={5} maxLength={1000} required/></label><button disabled={busy}>Değerlendirmeyi kaydet</button></form></details>)}
 <button disabled={!page} onClick={()=>P(n=>n-1)}>Önceki</button><button disabled={!data||(page+1)*20>=data.total} onClick={()=>P(n=>n+1)}>Sonraki</button></section>
}

export function PilotStudy({school,groups}){
 const [rows,R]=useState([]),[err,E]=useState(''),[busy,B]=useState(false)
 async function load(){try{R((await req({op:'pilotList',school})).rows)}catch(e){E(e.message)}}
 useEffect(()=>{load()},[school])
 async function save(e){e.preventDefault();B(true);E('');try{await req({op:'pilotSave',school,...Object.fromEntries(new FormData(e.currentTarget))});await load()}catch(e){E(e.message)}finally{B(false)}}
 return <details><summary>Pilot eğitim ölçümü</summary><p>Aynı en az 5 öğrenciye öncesinde ve sonrasında eşdeğer 10 soruluk ölçüm uygulayın. Yalnız grup toplamını kaydedin; öğrenci adı veya bireysel puan girilmez. Sonuçlar nedensel etki kanıtı değildir.</p>
 {groups.length>0&&<form onSubmit={save}><label>Sınıf<select name="group">{groups.map(g=><option key={g}>{g}</option>)}</select></label><label>Ölçüm<select name="phase"><option value="baseline">Ön test</option><option value="followup">Son test</option></select></label><label>Aynı katılımcı sayısı<input type="number" min="5" max="100" name="n" required/></label><label>10 sorunun toplam doğru sayısı<input type="number" min="0" max="1000" name="correct" required/></label><button disabled={busy}>Grup sonucunu kaydet</button></form>}
 {err&&<p role="alert">{err}</p>}{groups.map(g=>{const a=rows.find(x=>x.grp===g&&x.phase==='baseline'),b=rows.find(x=>x.grp===g&&x.phase==='followup');return a||b?<p key={g}>{g}: Ön test {a?Math.round(a.correct/a.cohort_n*10)+'%':'—'} · Son test {b?Math.round(b.correct/b.cohort_n*10)+'%':'—'}{a&&b?' · Değişim: '+((b.correct-a.correct)/a.cohort_n*10).toFixed(1)+' yüzde puan':''}</p>:null})}</details>
}
