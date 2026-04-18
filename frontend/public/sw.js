// CropGuard service worker.
// Strategy:
//   - App shell + static assets: cache-first.
//   - API GETs: network-first, fall back to cache.
//   - Images: cache-first.
//   - Push: show notification.
//   - Sync: handled in the page via BroadcastChannel (fetch-based flush).

const VERSION = "v1";
const SHELL_CACHE = `cropguard-shell-${VERSION}`;
const API_CACHE = `cropguard-api-${VERSION}`;
const IMG_CACHE = `cropguard-img-${VERSION}`;

const SHELL_URLS = [
  "/",
  "/analyze",
  "/history",
  "/fields",
  "/alerts",
  "/scout",
  "/manifest.json",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_URLS).catch(() => {})),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => ![SHELL_CACHE, API_CACHE, IMG_CACHE].includes(k))
          .map((k) => caches.delete(k)),
      ),
    ),
  );
  self.clients.claim();
});

function isApiRequest(url) {
  return url.pathname.startsWith("/api/") || url.pathname.startsWith("/public/");
}

function isImageRequest(req) {
  return req.destination === "image";
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (isApiRequest(url)) {
    event.respondWith(networkFirst(request, API_CACHE));
    return;
  }
  if (isImageRequest(request)) {
    event.respondWith(cacheFirst(request, IMG_CACHE));
    return;
  }
  // Next.js static chunks + HTML — cache-first with background update.
  event.respondWith(cacheFirst(request, SHELL_CACHE));
});

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) {
    fetch(request).then((res) => { if (res.ok) cache.put(request, res.clone()); }).catch(() => {});
    return cached;
  }
  try {
    const res = await fetch(request);
    if (res.ok) cache.put(request, res.clone());
    return res;
  } catch (err) {
    const fallback = await cache.match("/");
    return fallback || new Response("Offline", { status: 503 });
  }
}

async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(request);
    if (res.ok) cache.put(request, res.clone());
    return res;
  } catch (err) {
    const cached = await cache.match(request);
    if (cached) return cached;
    throw err;
  }
}

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data?.text() ?? "" }; }
  const title = data.title || "CropGuard";
  const options = {
    body: data.body || "You have a new alert.",
    icon: "/icons/icon-192.svg",
    badge: "/icons/icon-192.svg",
    data: { url: data.url || "/alerts" },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url || "/alerts";
  event.waitUntil(
    clients.matchAll({ type: "window" }).then((list) => {
      for (const c of list) {
        if (c.url.includes(url) && "focus" in c) return c.focus();
      }
      if (clients.openWindow) return clients.openWindow(url);
    }),
  );
});

// Background Sync: broadcast a flush signal; the page handles the actual upload.
self.addEventListener("sync", (event) => {
  if (event.tag === "cropguard-flush") {
    event.waitUntil(
      (async () => {
        const all = await self.clients.matchAll({ includeUncontrolled: true });
        for (const c of all) c.postMessage({ type: "flush-offline-queue" });
      })(),
    );
  }
});
