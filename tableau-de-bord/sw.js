/* Garde l'interface pour l'ouvrir sans réseau. Les résultats (GitHub, Stripe) ne sont jamais mis en cache. */
const CACHE = "tableau-de-bord-v1";
const FICHIERS = ["./", "index.html", "style.css", "app.js", "applications.json", "manifest.webmanifest", "icones/tableau-192.png", "icones/tableau-512.png", "icones/favicon-32.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FICHIERS)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || !u.pathname.includes("/tableau-de-bord/")) return;
  e.respondWith(fetch(e.request).then(r => { const copie = r.clone(); if (r.ok) caches.open(CACHE).then(c => c.put(e.request, copie)); return r; }).catch(() => caches.match(e.request)));
});
