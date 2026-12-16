'use strict';
const prefix='quran-reader-pwa:'+new URL(self.registration.scope).pathname+':';
const cacheName=prefix+'aa10e67ec9117f9a';
const resources=["./assets/AMIRI-OFL.txt","./assets/amiri-quran.ttf","./assets/icon-192.png","./assets/icon-512.png","./data/TANZIL-NOTICE.txt","./data/quran.json","./index.html","./manifest.webmanifest","./src/app.js","./src/audio.js","./src/gestures.js","./src/model.js","./src/navigation.js","./src/oval.js","./src/preferences.js","./src/render.js","./src/settings.js","./src/style.css","./src/themes.js"];
const canonical=new Set(resources.map(p=>new URL(p,self.registration.scope).href));
const index=new URL('./index.html',self.registration.scope).href;

self.addEventListener('install',event=>{
  event.waitUntil(caches.open(cacheName).then(c=>c.addAll(resources)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys
    .filter(k=>k.startsWith(prefix)&&k!==cacheName).map(k=>caches.delete(k))))
    .then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  const {request}=event;
  if(request.method!=='GET') return;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin||!url.href.startsWith(self.registration.scope)) return;
  const doc=url.pathname===new URL(self.registration.scope).pathname||url.pathname===new URL(index).pathname;
  if(request.mode==='navigate'&&doc){
    event.respondWith(caches.open(cacheName).then(async c=>(await c.match(index))||fetch(request)));
  }else if(canonical.has(url.href)){
    event.respondWith(caches.open(cacheName).then(async c=>(await c.match(request))||fetch(request)));
  }
});
