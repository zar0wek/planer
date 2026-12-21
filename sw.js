/*
 * Service worker: dzięki niemu Planer działa bez internetu po instalacji na telefonie.
 * Strategia „najpierw sieć”: gdy jest internet, zawsze dostajesz najnowszą wersję;
 * bez internetu — ostatnią zapisaną. Po zmianie listy plików podbij numer CACHE.
 */
const CACHE = 'planer-v2';
const ASSETS = [
  './', './index.html', './style.css', './manifest.webmanifest',
  './js/utils.js', './js/parse.js', './js/store.js', './js/views/day.js', './js/views/lists.js', './js/app.js',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then(res => {
        // Zapisujemy tylko poprawne odpowiedzi — błąd (np. 404) nie może nadpisać dobrej kopii offline.
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./index.html')))
  );
});
