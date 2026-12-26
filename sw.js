// Keeps Kali on the phone, so it opens without internet. Change VERSION whenever any file changes.
const VERSION = "kali-2", TUNES = ["sad", "hype", "sports"].flatMap(m => [1, 2, 3, 4].map(n => `music/${m}${n}.m4a`));
const FILES = ["./", "index.html", "style.css", "draw.js", "video.js", "app.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-180.png", ...TUNES];
self.addEventListener("install", e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith("kali-") && n !== VERSION).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => { if (e.request.method === "GET" && new URL(e.request.url).origin === location.origin) e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request))); });
