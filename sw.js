// Opens with no signal: newest version first, the saved copy after 3 seconds or when offline. Photos are kept apart.
const CACHE = 'found-it-v19', FILES = ['./', './index.html', './style.css', './app.js', './search.js', './list.js', './house.js', './photo.js', './doors.js', './look.js', './photomap.js', './library.js', './books.js', './games.js', './bring.js', './fill.js', './keep.js', './words.js', './titles.js', './reader.html?v=3', './qr.js', './supabase.js', './manifest.webmanifest', './icon-192.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => /^found-it-v/.test(k) && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const net = fetch(e.request).then((r) => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(CACHE).then((x) => x.put(e.request, c))); } return r; });
  const saved = () => caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true }));
  e.respondWith(Promise.race([net, new Promise((ok) => setTimeout(ok, 3000)).then(saved).then((m) => m || net)]).catch(() => saved().then((m) => m || Response.error())));
});
