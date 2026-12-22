// Makes the start page installable and lets it open without a connection: pages and pictures come from the
// network (always the newest version) and are kept for the moments there is none. The party stream and the
// status are never cached. A page is kept once per path, without its query (/?party=CODE is the start page too): one copy, always the newest.
const CACHE = "spieleabend-start-v2";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin || /^\/(party\/|g\/|admin|status\.json)/.test(url.pathname)) return;
  const key = req.mode === "navigate" ? url.pathname : req;
  e.respondWith(
    fetch(req).then((res) => {
      if (res.ok && res.type === "basic") { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(key, copy)).catch(() => {}); }
      return res;
    }).catch(() => caches.match(key, { ignoreSearch: true }).then((hit) => hit || (req.mode === "navigate" ? caches.match("/") : undefined) || Response.error()))
  );
});
