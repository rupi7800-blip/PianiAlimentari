/* Service worker: l'app si installa e si consulta anche senza rete.
   Strategia: prima la rete (così i piani sono sempre aggiornati), se manca la rete l'ultima copia salvata.
   Non tocca api.github.com (caricamenti, modifiche, eliminazioni) né le richieste che non sono GET.
   «VERSIONE» lo aggiorna tools/versione.py insieme ai numeri in index.html. */
const VERSIONE = 15;
const CACHE = "piani-v" + VERSIONE;
const BASE = ["./", "index.html", "css/stile.css", "js/app.js", "js/esporta.js", "manifest.webmanifest", "icone/icona-192.png", "icone/icona-512.png", "dati/config.json", "dati/index.json", "dati/famiglia.json", "dati/preferenze.json", "dati/alimenti.json"];

self.addEventListener("install", e => {
  // un file che manca non deve impedire l'installazione
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(BASE.map(u => c.add(new Request(u, { cache: "reload" })).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith("piani-") && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const nuova = await fetch(r, { cache: "no-cache" });
      if (nuova.ok && nuova.type === "basic") cache.put(r, nuova.clone()).catch(() => {});
      return nuova;
    } catch (err) {
      const salvata = await cache.match(r, { ignoreSearch: true }) || (r.mode === "navigate" ? await cache.match("index.html") : null);
      if (salvata) return salvata;
      throw err;
    }
  })());
});
