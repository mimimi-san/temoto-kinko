// 初回に全ファイルを端末へ保存し、以後は保存済みのものだけを返す（通信しない）
// 保存前に index.html の版を確かめ、古いものが混ざったら更新を取りやめる
const V=23,C='temoto-kinko-v'+V,F=['./','index.html','manifest.webmanifest','icon-180.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const got=await Promise.all(F.map(async u=>{const r=await fetch(new Request(u,{cache:'reload'}));if(!r.ok)throw Error(u);return r}));
  for(const r of got.slice(0,2))if(!(await r.clone().text()).includes('VER='+V+','))throw Error('version');
  const c=await caches.open(C);await Promise.all(F.map((u,i)=>c.put(u,got[i])));await self.skipWaiting()})()));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('temoto-kinko-')&&n!=C).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>e.respondWith(caches.open(C).then(async c=>await c.match(e.request,{ignoreSearch:true})||(e.request.mode=='navigate'&&await c.match('index.html'))||new Response('',{status:504}))));
