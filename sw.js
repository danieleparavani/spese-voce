// Service worker: tiene in cache i file dell'app così si apre anche senza internet.
// A ogni nuova pubblicazione cambiare VERSIONE: l'app mostrerà "Nuova versione disponibile".
// I dati delle spese stanno in IndexedDB e non vengono toccati dagli aggiornamenti.

const VERSIONE = '1.1.0';
const CACHE = 'spese-voce-' + VERSIONE;

const FILE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'fonts/bricolage-grotesque.woff2',
  'js/app.js',
  'js/backup.js',
  'js/categorie.js',
  'js/ciambella.js',
  'js/db.js',
  'js/formato.js',
  'js/grafici.js',
  'js/interprete.js',
  'js/numeri-parole.js',
  'js/voce.js',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILE.map((f) => new Request(f, { cache: 'reload' })))));
  // al primo avvio si attiva subito; gli aggiornamenti aspettano il tocco su "Aggiorna"
  if (!self.registration.active) self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const nomi = await caches.keys();
    await Promise.all(nomi.filter((n) => n.startsWith('spese-voce-') && n !== CACHE).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.tipo === 'ATTIVA') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    // la pagina viene sempre dalla cache: veloce e funziona offline
    event.respondWith(caches.match('index.html', { cacheName: CACHE }).then((r) => r || fetch(req)));
    return;
  }
  event.respondWith(
    caches.match(req, { cacheName: CACHE, ignoreSearch: true }).then((r) => r || fetch(req)),
  );
});
