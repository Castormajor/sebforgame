/* Service worker — SebForGameTourette
 *
 * Stratégie : tout le jeu est précaché à l'installation (cache-first, versionné).
 * Résultat : démarrage instantané et jeu 100 % fonctionnel sans réseau ou avec une connexion
 * instable (aucun appel réseau pendant la partie).
 *
 * ⚠️ À CHAQUE MISE À JOUR du jeu : incrémente VERSION ci-dessous. Les joueurs déjà installés
 * verront alors « Nouvelle version prête » et rechargeront en un tap.
 */
const VERSION = 'v2.26.2';
const CACHE = `sebgame-${VERSION}`;

const PRECACHE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './js/main.js',
  './js/version.js',
  './js/engine.js',
  './js/entities.js',
  './js/levels.js',
  './js/renderer.js',
  './js/audio.js',
  './js/speech.js',
  './js/progress.js',
  './js/share.js',
  './js/heroes.js',
  './icons/seb-192.png',
  './icons/seb-512.png',
  './icons/seb-maskable-192.png',
  './icons/seb-maskable-512.png',
  './icons/seb-apple-touch.png',
  './icons/seb-favicon-32.png',
  './icons/seb-favicon-64.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // cache: 'reload' → on ignore le cache HTTP du navigateur pour récupérer la vraie dernière version
    await cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' })));
    // Pas de skipWaiting() automatique : la page propose la mise à jour au joueur.
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('sebgame-') && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // on ne touche pas aux requêtes externes

  // Navigation : toujours l'app shell depuis le cache (même hors-ligne, même avec ?source=pwa)
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      const cached = await caches.match('./index.html', { cacheName: CACHE });
      if (cached) return cached;
      try { return await fetch(req); } catch { return new Response('Hors ligne', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }); }
    })());
    return;
  }

  // Assets : cache d'abord, réseau en secours (et mise en cache au passage)
  event.respondWith((async () => {
    const cached = await caches.match(req, { cacheName: CACHE, ignoreSearch: true });
    if (cached) return cached;
    try {
      const res = await fetch(req);
      if (res && res.ok && res.type === 'basic') {
        const cache = await caches.open(CACHE);
        cache.put(req, res.clone());
      }
      return res;
    } catch {
      return new Response('', { status: 504, statusText: 'Gateway Timeout' });
    }
  })());
});
