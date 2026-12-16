// SOLAR PANEL · OPENS WITHOUT INTERNET (Dec 8, 2026).
// The readings are all Bluetooth; only the page itself comes from GitHub. This keeps a copy of the
// page on the Chromebook: with internet it fetches the newest version (and saves it), without
// internet it opens the saved copy.
const CACHE = 'solarhub-v45';
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', 'index.html', 'console.css', 'place.js', 'voice.js', 'rdsettings.js', 'protocols.js', 'link.js', 'console.js', 'wheel.js', 'ticker.js', 'odometer.js', 'radar.js', 'radar.css', 'anker.js', 'chargewatch.js', 'ankercard.js', 'clouds.js', 'alerts.js', 'wxpage.js', 'recover.js', 'countdown.js', 'dropwatch.js', 'arch.js', 'voicetest.js', 'anker.css', 'clouds.css', 'arch.css', 'magnify.js', 'magnify.css', 'manifest.json', 'icon-192.png', 'icon-512.png'])).then(() => self.skipWaiting()));
});
// Dec 10, William: offline it came up in an old layout. Each file was being saved once per version
// (console.css?v=23, ?v=24, ...) and offline the oldest copy won. Now there's one saved copy per file,
// always the newest, and old caches are cleared out.
const plain = (req) => { const u = new URL(req.url); u.search = ''; if (u.pathname.endsWith('/')) u.pathname += 'index.html'; return u.href; };
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(plain(e.request), copy)); }
    return r;
  }).catch(() => caches.match(plain(e.request)).then((r) => r || caches.match(e.request, { ignoreSearch: true })).then((r) => r || caches.match(new URL('index.html', self.registration.scope).href))));
});
