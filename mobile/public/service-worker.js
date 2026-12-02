// The exporter sets REVISION and SHELL_FILES from the files in this build.
const scope = self.registration.scope;
const cachePrefix = `luminary-pwa:${scope}:`;
const cacheName = `${cachePrefix}${REVISION}`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) =>
        cache.addAll(SHELL_FILES.map((file) => new Request(new URL(file, scope), { cache: 'reload' }))),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key.startsWith(cachePrefix) && key !== cacheName).map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request, { cache: 'no-cache' }).catch(async () => {
        const cache = await caches.open(cacheName);
        return (await cache.match(scope)) ?? Response.error();
      }),
    );
    return;
  }

  const relativeUrl = request.url.slice(scope.length);
  if (!relativeUrl.startsWith('_expo/') && !relativeUrl.startsWith('assets/')) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName);
      const cached = await cache.match(request);
      if (cached) return cached;

      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    })(),
  );
});
