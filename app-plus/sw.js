/* Clipia — service worker
   Role : rendre l'application disponible hors ligne et accelerer son ouverture.
   Les appels aux modeles IA ne sont JAMAIS mis en cache. */

const VERSION = 'clipia-x10-ultra-10.6.0-corrections';
const CACHE = `${VERSION}-coquille`;

const COQUILLE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './js/core.js',
  './js/plus.js',
  './js/plus-outils.js',
  './js/plus-x10.js',
  './js/plus-web.js',
  './js/plus-hub.js',
  './js/plus-mcp.js',
  './js/plus-intro.js',
  './js/plus-equipe.js',
  './js/marques.js',
  './js/plus-installation.js',
  './vendor/noble/ed25519.js',
  './js/abonnements-config.js',
  './js/plus-reveil.js',
  './js/plus-abo.js',
  './intro/face.jpg',
  './intro/accueil.jpg',
  './intro/mini.jpg',
  './intro/accueil.mp4',
  './intro/mini-parle.mp4',
  './chat/index.html',
  './js/media.js',
  './js/agent.js',
  './js/ui.js',
  './js/systeme.js',
  './js/social.js',
  './js/google.js',
  './js/kodi.js',
  './js/chat-ui.js',
  './js/chat-pc.js',
  './pair.html',
  './oauth.html',
  './icones/clipia-192.png',
  './icones/clipia-512.png',
  './icones/clipia-180.png',
  './icones/clipia-64.png',
  './icones/clipia-maskable-512.png',
  './icones/favicon-32.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(COQUILLE).catch(() => null))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((cles) => Promise.all(
        cles.filter((k) => k !== CACHE).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (e) => {
  if (e.data === 'maj-maintenant') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  // vidéos lues par morceaux (Safari) : directement au réseau
  if (req.headers.has('range')) return;

  const url = new URL(req.url);

  // Tout ce qui sort du site (API des modeles, catalogues...) passe directement.
  if (url.origin !== self.location.origin) return;

  // Navigation : on tente le reseau, on retombe sur la version en cache.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((rep) => {
          const copie = rep.clone();
          caches.open(CACHE).then((c) => c.put('./index.html', copie));
          return rep;
        })
        .catch(() => caches.match('./index.html').then((r) => r || caches.match('./')))
    );
    return;
  }

  // Scripts : reseau d'abord (toujours la derniere version), cache en secours.
  if (url.pathname.endsWith('.js')) {
    e.respondWith(
      fetch(req).then((rep) => {
        if (rep && rep.status === 200) { const copie = rep.clone(); caches.open(CACHE).then((c) => c.put(req, copie)); }
        return rep;
      }).catch(() => caches.match(req))
    );
    return;
  }

  // Fichiers du site : cache d'abord, rafraichi en arriere-plan.
  e.respondWith(
    caches.match(req).then((cache) => {
      const reseau = fetch(req)
        .then((rep) => {
          if (rep && rep.status === 200 && rep.type === 'basic') {
            const copie = rep.clone();
            caches.open(CACHE).then((c) => c.put(req, copie));
          }
          return rep;
        })
        .catch(() => cache);
      return cache || reseau;
    })
  );
});
