// Pro deliberately never caches authenticated learning records or bootstrap scripts.
self.addEventListener('install',()=>self.skipWaiting())
self.addEventListener('activate',event=>event.waitUntil(self.registration.unregister()))
