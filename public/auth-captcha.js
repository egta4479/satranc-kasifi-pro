const box=document.getElementById('captcha'),status=document.getElementById('status')
function send(token){
 status.textContent=token?'Doğrulama tamamlandı.':'Doğrulama yenilenmeli.'
 if(window.parent!==window)window.parent.postMessage({type:'kasif-captcha',token,action:box.dataset.action},box.dataset.parent)
 else if(token)location.replace(location.origin+'/auth-captcha-done#'+encodeURIComponent(token))
}
window.addEventListener('load',()=>{
 if(!window.turnstile){status.textContent='Doğrulama hizmeti yüklenemedi. Sayfayı yenileyin.';return}
 turnstile.render(box,{sitekey:box.dataset.sitekey,action:box.dataset.action,language:'tr',size:box.clientWidth<300?'compact':'flexible',callback:send,'expired-callback':()=>send(''),'error-callback':()=>{send('');return false}})
})
