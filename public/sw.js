/*
 * Grove Ticket service worker. Deliberately small:
 * - App assets (scripts, styles, icons, photos) are cached so the installed app opens fast.
 * - Pages always come from the network, so tickets, orders and anything personal are never stored here.
 *   If the network is down, navigation shows the /offline screen instead of the browser's error page.
 * - Nothing from /api, payments or the video room is touched.
 * Bump VERSION to drop old caches after changing this file.
 */
const VERSION = "v1";
const ASSETS = `gt-assets-${VERSION}`;
const SHELL = `gt-shell-${VERSION}`;
const OFFLINE_URL = "/offline";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((cache) => cache.addAll([OFFLINE_URL, "/pwa/icon-192.png", "/pwa/icon-512.png"]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("gt-") && k !== ASSETS && k !== SHELL).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function isAsset(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/pwa/") ||
    url.pathname.startsWith("/brand/") ||
    url.pathname.startsWith("/images/")
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match(OFFLINE_URL).then((r) => r || Response.error())));
    return;
  }

  if (isAsset(url)) {
    // Cache first: build files are content-hashed, and brand images rarely change.
    event.respondWith(
      caches.open(ASSETS).then(async (cache) => {
        const hit = await cache.match(request);
        if (hit) return hit;
        const res = await fetch(request);
        if (res.ok) cache.put(request, res.clone());
        return res;
      }),
    );
  }
});
