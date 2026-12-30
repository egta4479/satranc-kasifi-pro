const cache='kasif-pro-shell-v2.7.0'
const paths=['/','/app.js','/app.css','/favicon.svg','/scene.svg','/manifest.webmanifest','/shell.mjs','/shell.css','/piece-themes.mjs','/piece-theme-model.mjs','/piece-themes.css']
self.addEventListener('install',e=>e.waitUntil(caches.open(cache).then(c=>c.addAll(paths)).then(()=>self.skipWaiting())))
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url)
 if(e.request.method==='GET'&&u.origin===location.origin&&(paths.includes(u.pathname)&&(!u.search||u.pathname==='/piece-themes.css')||u.pathname.startsWith('/piece-assets/')&&!u.search))
  e.respondWith(fetch(e.request).then(async res=>{if(res.ok)await (await caches.open(cache)).put(e.request,res.clone());return res}).catch(()=>caches.match(e.request).then(r=>r||caches.match(u.pathname))))
})

self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('kasif-pro-shell-')&&k!==cache).map(k=>caches.delete(k)))).then(()=>self.clients.claim())))

// User explicitly opens a notification; never accept a call or activate media here.
self.addEventListener('notificationclick',e=>{
 if(!['kasif-call-','kasif-message-'].some(prefix=>e.notification.tag?.startsWith(prefix)))return
 e.notification.close()
 e.waitUntil((async()=>{
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true})
  const current=windows.find(c=>{const u=new URL(c.url);return u.origin===location.origin&&u.searchParams.get('view')==='play'})
  if(current){current.postMessage({type:'kasif-open-active-match',gameId:e.notification.data?.gameId});return current.focus()}
  return self.clients.openWindow('/?view=play'+(e.notification.data?.gameId?'&game='+encodeURIComponent(e.notification.data.gameId):''))
 })())
})
