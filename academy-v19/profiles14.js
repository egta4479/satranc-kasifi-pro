// The platform supplies this bootstrap from the active, authorized session.
;(()=>{
 const boot=window.__PRO_BOOT__
 delete window.__PRO_BOOT__
 if(!boot){location.replace('/');throw Error('Oturum bilgisi alınamadı.')}
 const guest=boot.scope==='guest',key='kasif-pro:pending:'+boot.key,prefix='kasif-pro:session:'+boot.key+':'
 const valid=k=>/^(sk-[a-z0-9-]+|satranc-kasifi[-a-z0-9]+|pace14|goal16|home14|errors15|guess15|transfer15|depth18|tale18|coach18)$/i.test(k)&&!['sk-family14','sk-sync7','sk-last7'].includes(k)
 let data={...(boot.data||{})},revision=boot.revision,dirty=false,conflict=false,storageError=false,timer,running=false,generation=0,message=guest?'Misafir · kayıtlar bu sekmeyle sınırlı':'Hesap kaydı güncel'
 const canonical=x=>JSON.stringify(Object.entries(x).sort(([a],[b])=>a.localeCompare(b)))
 try{
  const cache=JSON.parse(sessionStorage.getItem(key)||'null')
  if(cache&&typeof cache.data==='object'&&cache.data&&Number.isSafeInteger(cache.revision)){
   if(guest||cache.revision===revision){data=cache.data;dirty=!guest}
   else if(canonical(cache.data)===canonical(data)){sessionStorage.removeItem(key)}
   else{data=cache.data;revision=cache.revision;dirty=true;conflict=true;message='Başka bir cihazda daha yeni kayıt var.'}
  }
 }catch{}
 function persist(){
  try{
   if(guest||dirty)sessionStorage.setItem(key,JSON.stringify({revision,data}))
   else sessionStorage.removeItem(key)
   storageError=false
  }catch{storageError=true}
 }
 let status, retry, exportBtn, discard
 function update(text){
  message=text
  if(status)status.textContent=message+(storageError?' · Sekme yedeği için yeterli alan yok. Ekranı kapatmayın.':'')
  if(retry)retry.hidden=guest||conflict||!dirty
  if(exportBtn)exportBtn.hidden=guest||(!conflict&&!storageError)
  if(discard)discard.hidden=!conflict
  if(status)status.dataset.state=conflict?'warning':dirty?'pending':'ready'
 }
 function schedule(){
  if(guest){persist();update('Misafir · kayıtlar bu sekmeyle sınırlı');return}
  dirty=true;generation++;persist()
  if(conflict){update('Başka bir cihazda daha yeni kayıt var.');return}
  update('Çalışma kaydediliyor…')
  clearTimeout(timer);timer=setTimeout(()=>sync(),650)
 }
 async function sync(keepalive=false){
  clearTimeout(timer)
  if(guest||!dirty||conflict||running)return
  running=true
  const gen=generation,body=JSON.stringify({scope:boot.scope,revision,data})
  try{
   const res=await fetch('/api/pro/save',{method:'POST',headers:{'Content-Type':'application/json'},body,
    keepalive:keepalive&&new Blob([body]).size<60000,credentials:'same-origin'})
   const ack=await res.json()
   if(res.status===409){conflict=true;update(ack.error||'Kayıt çakışması.');return}
   if(!res.ok)throw Error(ack.error||'Çalışma kaydedilemedi.')
   revision=ack.revision
   if(gen===generation)dirty=false
   persist()
   update(dirty?'Yeni değişiklik kaydediliyor…':'Hesap kaydı güncel')
   if(dirty)timer=setTimeout(()=>sync(),250)
  }catch(e){update('Henüz eşitlenmedi · '+e.message)}
  finally{running=false}
 }
 function download(){
  const url=URL.createObjectURL(new Blob([JSON.stringify({format:'kasif-pro-study-v1',data},null,2)],{type:'application/json'}))
  const a=document.createElement('a');a.href=url;a.download='satranc-kasifi-pro-calisma-yedegi.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
 }
 const area={
  getItem(k){return Object.hasOwn(data,k)?data[k]:null},
  setItem(k,v){if(!valid(k))return;v=String(v);if(v.length>3000000)throw Error('Kayıt çok büyük.');if(data[k]===v)return;data[k]=v;schedule()},
  removeItem(k){if(Object.hasOwn(data,k)){delete data[k];schedule()}}
 }
 window.skLocal14=area
 window.skSession14={getItem:k=>sessionStorage.getItem(prefix+k),setItem:(k,v)=>sessionStorage.setItem(prefix+k,v),removeItem:k=>sessionStorage.removeItem(prefix+k)}
 // Legacy view functions use family14, but membership is now the only identity.
 const current={id:'main',name:boot.name||'Öğrenci'}
 window.family14={current,family:()=>({list:[current],active:'main'}),choose(){throw Error('Öğrenci hesabınızı platform üzerinden değiştirin.')}}
 async function importBackup(file){
  if(!guest&&boot.scope!=='personal')throw Error('Okul çalışma alanına kişisel yedek aktarılamaz.')
  if(conflict)throw Error('Önce güncel hesabı açın.')
  if(!file||file.size>5*1024*1024)throw Error('Yedek geçersiz veya 5 MB sınırının üzerinde.')
  const value=JSON.parse(await file.text())
  if(value.format!=='kasif-pro-study-v1'||!value.data||typeof value.data!=='object'||Array.isArray(value.data))throw Error('Geçerli Pro çalışma yedeği değil.')
  const entries=Object.entries(value.data)
  if(entries.length>1000||entries.some(([k,v])=>!valid(k)||typeof v!=='string'||v.length>3000000))throw Error('Yedekte geçersiz kayıt var.')
  if(!confirm('Yedekteki alanlar mevcut çalışma alanında aynı alanların yerine geçecek. Devam edilsin mi?'))return false
  const next={...data,...Object.fromEntries(entries)}
  if(new Blob([JSON.stringify(next)]).size>5*1024*1024)throw Error('Birleşik kayıt 5 MB sınırını aştı.')
  data=next;schedule();await sync();return true
 }
 window.proTraining={scope:boot.scope,mode:boot.mode,guest,sync,download,importBackup}
 function mount(){
  document.body.classList.add('kasif-academy-page')
  const nav=document.createElement('kasif-navigation')
  nav.setAttribute('logged',String(!!boot.logged));nav.setAttribute('account-mode',boot.mode||'');nav.setAttribute('scope',boot.scope)
  const updateNav=()=>{const route=location.hash.slice(1).split(':')[0];nav.setAttribute('active',['settings','parent','vault','device','profiles','studio','pace','offline','sync','tools'].includes(route)?'settings':['skills','tracking','transfer','trends','insights','progress','badges','year','week','errors','weekly','report','measure','validate'].includes(route)?'progress':'academy')}
  updateNav();window.addEventListener('hashchange',updateNav)
  const bar=document.createElement('div');bar.className='pro-study-bar';bar.setAttribute('aria-label','Çalışma kaydı')
  const context=document.createElement('span');context.className='pro-study-context';context.textContent=guest?'Misafir · Akademi':boot.scope==='personal'?'Bireysel çalışma alanı':'Okul çalışma alanı'
  status=document.createElement('span');status.className='pro-study-status';status.setAttribute('role','status')
  retry=document.createElement('button');retry.type='button';retry.textContent='Yeniden kaydet';retry.onclick=()=>sync()
  exportBtn=document.createElement('button');exportBtn.type='button';exportBtn.textContent='Değişiklikleri indir';exportBtn.onclick=download
  discard=document.createElement('button');discard.type='button';discard.textContent='Güncel kaydı aç';discard.onclick=()=>{if(confirm('Eşitlenmemiş değişiklikleri silerek sunucudaki kaydı açmak istiyor musunuz? Önce yedek indirebilirsiniz.')){sessionStorage.removeItem(key);location.reload()}}
  bar.append(context,status,retry,exportBtn,discard);document.body.prepend(nav,bar);update(message)
  if(dirty&&!conflict)sync()
 }
 document.addEventListener('DOMContentLoaded',mount,{once:true})
 window.addEventListener('online',()=>sync())
 window.addEventListener('pagehide',()=>{persist();sync(true)})
 document.addEventListener('visibilitychange',()=>{if(document.hidden){persist();sync(true)}})
})()
