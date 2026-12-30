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
function Captcha({url,action,revision,onToken}){
 const frame=useRef(null)
 useEffect(()=>{
  if(!url)return
  const origin=new URL(url).origin
  if(origin!==location.origin)return
  const listen=e=>{if(e.origin===origin&&e.source===frame.current?.contentWindow&&e.data?.type==='kasif-captcha'&&e.data.action===action&&typeof e.data.token==='string')onToken(e.data.token)}
  window.addEventListener('message',listen);return()=>window.removeEventListener('message',listen)
 },[url,action,onToken,revision])
 if(!url||new URL(url,location.origin).origin!==location.origin)return <p role="status">Güvenlik doğrulama hizmeti henüz hazır değil.</p>
 return <iframe ref={frame} key={revision} title="Güvenlik doğrulaması" src={url+'?action='+action} style={{border:0,width:'100%',height:160}}/>
}
export function Entry({invite,onAuth,onGuest,busy,error,setError,operatorLogin=false}){
 const [stage,S]=useState(operatorLogin?'form':invite?'form':'choose'),[path,P]=useState(operatorLogin?'admin':invite?pathByRole[invite.role]:''),[kind,K]=useState(!operatorLogin&&invite?'join':'personal'),[action,A]=useState(operatorLogin?'login':'register'),[show,V]=useState(false),[code,C]=useState(invite?.code||''),[handle,H]=useState(''),[nickname,N]=useState(''),[school,SC]=useState(''),[confirmed,CF]=useState(false)
 const [settings,Settings]=useState(null),[email,E]=useState(''),[emailCode,EC]=useState(''),[verification,VC]=useState(''),[captchaRequired,CR]=useState(false),[captchaToken,CT]=useState(''),[captchaRevision,REV]=useState(0),[sending,Sending]=useState(false),[emailStatus,ES]=useState('')
 const heading=useRef(null)
 const renewCaptcha=()=>{CT('');REV(x=>x+1)}
 const resetVerification=()=>{VC('');EC('');ES('');renewCaptcha()}
 useEffect(()=>{fetch('/api/auth/settings').then(r=>r.json()).then(Settings).catch(()=>Settings({}))},[])
 useEffect(()=>{resetVerification();CR(false)},[action,path,kind,stage])
 async function sendCode(){
  if(!captchaToken||!email||!handle)return
  Sending(true);setError('');ES('')
  try{
   const r=await fetch('/api/auth',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'registerStart',handle,email,captchaToken})})
   const d=await r.json();if(!r.ok)throw Error(d.error||'Kod gönderilemedi.')
   VC(d.verificationId);EC('');ES('Kod gönderildi. E-postanı ve spam klasörünü kontrol et. Kod 10 dakika geçerli.')
  }catch(e){setError(e.message)}finally{Sending(false);renewCaptcha()}
 }
 useEffect(()=>{heading.current?.focus()},[stage,action])
 const begin=(p,k)=>{P(p);K(k);A('register');S('form');setError('');CF(false)}
 const choose=p=>{P(p);S('route');setError('')}
 const login=(p='')=>{S('form');A('login');P(operatorLogin?'admin':typeof p==='string'?p:'');K('personal');CF(false);setError('')}
 const reset=()=>{A('reset');P('');K('personal');setError('')}
 const back=()=>{if(operatorLogin){location.assign('/');return}setError('');if(stage==='form'&&path&&!invite){S('route');return}S('choose');P('');K('personal');A('register');CF(false)}
 async function submit(e){
  e.preventDefault();setError('')
  const f=Object.fromEntries(new FormData(e.currentTarget))
  if(action==='register'&&f.password!==f.repeat){setError('Parolalar aynı olmalıdır.');return}
  const payload={op:action,handle,password:f.password}
  if(operatorLogin)payload.expectedOperator=true
  if(action==='register'){payload.email=email;payload.verificationId=verification;payload.emailCode=emailCode}
  if(action==='login'&&captchaRequired)payload.captchaToken=captchaToken
  if(action==='register'&&path==='student')payload.showUsername=f.showUsername==='on'
  if(action==='login'&&path)payload.expectedMode=path==='student'?'student':path==='parent'?'parent':'staff'
  if(action==='reset')payload.code=f.recovery
  else if(kind==='join')payload.admission={kind,role:roleByPath[path],name:nickname,code,adultConfirmed:confirmed}
  else if(kind==='create')payload.admission={kind,name:nickname,schoolName:school,adultConfirmed:confirmed}
  else if(action==='register')payload.admission={kind:'personal',adultConfirmed:confirmed}
  const result=await onAuth(payload)
  if(action==='login'&&result?.code==='CAPTCHA_REQUIRED')CR(true)
  if(action==='login'&&result?.error)renewCaptcha()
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
  <h2 ref={heading} tabIndex={-1}>{path==='student'?'Satranç yolculuğun':path==='teacher'?'Öğretmen girişi':path==='parent'?'Veli girişi':'Okul yöneticisi girişi'}</h2>
  <div className="entry-choices">
    <Choice title="Mevcut hesabımla giriş yap" detail="Kullanıcı adın ve parolanla devam et." icon={KeyRound} onClick={()=>login(path)}/>
    {path==='student'&&<Choice title="Bireysel öğrenci hesabı aç" detail="Okul kodu gerekmeden satranç öğren." icon={BookOpen} onClick={()=>begin(path,'personal')}/>}
    {path==='admin'?<Choice title="Okul veya kulübümü kaydet" detail="Kurum hesabı ve okulunu birlikte oluştur." icon={School} onClick={()=>begin(path,'create')}/>:<Choice title="Davet koduyla kayıt ol" detail={path==='student'?'Öğretmeninden aldığın kodla sınıfına katıl.':path==='teacher'?'Okul yöneticisinden öğretmen daveti iste.':'Çocuğuna ait veli davetini kullan.'} icon={GraduationCap} tone="blue" onClick={()=>begin(path,'join')}/>}
  </div><p className="entry-note">{path==='student'?'Öğrenci hesabın yalnızca kendi eğitim ve maç alanını açar.':path==='admin'?'Kurum yönetimi ayrı bir hesap gerektirir.':'Öğrenci, veli ve kurum hesapları birbirinden ayrıdır.'}</p>
 </>:<>
  <h2 ref={heading} tabIndex={-1}>{operatorLogin&&action==='login'?'Platform yöneticisi girişi':formTitle}</h2>
  {path&&!operatorLogin&&<p className="entry-role">{paths.find(x=>x.id===path)?.title}{kind==='join'?' · Davetle katılım':kind==='create'?' · Okul oluşturma':action==='login'?' · Mevcut hesap':' · Bireysel eğitim'}</p>}
  <form onSubmit={submit} className="entry-form">
   {kind==='join'&&<div className="entry-context"><label>Davet kodu<input value={code} onChange={e=>C(e.target.value)} required maxLength={73} placeholder="Okulundan aldığın kod" autoComplete="off" spellCheck={false}/></label><small>Kod tek kullanımlık ve 7 gün geçerlidir.</small></div>}
   {kind==='create'&&<label>Okul veya kulüp adı<input value={school} onChange={e=>SC(e.target.value)} required minLength={2} maxLength={54}/></label>}
   <label>Kullanıcı adı<input value={handle} onChange={e=>{H(e.target.value);if(verification)resetVerification()}} required pattern={'[A-Za-z0-9._\\-]{4,32}'} autoComplete="username" placeholder="Örnek: mavi.at"/>{action==='register'&&<small>4–32 karakter; İngilizce harf, rakam, nokta, alt çizgi veya kısa çizgi.</small>}</label>
   {action==='register'&&path==='student'&&<label className="entry-consent"><input type="checkbox" name="showUsername" defaultChecked/><span>Kullanıcı adım maçlarda görünsün<small>Rakiplerin ve izinli sıralamalardaki oyuncular bu adı görebilir. Gerçek ad, telefon veya başka kişisel bilgi kullanma.</small></span></label>}
   {kind!=='personal'&&<label>Görünen takma ad<input value={nickname} onChange={e=>N(e.target.value)} required minLength={2} maxLength={54} placeholder="Örnek: Mavi At"/><small>Gerçek adını veya iletişim bilgilerini yazma.</small></label>}
   {action==='reset'&&<label>Kurtarma kodu<input name="recovery" required maxLength={42} autoComplete="off"/></label>}
   <label>{action==='reset'?'Yeni parola':'Parola'}<span className="entry-password"><input name="password" required type={show?'text':'password'} minLength={action==='login'?1:12} maxLength={128} autoComplete={action==='login'?'current-password':'new-password'} placeholder="En az 12 karakter"/><button type="button" aria-label={show?'Parolayı gizle':'Parolayı göster'} onClick={()=>V(!show)}>{show?<EyeOff/>:<Eye/>}</button></span></label>
   {action==='register'&&<label>Parolayı tekrar yaz<input name="repeat" required type={show?'text':'password'} minLength={12} maxLength={128} autoComplete="new-password"/></label>}
   {(action==='register'||kind!=='personal')&&<label className="entry-consent"><input type="checkbox" checked={confirmed} onChange={e=>CF(e.target.checked)} required/><span>{kind==='create'?'Yetişkinim ve bu okul veya kulüp adına işlem yapmaya yetkiliyim.':'Yetişkinim veya bu işlemi velimle birlikte yapıyorum.'}<small>Çocuk hesapları için veli gözetimi gerekir.</small></span></label>}
   {action==='register'&&<section className="entry-context">
    <label>E-posta adresi<input type="email" value={email} onChange={e=>{E(e.target.value);if(verification)resetVerification()}} required autoComplete="email" maxLength={254}/></label>
    <small>Veli e-postası da kullanılabilir. E-posta adresi diğer oyunculara gösterilmez.</small>
    {!verification&&<><Captcha url={settings?.captchaUrl} action="register" revision={captchaRevision} onToken={CT}/><button type="button" onClick={renewCaptcha} disabled={sending||busy}>Doğrulamayı yenile</button></>}
    {verification&&<><label>6 haneli doğrulama kodu<input value={emailCode} onChange={e=>EC(e.target.value.replace(/\D/g,'').slice(0,6))} required pattern="[0-9]{6}" inputMode="numeric" autoComplete="one-time-code"/></label><button type="button" onClick={resetVerification} disabled={busy||sending}>Yeni kod iste</button></>}
    {!verification&&<button type="button" disabled={sending||busy||!captchaToken||!email||!/^[a-zA-Z0-9._-]{4,32}$/.test(handle.trim())||!settings?.registrationAvailable} onClick={sendCode}>{sending?'Gönderiliyor…':'E-posta doğrulama kodu gönder'}</button>}
    {emailStatus&&<p role="status">{emailStatus}</p>}
    {settings&&!settings.registrationAvailable&&<p role="status">Kayıt hizmeti hazır değil. Yöneticinle iletişime geç.</p>}
   </section>}
   {action==='login'&&captchaRequired&&<section className="entry-context"><p>Güvenliğin için doğrulamayı tamamla.</p><Captcha url={settings?.captchaUrl} action="login" revision={captchaRevision} onToken={CT}/><button type="button" onClick={renewCaptcha} disabled={busy}>Doğrulamayı yenile</button></section>}
   {error&&<p role="alert">{error}</p>}
   <button className="primary" type="submit" disabled={busy||sending||(action==='register'&&(!verification||emailCode.length!==6))||(action==='login'&&captchaRequired&&!captchaToken)}>{busy?'İşlem yapılıyor…':formTitle}<ArrowRight/></button>
  </form>
  <div className="entry-bottom">
   {!operatorLogin&&action!=='reset'&&<button className="link" type="button" disabled={busy} onClick={()=>{if(action==='login'&&kind==='personal'&&path!=='student'){setError('');if(path)S('route');else S('choose')}else{A(action==='login'?'register':'login');setError('')}}}>{action==='login'?'Yeni hesap oluştur':'Zaten hesabım var, giriş yap'}</button>}
   {action==='login'&&kind==='personal'&&<button className="link" type="button" onClick={reset}>Parolamı unuttum</button>}
   {action==='reset'&&<button className="link" type="button" onClick={login}>Girişe dön</button>}
  </div>
 </>}
 <div className="entry-security"><ShieldCheck/> {operatorLogin?'Yalnız yetkilendirilmiş platform yöneticisi giriş yapabilir.':'Yeni hesaplar e-posta doğrulamasıyla açılır. Gerçek ad gerekmez.'}</div>
 </section></div>
}
export function JoinExisting({invite,accountMode,onJoin,onCancel,busy,error}){
 const fixed=accountMode==='staff'?'Öğretmen':accountMode==='parent'?'Veli':'Oyuncu'
 const [code,C]=useState(invite?.role===fixed?invite.code:'')
 const incompatible=invite&&invite.role!==fixed
 return <div className="entry-join-overlay"><section className="entry-join"><h2>Okuluna katıl</h2><p>{fixed==='Oyuncu'?'Öğrenci davet kodunla sınıfına katıl.':fixed==='Veli'?'Veli davetini kullanarak çocuğunu bağla.':'Kurum davetinle okuluna katıl.'}</p>{incompatible&&<p role="alert">Bu davet mevcut hesabının türüne uygun değil. Doğru davetle devam et veya çıkış yapıp ayrı hesap kullan.</p>}<form onSubmit={e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.currentTarget));onJoin({op:'join',code:code.trim().toLowerCase(),name:f.name,expectedRole:fixed})}}><label>Davet kodu<input value={code} onChange={e=>C(e.target.value)} maxLength={73} required autoComplete="off" spellCheck={false}/></label><label>Görünen takma ad<input required name="name" minLength={2} maxLength={54}/></label><label className="entry-consent"><input type="checkbox" required/><span>Yetişkinim veya velimle birlikte katılıyorum.</span></label>{error&&<p role="alert">{error}</p>}<button className="primary" disabled={busy}>{busy?'Katılıyor…':'Okuluma katıl'}</button><button type="button" onClick={onCancel}>Vazgeç</button></form></section></div>
}
export function CreateSchoolExisting({onCreate,onCancel,busy,error}){
 return <div className="entry-join-overlay"><section className="entry-join"><h2>Yeni okul oluştur</h2><form onSubmit={e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.currentTarget));onCreate({op:'create',name:f.name,nick:f.nick})}}><label>Okul veya kulüp adı<input name="name" required minLength={2} maxLength={54}/></label><label>Yönetici takma adı<input name="nick" required minLength={2} maxLength={54}/></label>{error&&<p role="alert">{error}</p>}<button className="primary" disabled={busy}>Okulu oluştur</button><button type="button" onClick={onCancel}>Vazgeç</button></form></section></div>
}
