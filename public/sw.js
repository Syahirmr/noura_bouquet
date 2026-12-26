const STATIC_CACHE = "noura-static-v2";
const PRECACHE_ASSETS = [
  "/offline",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/images/logo.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== STATIC_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type !== "PURGE_THEME_CACHE") return;

  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) =>
          caches.open(key).then((cache) =>
            cache.keys().then((requests) =>
              Promise.all(
                requests
                  .filter((req) => {
                    const reqUrl = new URL(req.url);
                    return (
                      reqUrl.pathname === "/manifest.webmanifest" ||
                      reqUrl.pathname === "/" ||
                      reqUrl.pathname === "/expenses" ||
                      reqUrl.pathname === "/materials" ||
                      reqUrl.pathname === "/orders" ||
                      reqUrl.pathname === "/pin" ||
                      req.mode === "navigate"
                    );
                  })
                  .map((req) => cache.delete(req)),
              ),
            ),
          ),
        ),
      ),
    ),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Finance & theme-safe: NEVER intercept or cache API routes, PIN auth screen, or dynamic manifest
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname === "/pin" ||
    url.pathname === "/manifest.webmanifest"
  ) {
    return;
  }

  // Navigation requests: network-only, falling back to /offline when offline
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() => caches.match("/offline")),
    );
    return;
  }

  // Static brand icons & images: stale-while-revalidate
  if (
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/images/")
  ) {
    event.respondWith(
      caches.open(STATIC_CACHE).then((cache) =>
        cache.match(request).then((cached) => {
          const networkPromise = fetch(request)
            .then((response) => {
              if (response && response.ok) {
                cache.put(request, response.clone());
              }
              return response;
            })
            .catch(() => cached);

          return cached || networkPromise;
        }),
      ),
    );
  }
});
