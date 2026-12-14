// PHOTAY: працює і з поганим інтернетом. Свіже береться з мережі, а коли її нема — з кешу.
const CACHE = 'lovy-v10';
const SHELL = ['./', 'index.html', 'config.js', 'manifest.json', 'img/icon-192.png', 'img/graffiti.jpg', 'img/sign.jpg', 'img/poster.jpg', 'img/cat.jpg', 'fonts/Univermag.otf', 'fonts/KharkivTone.ttf'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const own = u.origin === location.origin;
  const static3p = /fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/.test(u.host);
  if (!own && !static3p) return; // Supabase і фото завжди наживо
  e.respondWith(fetch(own ? new Request(e.request, { cache: 'no-cache' }) : e.request).then(r => { if (r.ok || r.type === 'opaque') { const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: own }).then(r => r || caches.match('index.html'))));
});
