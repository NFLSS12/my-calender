const CACHE_NAME = 'mycal-pwa-v61';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './nfl_2026_data.js',
  './ncaa_2026_data.js',
  './f1_2026_2027_data.js',
  './f2_f3_2026_2027_data.js',
  './sf_2027_data.js',
  './supergt_2027_data.js',
  './formulae_2027_data.js',
  './wec_2027_data.js',
  './indycar_2027_data.js',
  './imsa_2027_data.js',
  './nascar_2026_2027_data.js',
  './wrc_2027_data.js',
  './gt_race_2027_data.js',
  './cycling_2027_data.js',
  './motogp_2026_2027_data.js',
  './jp_college_2026_data.js',
  './data.js',
  './app.js',
  './manifest.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.ok && event.request.url.startsWith(self.location.origin)) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return res;
      })
      .catch(() =>
        caches.match(event.request).then((hit) => hit || caches.match(event.request, { ignoreSearch: true }))
      )
  );
});
