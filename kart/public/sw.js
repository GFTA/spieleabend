// Offline cache for the app shell (only active when served over HTTPS).
const CACHE = "kart-v1";
const FILES = ["./", "index.html", "fonts.css", "kit.css", "skins.css", "room-ui.css", "avatars.js", "progress.js", "profile.js", "skins.js", "kit.js", "room-ui.js", "home-ui.js", "three.min.js", "track.js", "tracks.js", "builder.js", "tracks2.js", "race.js", "game.js", "sound.js", "models.js", "dangers.js", "dangers2.js", "figures.js", "surface.js", "post.js", "scenery.js", "lands.js", "lands2.js", "lands3.js", "lands4.js", "life.js", "chaos.js", "world.js", "app.js", "manifest.webmanifest", "icon.svg", "icon-180.png", "icon-192.png", "icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== "kart-sound").map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (/\/sound\//.test(url.pathname)) return; // sound.js keeps these itself
  if (e.request.method !== "GET" || /\/(info|ws|kart-server)$/.test(url.pathname)) return;
  // network first so updates arrive; cache as fallback (also keeps Google Fonts)
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res.ok || res.type === "opaque") { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
