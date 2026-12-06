const prefix = 'arc-os@' + self.registration.scope + '|';
const version = prefix + '4a1db0a29c851d99';
const files = ["index.html","app.css","app.js","commands.js","reactor.js","dtrf.svg","icon-180.png","icon-192.png","icon-512.png","manifest.webmanifest"];
const scope = new URL(self.registration.scope);
self.addEventListener('install', (e) =>
  e.waitUntil(
    caches
      .open(version)
      .then((c) => c.addAll(files.map((f) => new Request(new URL(f, scope), { cache: 'reload' })))),
  ),
);
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (
          (name.startsWith(prefix) && name !== version) ||
          name === 'arc-os-' + self.registration.scope + '-v1'
        )
          await caches.delete(name);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (
    e.request.method !== 'GET' ||
    url.origin !== scope.origin ||
    !url.pathname.startsWith(scope.pathname)
  )
    return;
  const file = url.pathname.slice(scope.pathname.length) || 'index.html';
  if (files.includes(file))
    e.respondWith(
      caches
        .open(version)
        .then(async (c) => (await c.match(new URL(file, scope))) || fetch(e.request)),
    );
});
