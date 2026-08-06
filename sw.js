/* Osmosis service worker — the free "mobile app": shell cached for instant
 * loads, data network-first so editions stay fresh, offline fallback to the
 * last cached edition. */

const VERSION = "osmosis-v4";
const SHELL = [
  "./",
  "index.html",
  "channel.html",
  "archive.html",
  "about.html",
  "newsletter.html",
  "styles.css",
  "background.svg",
  "site.js",
  "app.js",
  "archive.js",
  "newsletter.js",
  "icon.svg",
  "manifest.webmanifest",
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;

  // data: network-first, fall back to cache when offline
  if (url.pathname.includes("/data/")) {
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(e.request, copy));
          return res;
        })
        .catch(() => caches.match(e.request))
    );
    return;
  }

  // shell: cache-first, refresh in the background
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((cached) => {
      const fresh = fetch(e.request)
        .then((res) => {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(e.request, copy));
          return res;
        })
        .catch(() => cached);
      return cached || fresh;
    })
  );
});
