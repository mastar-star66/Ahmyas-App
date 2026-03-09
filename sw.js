// ─────────────────────────────────────────────────────────────
//  Ahmya PWA — Service Worker
//  Caches all shell assets on install so the app works offline.
//  On fetch, tries the cache first and falls back to the network.
// ─────────────────────────────────────────────────────────────

const CACHE_NAME = 'ahmya-v1';

// Every file the app shell needs to run without a network connection.
const SHELL_ASSETS = [
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
  './banner-icon.png',
  // Google Fonts are fetched at runtime; we pre-cache the stylesheet URL
  // that the browser will request on first load.
  'https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,700;1,400&family=Lora:wght@400;500&family=Fira+Mono&display=swap'
];

// ── Install ──────────────────────────────────────────────────
// Pre-cache the shell. `waitUntil` keeps the SW in the
// "installing" state until every file is stored.
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      // addAll fetches and stores each URL atomically.
      return cache.addAll(SHELL_ASSETS);
    })
  );
  // Take control of open pages immediately without waiting for reload.
  self.skipWaiting();
});

// ── Activate ─────────────────────────────────────────────────
// Delete any old caches from previous SW versions so stale
// files don't accumulate on the user's device.
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key => key !== CACHE_NAME)
          .map(key => caches.delete(key))
      )
    )
  );
  // Claim all clients so this SW controls pages instantly.
  self.clients.claim();
});

// ── Fetch ────────────────────────────────────────────────────
// Cache-first strategy: return from cache when possible,
// fall back to network, and store any successful network
// response for future offline use.
self.addEventListener('fetch', event => {
  // Only handle GET requests; skip cross-origin POSTs etc.
  if (event.request.method !== 'GET') return;

  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached;   // Cache hit — instant response

      // Cache miss — go to network
      return fetch(event.request)
        .then(response => {
          // Only cache valid responses (status 200, basic/cors).
          // Opaque responses (status 0) from cross-origin might be
          // errors, so we store them only for font requests.
          if (
            response &&
            response.status === 200 &&
            (response.type === 'basic' || response.type === 'cors')
          ) {
            const cloned = response.clone();
            caches.open(CACHE_NAME).then(cache =>
              cache.put(event.request, cloned)
            );
          }
          return response;
        })
        .catch(() => {
          // If network also fails and it's a navigation request,
          // return the cached index.html as the offline fallback.
          if (event.request.mode === 'navigate') {
            return caches.match('./index.html');
          }
        });
    })
  );
});
