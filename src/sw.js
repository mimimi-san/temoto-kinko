// 初回に全ファイルを端末へ保存し、以後は保存済みのものだけを返す（通信しない）
// 保存前に index.html の版を確かめ、古いものが混ざったら更新を取りやめる
const VERSION = __VERSION__,
  PREFIX = 'temoto-kinko-',
  CACHE = PREFIX + 'v' + VERSION,
  FILES = ['./', 'index.html', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png'];

async function install() {
  const responses = await Promise.all(
    FILES.map(async url => {
      const r = await fetch(new Request(url, { cache: 'reload' }));
      if (!r.ok) throw Error(url);
      return r;
    }),
  );
  for (const r of responses.slice(0, 2))
    if (!(await r.clone().text()).includes('APP_VERSION = ' + VERSION + ',')) throw Error('version');
  const cache = await caches.open(CACHE);
  await Promise.all(FILES.map((url, i) => cache.put(url, responses[i])));
  await self.skipWaiting();
}
async function activate() {
  const names = await caches.keys();
  await Promise.all(names.filter(n => n.startsWith(PREFIX) && n != CACHE).map(n => caches.delete(n)));
  await self.clients.claim();
}
async function respond(request) {
  const cache = await caches.open(CACHE),
    saved = await cache.match(request, { ignoreSearch: true });
  if (saved) return saved;
  if (request.mode == 'navigate') return (await cache.match('index.html')) || new Response('', { status: 504 });
  return new Response('', { status: 504 });
}
self.addEventListener('install', e => e.waitUntil(install()));
self.addEventListener('activate', e => e.waitUntil(activate()));
self.addEventListener('fetch', e => e.respondWith(respond(e.request)));
