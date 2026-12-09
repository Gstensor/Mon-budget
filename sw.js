const CACHE='mon-budget-ultimate-shell-3-0-0';
const FILES=['./','./index.html','./style.css','./manifest.webmanifest','./icon-192.png','./icon-512.png','./src/app.mjs','./src/storage.mjs','./src/analytics.mjs','./src/import.mjs'];
const url=p=>new URL(p,self.registration.scope).href;
const shell=new Set(FILES.map(url));
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(async c=>{
  await c.addAll(FILES.map(p=>new Request(url(p),{cache:'reload'})));
  await self.skipWaiting();
})));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const name of await caches.keys()) if(name.startsWith('mon-budget-ultimate-shell-')&&name!==CACHE) await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||(!shell.has(e.request.url)&&!(e.request.mode==='navigate'&&e.request.url.startsWith(self.registration.scope))))return;
  e.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    if(e.request.mode==='navigate') return await cache.match(url('./index.html'))||fetch(e.request);
    return await cache.match(e.request)||fetch(e.request);
  })());
});
