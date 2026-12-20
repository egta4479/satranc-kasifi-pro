import {useState,useEffect,useRef} from 'react'
import {ArrowLeft,ArrowRight,GraduationCap,Presentation,Users,School,ShieldCheck,BookOpen,KeyRound,Eye,EyeOff} from 'lucide-react'
export const paths=[
 {id:'student',title:'Öğrenciyim',detail:'Satranç öğren ve turnuvalara katıl.',icon:GraduationCap,tone:'mint'},
 {id:'teacher',title:'Öğretmenim',detail:'Sınıflarını ve turnuvalarını yönet.',icon:Presentation,tone:'blue'},
 {id:'parent',title:'Veliyim',detail:'Çocuğunun gelişimini takip et.',icon:Users,tone:'violet'},
 {id:'admin',title:'Okul yöneticisiyim',detail:'Okulunu veya kulübünü oluştur.',icon:School,tone:'amber'},
]
export const roleByPath={student:'Oyuncu',teacher:'Öğretmen',parent:'Veli'}
export const pathByRole={Oyuncu:'student',Öğretmen:'teacher',Veli:'parent'}
function Choice({title,detail,icon:Icon,tone='mint',onClick}){
 return <button type="button" className="entry-choice" onClick={onClick}><span className={'pro-icon '+tone}><Icon/></span><span><strong>{title}</strong><small>{detail}</small></span><ArrowRight className="entry-arrow"/></button>
}
export function Entry({invite,onAuth,onGuest,busy,error,setError}){
 const [stage,S]=useState(invite?'form':'choose'),[path,P]=useState(invite?pathByRole[invite.role]:''),[kind,K]=useState(invite?'join':'personal'),[action,A]=useState('register'),[show,V]=useState(false),[code,C]=useState(invite?.code||''),[handle,H]=useState(''),[nickname,N]=useState(''),[school,SC]=useState(''),[confirmed,CF]=useState(false)
 const heading=useRef(null)
 useEffect(()=>{heading.current?.focus()},[stage,action])
 const begin=(p,k)=>{P(p);K(k);A('register');S('form');setError('');CF(false)}
 const choose=p=>{P(p);if(p==='student'||p==='teacher'){S('route');setError('')}else begin(p,p==='admin'?'create':'join')}
 const login=()=>{S('form');A('login');P('');K('personal');CF(false);setError('')}
 const reset=()=>{A('reset');P('');K('personal');setError('')}
 const back=()=>{setError('');if(stage==='form'&&(path==='student'||path==='teacher')&&!invite){S('route');return}S('choose');P('');K('personal');A('register');CF(false)}
 async function submit(e){
  e.preventDefault();setError('')
  const f=Object.fromEntries(new FormData(e.currentTarget))
  if(action==='register'&&f.password!==f.repeat){setError('Parolalar aynı olmalıdır.');return}
  const payload={op:action,handle,password:f.password}
  if(action==='reset')payload.code=f.recovery
  else if(kind==='join')payload.admission={kind,role:roleByPath[path],name:nickname,code,adultConfirmed:confirmed}
  else if(kind==='create')payload.admission={kind,name:nickname,schoolName:school,adultConfirmed:confirmed}
  else if(action==='register')payload.admission={kind:'personal',adultConfirmed:confirmed}
  await onAuth(payload)
 }
 const formTitle=action==='reset'?'Parolanı yenile':kind==='join'?(action==='login'?'Giriş yap ve okula katıl':'Hesap oluştur ve okula katıl'):kind==='create'?(action==='login'?'Giriş yap ve okul oluştur':'Hesap ve okul oluştur'):action==='login'?'Hesabına giriş yap':'Hesabını oluştur'
 return <div className="entry-layout"><div className="entry-brand-panel"><div className="brand"><img src="/favicon.svg" alt=""/>Satranç Kaşifi <span>Pro</span></div><div className="entry-story"><h1>Satrançta ilk adımın burada.</h1><p>Öğren, antrenman yap ve okulunla birlikte yarış.</p></div><div className="entry-brand-bottom"><BookOpen/> Türkçe dersler · Kişisel antrenman · Okul turnuvaları</div></div>
 <section className="entry-content">
 {stage!=='choose'&&<button className="entry-back" type="button" onClick={back} disabled={busy}><ArrowLeft/> Geri</button>}
 {stage==='choose'?<>
  <h2 ref={heading} tabIndex={-1}>Hoş geldin! Nasıl katılacaksın?</h2><p>Sana uygun başlangıcı seç.</p>
  <div className="entry-choices">{paths.map(x=><Choice key={x.id} {...x} onClick={()=>choose(x.id)}/>)}</div>
  <div className="entry-bottom"><button className="primary" type="button" onClick={login}>Mevcut hesabımla giriş yap <ArrowRight/></button><button className="link" type="button" onClick={onGuest}>Üye olmadan dersleri dene</button></div>
 </>:stage==='route'?<>
  <h2 ref={heading} tabIndex={-1}>{path==='student'?'Nasıl öğrenmek istiyorsun?':'Okuluna nasıl katılacaksın?'}</h2>
  <div className="entry-choices">
   {path==='student'?<Choice title="Kendi başıma öğrenmek istiyorum" detail="Kişisel akademini aç; okul kodu gerekmez." icon={BookOpen} onClick={()=>begin(path,'personal')}/>:<Choice title="Kendi okulumu / kulübümü oluştur" detail="İlk yönetici olarak sınıfları ve üyeleri yönet." icon={School} onClick={()=>begin(path,'create')}/>}
   <Choice title="Davet kodum var" detail={path==='student'?'Öğretmeninin verdiği kodla sınıfına katıl.':'Okul yöneticisinin öğretmen davetiyle katıl.'} icon={KeyRound} tone="blue" onClick={()=>begin(path,'join')}/>
  </div><p className="entry-note">Davet kodun yoksa okulundan istemelisin. Mevcut hesabın varsa yeni hesap açmana gerek yok.</p>
 </>:<>
  <h2 ref={heading} tabIndex={-1}>{formTitle}</h2>
  {path&&<p className="entry-role">{paths.find(x=>x.id===path)?.title}{kind==='join'?' · Davetle katılım':kind==='create'?' · Okul oluşturma':' · Bireysel eğitim'}</p>}
  <form onSubmit={submit} className="entry-form">
   {kind==='join'&&<div className="entry-context"><label>Davet kodu<input value={code} onChange={e=>C(e.target.value)} required maxLength={73} placeholder="Okulundan aldığın kod" autoComplete="off" spellCheck={false}/></label><small>Kod tek kullanımlık ve 7 gün geçerlidir.</small></div>}
   {kind==='create'&&<label>Okul veya kulüp adı<input value={school} onChange={e=>SC(e.target.value)} required minLength={2} maxLength={54}/></label>}
   <label>Kullanıcı adı<input value={handle} onChange={e=>H(e.target.value)} required pattern={'[A-Za-z0-9._\\-]{4,32}'} autoComplete="username" placeholder="Örnek: mavi.at"/>{action==='register'&&<small>4–32 karakter; İngilizce harf, rakam, nokta, alt çizgi veya kısa çizgi.</small>}</label>
   {kind!=='personal'&&<label>Görünen takma ad<input value={nickname} onChange={e=>N(e.target.value)} required minLength={2} maxLength={54} placeholder="Örnek: Mavi At"/><small>Gerçek adını veya iletişim bilgilerini yazma.</small></label>}
   {action==='reset'&&<label>Kurtarma kodu<input name="recovery" required maxLength={42} autoComplete="off"/></label>}
   <label>{action==='reset'?'Yeni parola':'Parola'}<span className="entry-password"><input name="password" required type={show?'text':'password'} minLength={12} maxLength={128} autoComplete={action==='login'?'current-password':'new-password'} placeholder="En az 12 karakter"/><button type="button" aria-label={show?'Parolayı gizle':'Parolayı göster'} onClick={()=>V(!show)}>{show?<EyeOff/>:<Eye/>}</button></span></label>
   {action==='register'&&<label>Parolayı tekrar yaz<input name="repeat" required type={show?'text':'password'} minLength={12} maxLength={128} autoComplete="new-password"/></label>}
   {(action==='register'||kind!=='personal')&&<label className="entry-consent"><input type="checkbox" checked={confirmed} onChange={e=>CF(e.target.checked)} required/><span>{kind==='create'?'Yetişkinim ve bu okul veya kulüp adına işlem yapmaya yetkiliyim.':'Yetişkinim veya bu işlemi velimle birlikte yapıyorum.'}<small>Çocuk hesapları için veli gözetimi gerekir.</small></span></label>}
   {error&&<p role="alert">{error}</p>}
   <button className="primary" type="submit" disabled={busy}>{busy?'İşlem yapılıyor…':formTitle}<ArrowRight/></button>
  </form>
  <div className="entry-bottom">
   {action!=='reset'&&<button className="link" type="button" disabled={busy} onClick={()=>{A(action==='login'?'register':'login');setError('')}}>{action==='login'?'Yeni hesap oluştur':'Zaten hesabım var, giriş yap'}</button>}
   {action==='login'&&kind==='personal'&&<button className="link" type="button" onClick={reset}>Parolamı unuttum</button>}
   {action==='reset'&&<button className="link" type="button" onClick={login}>Girişe dön</button>}
  </div>
 </>}
 <div className="entry-security"><ShieldCheck/> Hesaplar takma adla açılır. E-posta veya gerçek ad gerekmez.</div>
 </section></div>
}
export function JoinExisting({invite,onJoin,onCancel,busy,error}){
 const [code,C]=useState(invite?.code||''),[role,R]=useState(invite?.role||'Oyuncu')
 return <div className="entry-join-overlay"><section className="entry-join"><h2>Okuluna katıl</h2><p>Mevcut hesabınla yeni bir okul üyeliği oluştur.</p><form onSubmit={e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.currentTarget));onJoin({op:'join',code:code.trim().toLowerCase(),name:f.name,expectedRole:role})}}><label>Üyelik türü<select value={role} onChange={e=>R(e.target.value)}><option value="Oyuncu">Öğrenci</option><option>Öğretmen</option><option>Veli</option></select></label><label>Davet kodu<input value={code} onChange={e=>C(e.target.value)} maxLength={73} required autoComplete="off" spellCheck={false}/></label><label>Görünen takma ad<input required name="name" minLength={2} maxLength={54}/></label><label className="entry-consent"><input type="checkbox" required/><span>Yetişkinim veya velimle birlikte katılıyorum.</span></label>{error&&<p role="alert">{error}</p>}<button className="primary" disabled={busy}>{busy?'Katılıyor…':'Okuluma katıl'}</button><button type="button" onClick={onCancel}>Vazgeç</button></form></section></div>
}
