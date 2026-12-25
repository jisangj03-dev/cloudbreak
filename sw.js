// Network first; the cached copy takes over when the hall Wi-Fi dies.
const FILES = ['./', 'index.html', 'board.html', 'style.css', 'icon.svg', 'clouds.webp',
  ...['main', 'rules', 'sky', 'audio', 'initials', 'rank', 'event', 'store', 'board'].map((f) => `src/${f}.js`),
  ...['archivo-black-400-normal', 'inter-tight-latin-700-normal', 'jetbrains-mono-latin-500-normal'].map((f) => `fonts/${f}.woff2`)];
const CACHE = 'cloudbreak-9';

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((reply) => {
        const copy = reply.clone();
        if (reply.ok) e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy)));
        return reply;
      })
      .catch(async () => (await caches.match(e.request, { ignoreSearch: true })) ?? Response.error()),
  );
});
