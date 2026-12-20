import { useState, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import Panel from '../app/panel'
import { SchoolTools, GameTools } from './tools'
import { ProHome, ProSchoolLearning, trainingURL } from './pro-home'
import './pro.css'
import '../app/globals.css'
import './school.css'
const features = { SchoolTools, GameTools, ProSchoolLearning, trainingURL }
function Root() {
  const [reset, X] = useState(false),
    [code, C] = useState('')
  const [logged, L] = useState(null),
    [operator, U] = useState(false),
    [register, R] = useState(false),
    [guest, G] = useState(new URLSearchParams(location.search).get('guest')==='1'),
    [mode, M] = useState(new URLSearchParams(location.search).get('view')==='school'?'school':'home'),
    [err, F] = useState(''),
    [busy, B] = useState(false)
  useEffect(() => {
    fetch('/api/session')
      .then((x) => x.json())
      .then((x) => { L(x.logged); U(!!x.operator) })
      .catch(() => {
        L(false)
        G(true)
      })
  }, [])
  async function login(ev) {
    ev?.preventDefault()
    B(true)
    F('')
    try {
      let a = ev
        ? {
            ...Object.fromEntries(new FormData(ev.currentTarget)),
            op: reset ? 'reset' : register ? 'register' : 'login',
          }
        : { op: 'logout' }
      let res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(a),
      })
      let data = await res.json()
      if (!res.ok) throw Error(data.error)
      if (!ev) {
        localStorage.removeItem('kasif-active')
        sessionStorage.clear()
      }
      C(data.recovery || '')
      X(false)
      R(false)
      G(false)
      if(!data.logged)M('home')
      L(!!data.logged)
      U(!!data.operator)
    } catch (e) {
      F(e.message)
    } finally {
      B(false)
    }
  }
  if (logged === null) return <center>Oturum kontrol ediliyor…</center>
  if (code)
    return (
      <main className="recovery">
        <section>
          <h1>Kurtarma kodunu sakla</h1>
          <p>
            Bu kod yalnızca bir kez gösterilir. Parolanı unutursan yeni parola belirlemek için bu kod gerekir.
            Kodu güvenli bir yere kaydet ve kimseyle paylaşma.
          </p>
          <code>{code}</code>
          <button className="primary" onClick={() => C('')}>
            Kaydettim, devam et
          </button>
        </section>
      </main>
    )
  function openSchool(id) {
    if(id)localStorage.setItem('kasif-active',id)
    M('school')
  }
  function exitApp() {
    if(logged){
      const pending=Object.keys(sessionStorage).some(k=>k.startsWith('kasif-pro:pending:')&&!k.endsWith(':guest'))
      if(pending&&!confirm('Eşitlenmemiş eğitim kaydı bulunabilir. Çıkış yapmadan önce akademiden kaydı tamamlayabilir veya yedek indirebilirsin. Yine de çıkılsın mı?'))return
      login()
    }else{G(false);M('home')}
  }
  if ((logged || guest) && mode==='home')
    return <ProHome logged={logged} operator={operator} openSchool={openSchool} exit={exitApp}/>
  if (logged || guest)
    return (
      <>
        <Panel logged={logged} features={features} exit={exitApp} home={()=>M('home')} />
        {err && <p role="alert">{err}</p>}
      </>
    )
  return (
    <div className="welcome">
      <div className="loginArt">
        <div className="brand">
          <img src="/favicon.svg" alt="" />
          Satranç Kaşifi Pro
        </div>
        <h1>Satrançta kendi yolunu çiz.</h1>
        <p>Bireysel antrenman, okul eğitimi ve turnuvalar tek hesapta.</p>
      </div>
      <section>
        <h2>{reset ? 'Parolamı yenile' : register ? 'Hesap oluştur' : 'Hesabına giriş yap'}</h2>
        <p>Bireysel çalışabilir veya okulunun davet koduyla kulübe katılabilirsin.</p>
        <form onSubmit={login}>
          <label>
            Kullanıcı adı
            <input
              name="handle"
              required
              pattern={'[A-Za-z0-9._\\-]{4,32}'}
              autoComplete="username"
              placeholder="Örnek: mavi.at"
            />
          </label>
          <small>4–32 karakter. İngilizce harfler, rakam, nokta, alt çizgi veya kısa çizgi kullan.</small>
          {reset && (
            <label>
              Tek kullanımlık kurtarma kodu
              <input required name="code" autoComplete="off" maxLength={42} />
            </label>
          )}
          <label>
            {reset ? 'Yeni parola' : 'Parola'}
            <input
              name="password"
              required
              type="password"
              minLength="12"
              maxLength="128"
              placeholder="En az 12 karakter"
              autoComplete={register || reset ? 'new-password' : 'current-password'}
            />
          </label>
          {register && (
            <small>
              Gerçek adını yazma. Çocuk hesaplarını veli gözetiminde oluşturun. Hesabını açtıktan sonra
              kurtarma kodunu sakla.
            </small>
          )}
          {err && <p role="alert">{err}</p>}
          <button className="primary" disabled={busy}>
            {reset ? 'Parolayı değiştir' : register ? 'Hesap oluştur' : 'Giriş yap'}
          </button>
        </form>
        {!register && (
          <button
            className="link"
            onClick={() => {
              X(!reset)
              F('')
            }}
          >
            {reset ? 'Oturum açmaya dön' : 'Parolamı unuttum'}
          </button>
        )}
        <button
          className="link"
          onClick={() => {
            X(false)
            R(!register)
            F('')
          }}
        >
          {register ? 'Mevcut hesabımla giriş yap' : 'Yeni hesap oluştur'}
        </button>
        <button onClick={() => { G(true); M('home') }}>Üye olmadan dersleri dene →</button>
      </section>
    </div>
  )
}
createRoot(document.getElementById('root')).render(<Root />)
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {})
