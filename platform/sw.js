const cache='kasif-pro-shell-v1.9.1'
const paths=['/','/app.js','/app.css','/favicon.svg','/scene.svg','/manifest.webmanifest','/shell.mjs','/shell.css','/kasif-pieces-v1.woff']
self.addEventListener('install',e=>e.waitUntil(caches.open(cache).then(c=>c.addAll(paths)).then(()=>self.skipWaiting())))
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url)
 if(e.request.method==='GET'&&u.origin===location.origin&&paths.includes(u.pathname)&&!u.search)
  e.respondWith(fetch(e.request).then(async res=>{if(res.ok)await (await caches.open(cache)).put(e.request,res.clone());return res}).catch(()=>caches.match(e.request)))
})

self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('kasif-pro-shell-')&&k!==cache).map(k=>caches.delete(k)))).then(()=>self.clients.claim())))
