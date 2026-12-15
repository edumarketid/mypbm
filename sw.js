const CACHE_NAME = "mypbm-smkn1wakatobi-v1";
const ASSETS = [
  "./",
  "./index.html",
  "./style.css",
  "./config.js",
  "./auth.js",
  "./app.js",
  "./manifest.json"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)));
});

self.addEventListener("fetch", (e) => {
  e.respondWith(
    caches.match(e.request).then((res) => res || fetch(e.request))
  );
});
