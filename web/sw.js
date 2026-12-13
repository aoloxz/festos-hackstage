// FestOS service worker: tot ce e necesar pentru hartă și aplicație e păstrat local, ca să meargă fără semnal.
const VERSION = 'festos-v31';
const CORE = [
  './site.css', './site.js', './manifest.webmanifest',
  './app/', './app/index.html', './app/app.css',
  './app/js/app.js', './app/js/data.js', './app/js/decor.js', './app/js/heatmap.js', './app/js/store.js', './app/js/art.js', './app/js/ui.js', './app/js/map2d.js', './app/js/map3d.js', './app/js/play.js', './app/js/net.js', './app/js/social.js', './app/js/menu.js', './app/js/nav.js', './app/js/places.js', './app/js/search.js', './app/js/setlists.js', './app/js/hub.js', './app/js/fitart.js', './app/js/fitshare.js', './app/js/fotd.js', './app/js/badwords.js',
  './vendor/three.bundle.min.js', './vendor/three.site.min.js', './vendor/lenis.min.mjs', './vendor/lenis.css', './vendor/jsqr.js', './vendor/qrcode.js',
  './assets/fonts/montserrat-var.woff', './assets/vyra/vyra.webp', './assets/vyra/main.webp', './assets/vyra/pulse.webp', './assets/vyra/eclipse.webp', './assets/vyra/wave.webp', './assets/vyra/solar.webp', './assets/fonts/inter-latin-var.woff2', './assets/fonts/inter-latin-ext-var.woff2',
  './assets/img/logo-white.png', './assets/img/logo-black.png', './assets/img/os-white.png',
  './assets/img/icon-180.png', './assets/img/icon-192.png', './assets/img/icon-512.png', './assets/img/favicon.png',
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Pagini și cod (html/js/css): întâi rețeaua, ca orice update să apară imediat; cache-ul e rezerva fără semnal.
// Imagini, fonturi, modele: din cache instant, actualizate în fundal.
const FRESH = /\.(html|js|mjs|css|webmanifest)$/;
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.startsWith('/api/') || u.pathname.startsWith('/j/') || u.pathname.startsWith('/staff') || u.pathname === '/' || u.pathname === '/index.html') return; // "/" redirecționează spre /app/, îl lasă browserul // date live: mereu din rețea
  const fresh = e.request.mode === 'navigate' || u.pathname.endsWith('/') || FRESH.test(u.pathname);
  e.respondWith(caches.open(VERSION).then(async cache => {
    const hit = await cache.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request, fresh ? { cache: 'no-cache' } : undefined).then(r => { if (r.ok) cache.put(e.request, r.clone()); return r; });
    if (fresh) {
      const timeout = new Promise(res => setTimeout(() => res(hit), 3500));
      return Promise.race([net.catch(() => hit), hit ? timeout : net]).then(r => r || net);
    }
    return hit || net.catch(() => hit);
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(cs => cs[0] ? cs[0].focus() : self.clients.openWindow('./app/')));
});
