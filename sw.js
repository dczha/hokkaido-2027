const CACHE_PREFIX = 'hokkaido-2027-';
const CACHE_NAME = CACHE_PREFIX + 'v28';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './vendor/leaflet.js',
  './vendor/leaflet.css'
];
const OPTIONAL_ASSETS = [
  './assets/hero.jpg',
  './assets/shirahige.jpg',
  './assets/otaru.jpg',
  './assets/sapporo_date.jpg',
  './assets/onsen.jpg?v=3',
  './assets/handbook-curry.jpg',
  './assets/handbook-blue-canal.jpg',
  './assets/handbook-shirahige.jpg',
  './assets/handbook-issin.jpg',
  './assets/handbook-yusen.jpg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(ASSETS);
      await Promise.allSettled(OPTIONAL_ASSETS.map((asset) => cache.add(asset)));
      await self.skipWaiting();
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;

  const cache = caches.open(CACHE_NAME).catch(() => null);
  const isPage = request.mode === 'navigate';
  const url = new URL(request.url);
  const index = new URL('./index.html', self.registration.scope);
  const home = new URL('./', self.registration.scope);
  const isItinerary = isPage && (url.pathname === home.pathname || url.pathname === index.pathname);
  const key = isItinerary ? index.href : request;
  const network = fetch(request).catch(() => null);
  // Keep the fetch alive if a weak connection made us show the saved page first.
  event.waitUntil(network.then(async (res) => {
    if (res?.status !== 200) return;
    // Clone before the caller can consume a streamed response.
    const copy = res.clone();
    const current = await cache;
    if (current) await current.put(key, copy);
  }).catch(() => {}));

  event.respondWith((async () => {
    const current = await cache;
    const saved = await current?.match(key).catch(() => null);
    if (!saved) return (await network) || Response.error();
    // Local photos and core assets can be used immediately; refresh in the background.
    if (!isPage) return saved;
    let timer;
    try {
      const res = await Promise.race([network, new Promise(resolve => {
        timer = setTimeout(() => resolve(null), 1800);
      })]);
      return res && res.status < 500 ? res : saved;
    } finally {
      clearTimeout(timer);
    }
  })());
});
