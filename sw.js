importScripts("./program.js");

const cacheName = "df-training-v25";
const shell = ["./", "./index.html", "./style.css", "./app.js", "./report.js", "./program.js", "./manifest.webmanifest", "./icon.png", "./hip-thrust.png", "./launch-art.jpg",
  ...Array.from(exercisePosePairs, id => `./pose-${id}.jpg`)];
self.addEventListener("install", event => event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(shell)).then(() => self.skipWaiting())));
self.addEventListener("activate", event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith("df-training-") && key !== cacheName).map(key => caches.delete(key)))).then(() => self.clients.claim())));
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET" || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(caches.open(cacheName).then(async cache => {
    const hit = await cache.match(event.request);
    if (hit) return hit;
    if (event.request.mode === "navigate") {
      try { return await fetch(event.request); }
      catch { return (await cache.match("./index.html")) || Response.error(); }
    }
    return fetch(event.request);
  }));
});
