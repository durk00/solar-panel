// SOLAR PANEL · OPENS WITHOUT INTERNET (Dec 8, 2026).
// The readings are all Bluetooth; only the page itself comes from GitHub. This keeps a copy of the
// page on the Chromebook: with internet it fetches the newest version (and saves it), without
// internet it opens the saved copy.
const CACHE = 'solarhub-v14';
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', 'index.html', 'console.css', 'place.js', 'voice.js', 'protocols.js', 'link.js', 'console.js', 'wheel.js', 'ticker.js', 'odometer.js', 'radar.js', 'radar.css', 'anker.js', 'chargewatch.js', 'ankercard.js', 'clouds.js', 'alerts.js', 'wxpage.js', 'recover.js', 'anker.css', 'clouds.css', 'manifest.json', 'icon-192.png', 'icon-512.png'])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html'))));
});
