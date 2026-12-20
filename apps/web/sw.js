/* The build puts `self.ASSETS` (every file of the build, as paths from the scope) and `self.CACHE`
   (named after their content) in front of this file, so a new build is a new worker. It replaces the worker
   `legacy/` registered at the same path: same scope, same `SKIP_WAITING` message, its caches deleted. */

const CDN_HOSTS = new Set(["fonts.googleapis.com", "fonts.gstatic.com"]);
const BYPASS =
  /(firestore\.googleapis\.com|googleapis\.com|identitytoolkit|securetoken|firebaseinstallations|accounts\.google\.com|apis\.google\.com|\/__\/auth\/)/;
const bypass = (url) => BYPASS.test(url.href) && url.hostname !== "fonts.googleapis.com";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(self.CACHE)
      .then((cache) => cache.addAll(self.ASSETS.map((u) => new Request(u, { cache: "reload" })))),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== self.CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") void self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (bypass(url)) return;
  if (req.mode === "navigate") {
    const scope = new URL(self.registration.scope);
    const start = url.pathname === scope.pathname || url.pathname === `${scope.pathname}index.html`;
    if (url.origin === scope.origin && start)
      event.respondWith(
        caches
          .open(self.CACHE)
          .then(async (cache) => (await cache.match("./index.html")) ?? fetch(req)),
      );
    return;
  }
  if (url.origin !== self.location.origin && !CDN_HOSTS.has(url.hostname)) return;
  event.respondWith(
    (async () => {
      const cached = await caches.match(req, { ignoreVary: true });
      if (cached) return cached;
      const res = await fetch(req);
      if (res.ok && (res.type === "basic" || res.type === "cors")) {
        const cache = await caches.open(self.CACHE);
        void cache.put(req, res.clone());
      }
      return res;
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((all) => (all[0] ? all[0].focus() : self.clients.openWindow("./"))),
  );
});
