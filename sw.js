/*
 * Service worker: dzięki niemu Planer działa bez internetu po instalacji na telefonie.
 * Strategia „najpierw sieć”: gdy jest internet, zawsze dostajesz najnowszą wersję;
 * bez internetu — ostatnią zapisaną.
 *
 * PRZY KAŻDEJ PUBLIKACJI podbij numer w CACHE. Zmiana tego pliku to sygnał „jest nowa wersja”:
 * telefon pobiera nowego service workera, a aplikacja sama się przeładowuje (app.js).
 * Po dodaniu lub usunięciu pliku zaktualizuj też listę ASSETS.
 */
const CACHE = 'planer-v11';
const ASSETS = [
  './', './index.html', './style.css', './manifest.webmanifest',
  './js/theme.js', './js/utils.js', './js/parse.js', './js/store.js', './js/views/tasks.js', './js/views/day.js', './js/views/calendar.js', './js/views/side.js', './js/views/trip.js', './js/views/lists.js', './js/ics.js', './js/import.js', './js/app.js',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
];

/*
 * GitHub Pages każe przeglądarce trzymać pliki 10 minut bez pytania (Cache-Control: max-age=600),
 * więc zwykły fetch() mógłby oddać starą kopię. 'no-cache' = zawsze zapytaj serwer, czy plik się zmienił
 * (gdy nie — serwer odpowiada krótko „bez zmian”, nic się nie pobiera ponownie).
 * Żądania nawigacji (otwarcie strony) nie dają się kopiować z nowymi opcjami, więc budujemy je od adresu.
 */
const fresh = req => fetch(req.mode === 'navigate'
  ? new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' })
  : new Request(req, { cache: 'no-cache' }));

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(ASSETS.map(url => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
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
    fresh(e.request)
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
