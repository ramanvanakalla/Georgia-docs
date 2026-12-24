const CACHE = 'georgia-trip-v15';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'data.bin'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(async k => {
      // carry the latest documents over from the old cache so nothing is lost offline
      const old = await caches.open(k), d = await old.match('data.bin');
      if (d) await (await caches.open(CACHE)).put('data.bin', d);
      return caches.delete(k);
    })))
    .then(() => self.clients.claim()));
});

// Offline-first: answer from the phone's copy instantly, refresh it in the background.
// "data.bin?fresh=..." is the page asking explicitly for the newest documents: network only, then saved.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  const isData = url.pathname.endsWith('/data.bin');

  if (isData && url.searchParams.has('fresh')) {
    e.respondWith(fetch(url.pathname, { cache: 'no-store' }).then(async res => {
      if (res.ok) await (await caches.open(CACHE)).put('data.bin', res.clone());
      return res;
    }));
    return;
  }

  const key = isData ? 'data.bin' : (url.pathname.endsWith('/') ? './' : e.request);
  e.respondWith(caches.open(CACHE).then(async c => {
    const cached = await c.match(key, { ignoreSearch: true });
    const net = fetch(e.request, { cache: 'no-cache' }).then(res => {
      if (res.ok) c.put(key, res.clone());
      return res;
    }).catch(() => null);
    if (cached) { if (!isData) e.waitUntil(net); return cached; }
    return (await net) || (await c.match('index.html')) || Response.error();
  }));
});
