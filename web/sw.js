// FestOS service worker: tot ce e necesar pentru hartă și aplicație e păstrat local, ca să meargă fără semnal.
const VERSION = 'festos-v3';
const CORE = [
  './', './index.html', './site.css', './site.js', './manifest.webmanifest',
  './app/', './app/index.html', './app/app.css',
  './app/js/app.js', './app/js/data.js', './app/js/store.js', './app/js/art.js', './app/js/ui.js', './app/js/map2d.js', './app/js/map3d.js', './app/js/play.js', './app/js/net.js',
  './vendor/three.bundle.min.js', './vendor/three.site.min.js', './vendor/lenis.min.mjs', './vendor/lenis.css',
  './assets/fonts/inter-latin-var.woff2', './assets/fonts/inter-latin-ext-var.woff2',
  './assets/img/logo-white.png', './assets/img/logo-black.png', './assets/img/os-white.png',
  './assets/img/icon-180.png', './assets/img/icon-192.png', './assets/img/icon-512.png', './assets/img/favicon.png',
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// stale-while-revalidate: răspunde instant din cache, actualizează în fundal când e semnal
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.startsWith('/api/') || u.pathname.startsWith('/j/') || u.pathname.startsWith('/staff')) return; // date live: mereu din rețea
  e.respondWith(caches.open(VERSION).then(async cache => {
    const hit = await cache.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok) cache.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(cs => cs[0] ? cs[0].focus() : self.clients.openWindow('./app/')));
});
