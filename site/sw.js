/*
 * Offline support. Network first, so a new deployment shows up on the next
 * load; the cached copy is used when the network fails or is slow.
 * All URLs are relative to this file, so any repository subpath works.
 */
const PREFIX = 'ev-charge-walk-planner:';
const CACHE = `${PREFIX}v1`;
const NETWORK_TIMEOUT_MS = 2500;
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/styles.css',
  './icons/icon.svg',
  './js/config.js',
  './js/datetime.js',
  './js/main.js',
  './js/messages.js',
  './js/timeline.js',
  './js/view.js',
  './js/engine/charging-model.js',
  './js/engine/planner.js',
  './js/engine/validation.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  // Cache storage is shared by every site on the same github.io domain: only remove our own.
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;

  const network = fetchAndStore(request);
  event.waitUntil(network.catch(() => {}));
  event.respondWith(respond(request, network));
});

async function fetchAndStore(request) {
  const response = await fetch(request);
  if (response.ok) {
    const copy = response.clone();
    const cache = await caches.open(CACHE);
    await cache.put(request, copy);
  }
  return response;
}

async function respond(request, network) {
  const cached = async () => (await caches.open(CACHE)).match(request, { ignoreSearch: true });
  const slow = new Promise((resolve) => setTimeout(resolve, NETWORK_TIMEOUT_MS)).then(cached);
  try {
    return (await Promise.race([network, slow])) ?? (await network);
  } catch {
    return (await cached()) ?? Response.error();
  }
}
