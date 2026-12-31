/* Cubby service worker — versioned cache-first app shell */
const CACHE_VERSION = 'cubby-shell-v16';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './js/app.js',
  './js/schema.js',
  './js/items.js',
  './js/query.js',
  './js/db.js',
  './js/io.js',
  './js/stats.js',
  './js/pwa.js',
  './js/sync-logic.js',
  './js/sync.js',
  './js/history.js',
  './js/auth.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
];

function scopedUrl(path) {
  return new URL(path, self.registration.scope).href;
}

function isUncachedAPI(url) {
  const path = url.pathname || '';
  if (path === '/healthz' || path.endsWith('/healthz')) return true;
  if (path.includes('/api/')) return true;
  return false;
}

async function precacheShell() {
  const cache = await caches.open(CACHE_VERSION);
  await Promise.all(APP_SHELL.map(async (path) => {
    const url = scopedUrl(path);
    /* Bypass the HTTP cache so install cannot mix a new index.html with an old app.js. */
    const response = await fetch(url, { cache: 'reload', redirect: 'follow' });
    if (!response.ok) {
      throw new Error(`Precache failed for ${path}: ${response.status}`);
    }
    /* Store a plain 200 even if the host redirected /index.html to /. */
    const body = await response.blob();
    const headers = new Headers(response.headers);
    await cache.put(url, new Response(body, {
      status: 200,
      statusText: 'OK',
      headers,
    }));
  }));
}

self.addEventListener('install', (event) => {
  event.waitUntil(precacheShell().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_VERSION).map((key) => caches.delete(key))),
    ).then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  /* /api and /healthz are the sync server. Never cache them, including GET pulls. */
  if (isUncachedAPI(url)) {
    event.respondWith(fetch(request));
    return;
  }

  if (request.method !== 'GET') return;

  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic' && !response.redirected) {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => {
          if (request.mode === 'navigate') {
            return caches.match(scopedUrl('./'));
          }
          return caches.match(request);
        });
    }),
  );
});
