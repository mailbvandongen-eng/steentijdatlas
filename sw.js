// Service worker van de Steentijdatlas: de app opent ook zonder netwerk, en een tweede bezoek gaat sneller.
// De versie komt uit het adres (sw.js?v=1.4.0), dat js/app-update.js uit release-notes.js haalt.
// Regels (zie /root/.claude/CLAUDE.md §6):
//  - Herlaadt nooit vanzelf. Een nieuwe versie neemt het over, maar de open pagina blijft zoals hij is.
//    Het oranje bolletje komt nog steeds van app-update.js.
//  - Pagina (index.html) en gegevens: eerst het netwerk, de kopie in de cache is alleen het vangnet.
//    Zo zie je altijd de nieuwste gegevens als er verbinding is.
//  - Bestanden met ?v=<versie> veranderen nooit: die komen uit de cache.
//  - Per versie een eigen cache; oude caches worden bij het overnemen opgeruimd.
//    Instellingen, filters en de gelezen-versie staan in localStorage en blijven staan.
//  - Foto's (img/) veranderen niet onder dezelfde naam: na het eerste bekijken uit de cache, ook offline.
//  - Kaarttegels en kaartlagen van andere sites gaan er buiten om.
const VERSIE = new URL(self.location.href).searchParams.get('v') || '0';
const CACHE = 'steentijdatlas-' + VERSIE;
const v = '?v=' + VERSIE;
const SCHIL = ['./', 'css/atlas.css' + v, 'js/app.js' + v, 'js/data.js' + v, 'js/app-update.js' + v, 'js/release-notes.js' + v, 'js/archis.js' + v,
  'vendor/leaflet/leaflet.css?v=1.9.4', 'vendor/leaflet/leaflet.js?v=1.9.4', 'favicon.svg', 'manifest.webmanifest',
  'icons/apple-touch-icon.png', 'icons/icoon-192.png'];
const DATA = ['data/classificatie.json', 'data/bronnen.json', 'data/gebieden-kern.geojson', 'data/gebieden-vlakken.json', 'data/gebieden-details.json',
  'data/vindplaatsen.geojson', 'data/vondsten.json', 'data/lagen.json', 'data/provincies.geojson', 'data/wijzigingen.json', 'data/afbeeldingen.json', 'data/archis-steentijd.json'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(SCHIL);
    // gegevens los: één mislukt bestand mag de installatie niet tegenhouden
    await Promise.allSettled(DATA.map(async u => { const r = await fetch(u, { cache: 'no-cache' }); if (r.ok) await c.put(u, r); }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('steentijdatlas-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

const basis = new URL('./', self.location.href).href;

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (!url.href.startsWith(basis)) return;           // andere sites (kaarttegels, WMS) en andere apps: niet aanraken
  const pad = url.href.slice(basis.length).split(/[?#]/)[0];
  if (pad === 'beheer.html' || pad.startsWith('js/beheer') || pad === 'sw.js') return;

  if (req.mode === 'navigate') {
    if (pad !== '' && pad !== 'index.html') return;
    e.respondWith(netwerkEerst(req, './'));
  } else if (url.searchParams.has('v') || pad.startsWith('img/')) {
    e.respondWith(cacheEerst(req));
  } else if (url.searchParams.has('t')) {
    return;                                         // versiecontrole van app-update.js: altijd echt online kijken
  } else {
    e.respondWith(netwerkEerst(req, pad));
  }
});

async function netwerkEerst(req, sleutel) {
  const c = await caches.open(CACHE);
  try {
    const r = await fetch(req);
    if (r.ok) c.put(sleutel, r.clone());
    return r;
  } catch (fout) {
    const k = await c.match(sleutel) || await caches.match(sleutel, { ignoreSearch: true });
    if (k) return k;
    throw fout;
  }
}

async function cacheEerst(req) {
  const k = await caches.match(req);
  if (k) return k;
  const r = await fetch(req);
  if (r.ok) (await caches.open(CACHE)).put(req, r.clone());
  return r;
}
