import {applyBoardAccess} from './board-access.mjs'
import { useState, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import Panel from '../app/panel'
import { SchoolTools, GameTools } from './tools'
import { ProHome, ProSchoolLearning, trainingURL } from './pro-home'
import {PlatformAdmin} from './admin.jsx'
import { Entry, JoinExisting, CreateSchoolExisting } from './onboarding'
import {PlayCenter} from './play.jsx'
import {GuestLeague} from './guest-league.jsx'
import {rootHref} from './shell.mjs'
import {loadPieceTheme} from './piece-themes.mjs'
import { parseInvitation } from '../lib/onboarding.mjs'
import './pro.css'
import '../app/globals.css'
import './school.css'
import './onboarding.css'
import './play.css'
applyBoardAccess()
const params=new URLSearchParams(location.search)
const features = { SchoolTools, GameTools, ProSchoolLearning, trainingURL, GuestLeague }
function Root() {
  const [section,Sec]=useState(params.get('section')||''),[selectedSchool,SS]=useState(params.get('school')||'')
  const [invite, I] = useState(()=>parseInvitation(location.hash))
  const [code, C] = useState(''), [logged, L] = useState(null), [operator, U] = useState(false),
    [accountMode,AM]=useState(null),[canCreate,CC]=useState(false),[creating,CR]=useState(false),
    [guest, G] = useState(new URLSearchParams(location.search).get('guest')==='1'&&!invite),
    [mode, M] = useState(['school','play','admin'].includes(new URLSearchParams(location.search).get('view'))?new URLSearchParams(location.search).get('view'):'home'),
    [err, F] = useState(''), [busy, B] = useState(false), [join, J] = useState(!!invite)
  useEffect(() => {
    if(invite) history.replaceState(null,'',location.pathname+location.search)
    fetch('/api/session').then(x=>x.json()).then(x=>{L(!!x.logged);U(!!x.operator);AM(x.mode||null);CC(!!x.canCreate);if(x.logged)G(false)})
      .catch(()=>{L(false);F('Sunucuya bağlanılamadı. Yeniden deneyebilir veya misafir derslerini açabilirsin.')})
  }, [])
  function openSchool(id) {
    if(id){localStorage.setItem('kasif-active',id);SS(id)}
    Sec('');M('school');history.replaceState(null,'',rootHref({view:'school',school:id||selectedSchool}))
  }
  async function auth(a) {
    B(true);F('')
    try {
      const res=await fetch('/api/auth',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(a)})
      const data=await res.json()
      if(!res.ok){F(data.error||'İşlem tamamlanamadı.');return data}
      if(a.op==='logout'){localStorage.removeItem('kasif-active');sessionStorage.clear();SS('');history.replaceState(null,'','/')}
      loadPieceTheme()
      C(data.recovery||'');L(!!data.logged);U(!!data.operator);AM(data.mode||null);CC(!!data.canCreate);G(false);I(null);J(false);CR(false)
      if(data.school)openSchool(data.school.id)
      else {Sec('');M(data.logged&&data.operator&&data.mode==='staff'&&mode==='admin'?'admin':'home')}
    return data
    }catch(e){F(e.message);return {error:e.message}}finally{B(false)}
  }
  async function joinSchool(a){
    B(true);F('')
    try{
      const r=await fetch('/api/school',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(a)})
      const data=await r.json();if(!r.ok)throw Error(data.error)
      I(null);J(false);CR(false);openSchool(data.id)
    }catch(e){F(e.message)}finally{B(false)}
  }
  function exitApp() {
    if(logged){
      const pending=Object.keys(sessionStorage).some(k=>k.startsWith('kasif-pro:pending:')&&!k.endsWith(':guest'))
      if(pending&&!confirm('Eşitlenmemiş eğitim kaydı bulunabilir. Önce akademiden kaydı tamamlayabilir veya yedek indirebilirsin. Yine de çıkılsın mı?'))return
      auth({op:'logout'})
    }else{G(false);M('home');Sec('');history.replaceState(null,'','/')}
  }
  if(logged===null)return <center>Oturum kontrol ediliyor…</center>
  if(code)return <main className="recovery"><section><h1>Hesabın hazır!</h1><p>Parolanı unutursan bu tek kullanımlık kurtarma koduna ihtiyacın olacak. Kod yalnızca bir kez gösterilir. Varsa velinle güvenli bir yerde sakla.</p><code>{code}</code><button type="button" onClick={()=>navigator.clipboard?.writeText(code)}>Kodu kopyala</button><button className="primary" onClick={()=>C('')}>Kaydettim, devam et</button></section></main>
  const startJoin=()=>{F('');J(true)}
  const startCreate=()=>{if(canCreate&&accountMode==='staff'){F('');CR(true)}}
  if(logged&&creating&&canCreate&&accountMode==='staff')return <CreateSchoolExisting onCreate={joinSchool} onCancel={()=>{CR(false);F('')}} busy={busy} error={err}/>
  if(logged&&join)return <JoinExisting accountMode={accountMode} invite={invite} onJoin={joinSchool} onCancel={()=>{J(false);I(null);F('')}} busy={busy} error={err}/>
  const active=mode==='home'?(section==='settings'?'settings':'home'):mode==='school'?(section==='tournaments'?'tournaments':section==='assignments'&&accountMode==='student'?'academy':'school'):mode
  const navigate=(next)=>{Sec('');M(next);history.replaceState(null,'',rootHref({guest:!logged,view:next}))}
  const frame=content=><div className="kasif-app-frame"><kasif-navigation logged={String(logged)} account-mode={accountMode||''} active={active} school={selectedSchool} scope={mode==='school'&&accountMode==='student'?(section==='assignments'?params.get('return')||'personal':selectedSchool):''}/>{content}</div>
  if(mode==='admin'&&(logged||guest))return logged&&operator&&accountMode==='staff'?<PlatformAdmin exit={exitApp}/>:<main className="pro-content"><h1>Yetki gerekli</h1><p>Bu alan yalnız platform yöneticisine açıktır.</p><a href="/">Ana sayfaya dön</a></main>
  if((logged||guest)&&mode==='home')return frame(<ProHome logged={logged} accountMode={accountMode} canCreate={canCreate} operator={operator} openSchool={openSchool} openPlay={()=>navigate('play')} joinSchool={startJoin} createSchool={startCreate} exit={exitApp} initialSettings={section==='settings'}/>)
  if((logged||guest)&&mode==='play')return frame(<PlayCenter logged={logged} accountMode={accountMode} home={()=>navigate('home')} exit={exitApp}/>)
  if(logged||guest)return frame(<><Panel logged={logged} accountMode={accountMode} canCreate={canCreate} joinSchool={startJoin} createSchool={startCreate} features={features} play={()=>navigate('play')} exit={exitApp} home={()=>navigate('home')} entryPage={section==='tournaments'?1:section==='assignments'?5:0} requestedAssignment={params.get('assignment')||''} returnScope={params.get('return')||'personal'} requestedSchool={selectedSchool} onSchoolChange={id=>{SS(id);history.replaceState(null,'',rootHref({view:'school',school:id,section:section==='tournaments'?'tournaments':section==='assignments'?'assignments':'',assignment:id===selectedSchool?params.get('assignment')||'':'',returnScope:params.get('return')||''}))}} onSectionChange={p=>{const next=p===1?'tournaments':p===5?'assignments':'';Sec(next);history.replaceState(null,'',rootHref({guest:!logged,view:'school',school:logged?(localStorage.getItem('kasif-active')||selectedSchool):'',section:next}))}}/>{err&&<p role="alert">{err}</p>}</>)
  return <Entry operatorLogin={mode==='admin'} invite={mode==='admin'?null:invite} onAuth={auth} busy={busy} error={err} setError={F} onGuest={()=>{G(true);M('home');Sec('');I(null);J(false);history.replaceState(null,'',rootHref({guest:true}))}}/>
}
createRoot(document.getElementById('root')).render(<Root/>)
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{})
