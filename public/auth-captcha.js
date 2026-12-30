import '/auth-altcha.js'
const box=document.getElementById('captcha'),status=document.getElementById('status')
function send(token){
 status.textContent=token?'Doğrulama tamamlandı.':'Doğrulama yenilenmeli.'
 if(window.parent!==window)window.parent.postMessage({type:'kasif-captcha',token,action:box.dataset.action},location.origin)
 else if(token)location.replace(location.origin+'/auth-captcha-done#'+encodeURIComponent(token))
}
box.addEventListener('verified',event=>{
 const token=event.detail?.payload
 if(typeof token==='string'&&token.length<=4096)send(token)
})
box.addEventListener('expired',()=>send(''))
box.addEventListener('statechange',event=>{
 if(event.detail?.state==='verifying')status.textContent='Güvenlik kontrolü yapılıyor…'
 if(event.detail?.state==='error')send('')
})
