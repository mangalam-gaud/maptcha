// Maptcha site service worker: cache-first for same-origin statics,
// network-first for navigations with cache fallback. Bump CACHE when assets
// change. External (CDN) requests are never intercepted.
// NOTE: navigation falls back to the cached page for the exact URL first,
// keeping /guide.html offline-capable instead of serving the home page.
const CACHE = 'maptcha-static-v3';
const PRECACHE = [
  '/', '/index.html', '/guide.html', '/offline.html', '/style.css', '/app.js', '/motion.js',
  '/logo.svg', '/favicon.svg', '/screenshot.png', '/og.png', '/icon-192.png', '/icon-512.png',
  '/site.webmanifest', '/robots.txt', '/sitemap.xml', '/llms.txt', '/sw.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cachedPage = await caches.match(request);
        return cachedPage || (await caches.match('/index.html')) || caches.match('/offline.html');
      }),
    );
    return;
  }
  event.respondWith(caches.match(request).then((hit) => hit || fetch(request).then((res) => {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(request, copy));
    return res;
  })));
});
