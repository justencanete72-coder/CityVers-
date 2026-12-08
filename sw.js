/* CITYVERSE Service Worker — Phase 1
 * Rules:
 *  - Never cache authenticated responses or API/WebSocket requests.
 *  - Network-first for navigation, cache-first for static assets.
 */
const CACHE = 'cityverse-v1';
const PRECACHE = ['/', '/index.html', '/manifest.json', '/public/icons/icon.svg'];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Never touch private / live traffic
  if (url.pathname.startsWith('/api/') ||
      url.pathname.startsWith('/colyseus') ||
      url.pathname.startsWith('/matchmake') ||
      url.pathname.startsWith('/auth')) return;
  if (req.headers.get('authorization')) return;

  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match('/index.html')));
    return;
  }

  e.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res.ok && url.origin === location.origin) {
          const clone = res.clone();
          caches.open(CACHE).then((c) => c.put(req, clone));
        }
        return res;
      }).catch(() => Response.error());
    })
  );
});