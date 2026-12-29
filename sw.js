// 初回に全ファイルを端末へ保存し、以後は保存済みのものだけを返す（通信しない）
const C='temoto-kinko-v4',F=['./','index.html','manifest.webmanifest','icon-180.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('temoto-kinko-')&&n!=C).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>e.respondWith(caches.open(C).then(async c=>await c.match(e.request,{ignoreSearch:true})||(e.request.mode=='navigate'&&await c.match('index.html'))||new Response('',{status:504}))));
