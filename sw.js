// Service worker: conserva una copia dell'app sul dispositivo per l'uso offline
const CACHE = 'pac-v3';
const FILE = [
  './', './index.html', './css/style.css', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png',
  './js/app.js', './js/calcoli/motore.js', './js/dati/archivio.js',
  './js/dati/backup.js', './js/viste/strumenti.js',
  './js/viste/storico.js', './js/viste/copie.js',
];

// Installazione: scarica subito i file principali
self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(FILE))
      .then(() => self.skipWaiting())
  );
});

// Attivazione: cancella le vecchie copie di questa app
self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((nomi) => Promise.all(
        nomi
          .filter((nome) => nome.startsWith('pac-') && nome !== CACHE)
          .map((nome) => caches.delete(nome))
      ))
      .then(() => self.clients.claim())
  );
});

// Richieste: prima la rete (versione aggiornata), se manca usa la copia
self.addEventListener('fetch', (evento) => {
  const richiesta = evento.request;
  const nostra = new URL(richiesta.url).origin === self.location.origin;
  if (richiesta.method !== 'GET' || !nostra) return;

  evento.respondWith(
    fetch(richiesta, { cache: 'no-cache' })
      .then((risposta) => {
        if (risposta.ok) {
          const copia = risposta.clone();
          evento.waitUntil(
            caches.open(CACHE).then((cache) => cache.put(richiesta, copia))
          );
        }
        return risposta;
      })
      .catch(async () =>
        (await caches.match(richiesta, { ignoreSearch: true })) || Response.error()
      )
  );
});
