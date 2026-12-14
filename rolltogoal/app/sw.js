// Gemaakt door publish.mjs: niet met de hand bewerken.
const CACHE_NAME = 'roll-to-goal-mxns6wm6';
const ASSETS = [
  "./",
  "./assets/index-BgIFfINm.js",
  "./assets/index-bVU4tLCN.css",
  "./assets/web-CTD2bvBL.js",
  "./assets/web-Qm0ACaXx.js",
  "./fonts/figtree-latin-ext.woff2",
  "./fonts/figtree-latin.woff2",
  "./fonts/OFL-Figtree.txt",
  "./icon.svg",
  "./icons/apple-touch-icon.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./index.html",
  "./manifest.webmanifest"
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

// Network-first met offline cache-fallback: altijd de nieuwste versie bij verbinding.
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true }))
  );
});
