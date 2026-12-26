// sw.js - Pearn PWA
const CACHE = "pearn-v1";
const ASSETS = [
  "./",
  "./index.html",
  "./style.css",
  "./main.js",
  "./firebase.js",
  "./manifest.json",
  "./blogger-dashboard.html",
  "./blogger.css",
  "./blogger.js",
  "./IMG-20261212-WA1421.jpg",
  "./IMG-20261213-WA8825.jpg",
  "./IMG-20261213-WA9390.jpg",
  "./login-site.html",
  "./page-personal.css",
  "./page-personal.js"
  "./page.html"
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  
  // No cache Firebase / Google APIs - always network
  if (
    url.hostname.includes("firebase") ||
    url.hostname.includes("googleapis") ||
    url.hostname.includes("gstatic")
  ) return;
  
  // Page navigation: network first, offline fallback to index
  if (e.request.mode === "navigate") {
    e.respondWith(
      fetch(e.request).catch(() => caches.match("./index.html"))
    );
    return;
  }
  
  // Other files: cache first, then network
  e.respondWith(
    caches.match(e.request).then((cached) => cached || fetch(e.request))
  );
});