// Offline cache for the app shell (only active when served over HTTPS).
const CACHE = "minigolf-v1";
const FILES = ["./", "index.html", "fonts.css", "kit.css", "skins.css", "room-ui.css", "avatars.js", "progress.js", "profile.js", "skins.js", "kit.js", "room-ui.js", "home-ui.js", "audio.js", "three.min.js", "course.js", "site.js", "bay.js", "trail.js", "wood.js", "temple.js", "free.js", "physics.js", "holes.js", "game.js", "think.js", "works.js", "valley.js", "cove.js", "grove.js", "jungle.js", "world.js", "sound.js", "app.js", "manifest.webmanifest", "icon.svg", "icon-180.png", "icon-192.png", "icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== "minigolf-sound").map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || /\/(info|ws|minigolf-server)$/.test(url.pathname)) return;
  if (/\/sound\//.test(url.pathname)) return; // audio.js keeps these itself
  // network first so updates arrive; cache as fallback (also keeps Google Fonts)
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res.ok || res.type === "opaque") { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
