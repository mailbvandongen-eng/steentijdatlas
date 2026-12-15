// Nederlandse Steentijdatlas — publieksapplicatie
// Indeling (1.3.0): telefoon = kaart over het hele scherm óf een volledige pagina, met een tabbalk onderin.
// Geen schuivende of overlappende vensters. Desktop/iPad: pagina als vast zijpaneel naast de kaart.
// 1.4.0: eerst het kernbestand (stippen), daarna de begrenzingen op de achtergrond (vlakkenLaden).
import { laadRuweData, laadBijlagen, laadVlakken, laadDetails, indexeer, vondstenVanGebied, hoofdstatus, periodenVanGebied, esc, bronKort, labelTabellen } from './data.js?v=1.37.0';

{
const $ = s => document.querySelector(s);
const inhoud = $('#paneel-inhoud');
const werk = document.querySelector('.werk');
const mobiel = () => matchMedia('(max-width:800px)').matches;
const OPSLAG = 'steentijdatlas.filters.v1';

// iconen: Lucide (ISC-licentie), inline
const svg = (d, n = 20) => `<svg viewBox="0 0 24 24" width="${n}" height="${n}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICO = {
  reset: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>', // Lucide rotate-ccw
  terug: svg('<path d="m15 18-6-6 6-6"/>', 24),
  sluit: svg('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>', 22),
  pin: svg('<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>', 18),
  lagen: svg('<path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z"/><path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12"/><path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17"/>'),
  legenda: svg('<path d="M8.3 10a.7.7 0 0 1-.626-1.079L11.4 3a.7.7 0 0 1 1.198-.043L16.3 8.9a.7.7 0 0 1-.572 1.1Z"/><rect x="3" y="14" width="7" height="7" rx="1"/><circle cx="17.5" cy="17.5" r="3.5"/>'),
  filter: svg('<path d="M3 6h18"/><path d="M7 12h10"/><path d="M10 18h4"/>'),
  verder: svg('<path d="m9 18 6-6-6-6"/>', 20),
};

let D;               // geïndexeerde data
let speldLijst = [], groepLaag;
let kaart, basislaag, provLaag, gebiedLaag, vpLaag, vlakLaag, ankerLaag, tekenaar;
const VLAK_ZOOM = 11; // vanaf dit zoomniveau de echte begrenzing, daaronder een stip
const themaLagen = new Map();
const markers = new Map(); // gebied-id -> leaflet-laag
let geselecteerd = null;
let selectieVlak = null; // geopend gebied: altijd met echte begrenzing, ook ver uitgezoomd
let legendaOpen = false;
let zoekterm = '';    // zoeken geeft een lijst; het filtert de kaart niet

const standaardFilters = () => ({ cats: null, status: ['A', 'B', 'C', 'O'], perioden: [], provincie: '', vondsttype: '', zoek: '', vindplaatsen: true, subUit: [], vpVersie: 1, basis: null, thema: [] });
let F = standaardFilters();
try { Object.assign(F, JSON.parse(localStorage.getItem(OPSLAG) || '{}')); } catch { /* geen opslag beschikbaar */ }
F.zoek = ''; // 1.2.0 bewaarde een zoekterm als kaartfilter; die telt niet meer mee
if (!F.vpVersie) { F.vindplaatsen = true; F.vpVersie = 1; } // 1.7.0: vindplaatsen staan standaard aan (oude opslag had ze uit)
// 1.10.0: Esri lichtgrijs is de standaard. Oudere versies bewaarden de standaardkaart (brt-grijs) ook als niemand koos;
// alleen een andere keuze was bewust. Die blijft staan.
if (!F.basisBewust) { if (!F.basis || F.basis === 'brt-grijs') F.basis = null; else F.basisBewust = true; }
const bewaar = () => { try { localStorage.setItem(OPSLAG, JSON.stringify(F)); } catch { /* negeren */ } };

// ---------- start ----------
start();
async function start() {
  try {
    const ruw = await laadRuweData('', (n, t) => { $('#laden').textContent = `Atlas laden… ${n} van ${t} bestanden`; }, { snel: true });
    D = indexeer(ruw);
    if (!F.cats) F.cats = D.ruw.classificatie.categorieen.map(c => c.id);
    if (!Array.isArray(F.subUit)) F.subUit = [];
    normaliseerPerioden(); bewaar(); // 1.8.1: oude opslag met alle perioden aan = geen periodefilter
    maakKaart();
    tekenLegenda();
    window.addEventListener('hashchange', route);
    matchMedia('(max-width:800px)').addEventListener('change', () => { route(true); setTimeout(() => kaart.invalidateSize(), 50); });
    route();
    // 1.24.0: de ARCHIS-laag komt direct na het eerste beeld. Het gegevensbestand (317 KB) wordt meteen opgehaald en krijgt de lijn voor zich;
    // bijlagen, begrenzingen en details volgen zodra het binnen is (op 4G 1,6 Mbit/s deelden ze de lijn en duurde de laag 11,5 s).
    archisRuw = archisGewenst() ? fetch('data/archis-steentijd.json', { cache: 'no-cache' }) : null;
    const archisBinnen = archisRuw ? archisRuw.then(r => r.clone().blob()).catch(() => {}) : Promise.resolve();
    requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(archisStart, 0)));
    if (F.suppleties === true || F.winvakken === true) setTimeout(kustHerstel, 4000);   // alleen wie de laag bewust aanzette; ruim na het eerste beeld
    if (F.amkextra === true || F.onderzocht === true || F.musea === true) setTimeout(extraHerstel, 4500);
    // 1.19.1: de spelden staan er nu al; vindplaatsen, vondsten, bronnen en foto's komen daarna, en dan de begrenzingen en details
    archisBinnen.then(() => bijlagenLaden()).finally(() => { Promise.allSettled([vlakkenLaden(), detailsLaden()]); });
  } catch (e) {
    werk.dataset.scherm = 'pagina';
    inhoud.innerHTML = `<div class="kader waarsch"><b>De atlas kon niet laden.</b><br>${esc(e.message)}<br><small>Open de site via een webserver (zie README), niet als los bestand.</small></div>`;
  }
}

// Vindplaatsen, vondsten, bronnen, wijzigingen en foto's (data/vindplaatsen.geojson e.a.) komen na het eerste scherm binnen (1.19.1).
// Tot dan zijn ze leeg: de kaart toont de gebieden, pagina's die ze nodig hebben wachten kort (metDetails), en een filter op periode
// of vondsttype (dat de vondsten nodig heeft) houdt het tekenen van de gebieden even vast, zodat er niets flikkert.
let bijlagenKlaar = false, bijlagenKlaar_, vpWacht = null;
const bijlagenBelofte = new Promise(klaar => { bijlagenKlaar_ = klaar; });
const filterVraagtVondsten = () => !!(F.perioden.length || F.vondsttype);
async function bijlagenLaden(poging = 1) {
  try {
    await laadBijlagen(D);
    bijlagenKlaar = true; bijlagenKlaar_();
    const kv = document.getElementById('kaartvlak');
    if (filterVraagtVondsten()) tekenGebieden(); else tekenVindplaatsen();
    zetFilterTellers();
    // deeplink naar een vindplaats die er nog niet was: nu alsnog openen (met vlucht); een gebiedskaartje krijgt zijn aantallen en foto
    const h = huidig();
    if (vpWacht && h === 'kaart-' + vpWacht) route(true);
    else if (h.startsWith('kaart-') && mobiel() && !h.startsWith('kaart-VP-')) toonKaartje(h.slice(6));
    vpWacht = null;
    kv.dataset.bijlagen = 'geladen';
  } catch {
    if (poging < 4) { await new Promise(r => setTimeout(r, 3000 * poging)); return bijlagenLaden(poging + 1); }
  }
}

// begrenzingen van de afgeleide stuifzanden op de achtergrond bijladen (de kaart staat dan al)
let vlakkenKlaar = false;
async function vlakkenLaden(poging = 1) {
  const kv = document.getElementById('kaartvlak');
  if (D.ruw.gebieden.features.every(f => !f.bbox || f.geometry)) { vlakkenKlaar = true; kv.dataset.vlakken = 'geladen'; return; }
  try {
    await laadVlakken(D.ruw.gebieden);
    vlakkenKlaar = true;
    tekenGebieden();
    if (geselecteerd) selecteer(geselecteerd);
    kv.dataset.vlakken = 'geladen';
  } catch {
    if (poging < 3) setTimeout(() => vlakkenLaden(poging + 1), 4000 * poging); // stippen blijven staan tot het lukt
  }
}
// De zware teksten (beweringen, tijdlijn, ligging met bronnen) komen na het eerste scherm binnen (data/gebieden-details.json).
// Pagina's die ze nodig hebben (gebied, bronnen) wachten er kort op: zie metDetails().
let detailsKlaar = false, detailsKlaar_;
const detailsBelofte = new Promise(klaar => { detailsKlaar_ = klaar; });
function detailsLaden(poging = 1) {
  return laadDetails(D).then(() => { detailsKlaar = true; detailsKlaar_(); document.getElementById('kaartvlak').dataset.details = 'geladen'; },
    () => { if (poging < 3) setTimeout(() => detailsLaden(poging + 1), 3000 * poging); });
}
// geeft true als de pagina moet wachten; `opnieuw` tekent haar daarna opnieuw (alleen als je nog op dezelfde pagina bent)
// `alleenBijlagen`: pagina's die geen details nodig hebben maar wel vondsten, bronnen en foto's (lijst, filters, over).
function metDetails(opnieuw, pagina, alleenBijlagen = false) {
  if (alleenBijlagen ? bijlagenKlaar : (detailsKlaar && bijlagenKlaar)) return false;
  const hash = location.hash;
  zetInhoud(`${pagina === 'start' ? '' : paginakop()}<p class="leeg">Laden…</p>`, pagina);
  (alleenBijlagen ? bijlagenBelofte : Promise.all([bijlagenBelofte, detailsBelofte])).then(() => { if (location.hash === hash) opnieuw(); });
  return true;
}
const heeftLocatie = f => !!(f.geometry || f.bbox);

// ---------- kaart ----------
function zetBronvermelding(open) {
  werk.classList.toggle('bron-open', open);
  document.getElementById('bronknop')?.setAttribute('aria-expanded', String(open));
}

// Startweergave (Bob 13-12-2026): hetzelfde niveau als Detect (src/hooks/useMap.ts: centrum [5.1214, 52.0907] lon/lat, zoom 8). De knop 'Heel Nederland' blijft zoomNaarNederland().
const START_CENTRUM = [52.0907, 5.1214], START_ZOOM = 8;
function maakKaart() {
  kaart = L.map('kaartvlak', { zoomSnap: 0.5, minZoom: 5.5, maxZoom: 18, zoomControl: false, attributionControl: true,
    maxBounds: [[49.8, 1.5], [54.6, 8.6]], preferCanvas: false });
  L.control.zoom({ position: 'topright', zoomInTitle: 'Inzoomen', zoomOutTitle: 'Uitzoomen' }).addTo(kaart);
  // knop: terug naar heel Nederland
  const NL = L.Control.extend({ onAdd() {
    const d = L.DomUtil.create('div', 'leaflet-bar');
    d.innerHTML = '<a href="#" role="button" id="heel-nl" title="Heel Nederland" aria-label="Heel Nederland tonen"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/></svg></a>';
    L.DomEvent.disableClickPropagation(d);
    d.firstChild.onclick = e => { e.preventDefault(); zoomNaarNederland(); };
    return d;
  } });
  new NL({ position: 'topright' }).addTo(kaart);
  // knoppen: kaartlagen en legenda
  const Extra = L.Control.extend({ onAdd() {
    const d = L.DomUtil.create('div', 'leaflet-bar');
    d.innerHTML = `<a href="#lagen" role="button" id="lagenknop" title="Kaartlagen" aria-label="Kaartlagen kiezen">${ICO.lagen}<b class="tel" hidden></b></a>
      <a href="#" role="button" id="legendaknop" title="Legenda" aria-label="Legenda tonen" aria-expanded="false">${ICO.legenda}</a>
      <a href="#" role="button" id="themaknop"></a>`;
    L.DomEvent.disableClickPropagation(d);
    d.querySelector('#legendaknop').onclick = e => { e.preventDefault(); zetLegenda(!legendaOpen); };
    d.querySelector('#themaknop').onclick = e => { e.preventDefault(); wisselThema(); };
    return d;
  } });
  new Extra({ position: 'topright' }).addTo(kaart);
  toonThemaKnop();
  setTimeout(zetLagenTeller);
  kaart.on('click', () => { if (legendaOpen && mobiel()) zetLegenda(false); if (huidig().startsWith('kaart-')) vervang('kaart'); });
  kaart.createPane('thema').style.zIndex = 250; // WMS-lagen apart, zodat het donkerfilter alleen de achtergrond raakt
  const lp = kaart.createPane('basislabels'); lp.style.zIndex = 450; lp.style.pointerEvents = 'none'; // plaatsnamen boven de vlakken, onder spelden en punten
  L.control.scale({ imperial: false, position: 'bottomright' }).addTo(kaart);
  kaart.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
  // 1.9.1: op de telefoon is de bronvermelding een klein ©-knopje; tik toont de volledige vermelding
  const Bron = L.Control.extend({ onAdd() {
    const d = L.DomUtil.create('div', 'leaflet-control bronknop-houder');
    d.innerHTML = '<button type="button" class="bronknop" id="bronknop" aria-label="Bronvermelding kaart tonen" aria-expanded="false" title="Bronvermelding">©</button>';
    L.DomEvent.disableClickPropagation(d);
    d.firstChild.onclick = () => zetBronvermelding(!werk.classList.contains('bron-open'));
    return d;
  } });
  new Bron({ position: 'bottomleft' }).addTo(kaart);
  // 1.30.0: resetknop, zoals in Detect: alles terug naar de begintoestand, een paar seconden ongedaan te maken
  const Reset = L.Control.extend({ onAdd() {
    const d = L.DomUtil.create('div', 'leaflet-control resetknop-houder');
    d.innerHTML = `<button type="button" class="resetknop" id="resetknop" title="Kaart terugzetten" aria-label="Kaart terugzetten naar de begintoestand">${ICO.reset}</button>
      <button type="button" class="reset-terug" id="reset-terug" hidden>Ongedaan maken</button>`;
    L.DomEvent.disableClickPropagation(d);
    d.querySelector('#resetknop').onclick = resetKaart;
    d.querySelector('#reset-terug').onclick = resetOngedaan;
    return d;
  } });
  new Reset({ position: 'bottomleft' }).addTo(kaart);
  kaart.on('click movestart', () => zetBronvermelding(false));
  window.__kaart = kaart; // voor de tests (kaart op een plek zetten)
  kaart.setView(START_CENTRUM, START_ZOOM, { animate: false });   // 1.21.0: dezelfde start als Detect (Utrecht, zoom 8); een deeplink gaat erboven
  zetLabels();
  kaart.on('moveend resize', plaatsLabels);
  const meldStand = () => { const kv = document.getElementById('kaartvlak'), c = kaart.getCenter(); kv.dataset.zoom = kaart.getZoom(); kv.dataset.centrum = c.lat.toFixed(4) + ',' + c.lng.toFixed(4); }; // voor de tests
  kaart.on('moveend', meldStand); meldStand();
  kaart.on('moveend', () => { if (vpGrens && !vpGrens.contains(kaart.getBounds())) tekenVindplaatsen(); }); // 1.26.0: buiten het getekende stuk geschoven: punten voor het nieuwe beeld

  provLaag = L.geoJSON(D.ruw.provincies, { interactive: false, style: { color: '#8b928d', weight: .8, opacity: .45, fill: false } }).addTo(kaart);
  zetBasislaag(F.basis);
  F.thema.forEach(id => zetThema(id, true));

  tekenaar = L.canvas({ padding: 0.4, tolerance: 6 }); // canvas: vlot met >1000 gebieden; tolerance = ruimer tikdoel
  gebiedLaag = L.layerGroup().addTo(kaart);
  groepLaag = L.layerGroup().addTo(kaart);
  vlakLaag = L.layerGroup();
  ankerLaag = L.layerGroup();
  vpLaag = L.layerGroup();
  tekenGebieden();
  let vorigeZoom = kaart.getZoom();
  kaart.on('zoomend', () => {
    werk.classList.toggle('dichtbij', kaart.getZoom() >= 10); hergroepeer(); wisselVlakken(); zetLabels(); tekenVindplaatsen();
    const z = kaart.getZoom(), grens = x => (x < 8 ? 0 : x < 9.5 ? 1 : 2);
    if (grens(z) !== grens(vorigeZoom)) for (const [id, lagen] of markers) { const f = D.gebied.get(id); if (f.geometry?.type !== 'Point' && !f.properties.locatie?.gevoelig) lagen.forEach(l => { if (!(l instanceof L.GeoJSON) && l.setStyle) l.setStyle(ankerStijl(f, id === geselecteerd)); }); }
    if ((z < RUST_ZOOM) !== (vorigeZoom < RUST_ZOOM)) herstijlVlakken();
    vorigeZoom = z;
  });
}

// namen van uitgewerkte gebieden pas vanaf zoom 9, anders vallen ze over elkaar
function zetLabels() { document.getElementById('kaartvlak').dataset.labels = kaart.getZoom() >= 9 ? 'aan' : 'uit'; plaatsLabels(); }

// Namen (1.29.1): een naam wordt alleen getekend als hij past. Voorrang: het gekozen gebied, dan het sterkste bewijs (A boven B, C, O), dan het grootste gebied.
// Een naam staat rechts van zijn speld, past dat niet dan links; botst hij met een al geplaatste naam, een speld, een groep of een kaartknop, of steekt hij buiten beeld, dan blijft hij weg.
// Kleinere gebieden krijgen hun naam pas bij een hoger zoomniveau (naamZoom). Alleen het gekozen gebied heeft altijd een naam.
const naamZoom = d => d >= 4000 ? 9 : d >= 2000 ? 10 : d >= 1000 ? 11 : d >= 500 ? 12 : 13; // d: diagonaal van het gebied in meters; een puntgebied (d = 0) telt als klein
const diagCache = new WeakMap();
function diagonaal(f) { // diagonaal (m) van het omhullende vak van de begrenzing; 0 zonder begrenzing of bij een punt
  const g = f.geometry; if (!g || g.type === 'Point') return 0;
  let d = diagCache.get(g); if (d !== undefined) return d;
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  const loop = r => { for (const [x, y] of r) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } };
  if (g.type === 'Polygon') g.coordinates.forEach(loop); else g.coordinates.forEach(p => p.forEach(loop));
  d = Math.hypot((x1 - x0) * 111320 * Math.cos((y0 + y1) / 2 * Math.PI / 180), (y1 - y0) * 110574);
  diagCache.set(g, d); return d;
}
let metCtx;
const naamBreedte = t => { metCtx ||= document.createElement('canvas').getContext('2d'); metCtx.font = '700 13px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif'; return metCtx.measureText(t).width + 4; };
const NAAM_H = 18, NAAM_RAND = 3;
const raakt = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
function plaatsLabels() {
  if (!kaart || !speldLijst) return;
  const kv = document.getElementById('kaartvlak'), vak = kv.getBoundingClientRect(), z = kaart.getZoom();
  const W = vak.width, H = vak.height, labelsAan = z >= 9;
  const hindernis = []; // [x0, y0, x1, y1] in kaartpixels: knoppen, zoekbalk, kaartje, groepen
  for (const el of document.querySelectorAll('#kaartvlak .leaflet-control, .kaartzoek, #kaartje:not([hidden])')) {
    const r = el.getBoundingClientRect(); if (r.width && r.height) hindernis.push([r.left - vak.left - 4, r.top - vak.top - 4, r.right - vak.left + 4, r.bottom - vak.top + 4]);
  }
  groepLaag?.eachLayer(m => { const q = kaart.latLngToContainerPoint(m.getLatLng()); hindernis.push([q.x - 24, q.y - 24, q.x + 24, q.y + 24]); });
  const op = []; // spelden op de kaart, binnen beeld (met marge)
  for (const m of speldLijst) {
    if (!gebiedLaag.hasLayer(m)) continue;
    const q = kaart.latLngToContainerPoint(m.getLatLng());
    if (q.x < -400 || q.x > W + 400 || q.y < -60 || q.y > H + 60) { m.getElement()?.classList.add('naam-uit'); continue; }
    op.push({ m, q, el: m.getElement() });
  }
  const dots = op.map(o => [o.q.x - 15, o.q.y - 15, o.q.x + 15, o.q.y + 15]);
  const vol = op.map((o, i) => {
    const f = D.gebied.get(o.m.options.speldId), sel = o.m.options.speldId === geselecteerd, d = diagonaal(f), st = hoofdstatus(f.properties);
    return { ...o, i, sel, d, score: (sel ? 1e9 : 0) + (4 - ['A', 'B', 'C', 'O'].indexOf(st)) * 1e5 + d, naam: o.m.options.naam };
  }).sort((a, b) => b.score - a.score);
  const gezet = [];
  const past = (b, eigen) => b[0] >= 4 && b[2] <= W - 4 && b[1] >= 4 && b[3] <= H - 4
    && !hindernis.some(h => raakt(b, h)) && !dots.some((h, k) => k !== eigen && raakt(b, h)) && !gezet.some(h => raakt(b, [h[0] - NAAM_RAND, h[1] - NAAM_RAND, h[2] + NAAM_RAND, h[3] + NAAM_RAND]));
  for (const o of vol) {
    if (!o.el) continue;
    const w = naamBreedte(o.naam), x = o.q.x, y = o.q.y;
    const rechts = [x + 16, y - NAAM_H / 2, x + 16 + w, y + NAAM_H / 2], links = [x - 16 - w, y - NAAM_H / 2, x - 16, y + NAAM_H / 2];
    let keuze = null, naamLinks = false, kortTot = 0;
    if (labelsAan && (o.sel || z >= naamZoom(o.d))) {
      if (past(rechts, o.i)) keuze = rechts; else if (past(links, o.i)) { keuze = links; naamLinks = true; }
      else if (o.sel) { // het gekozen gebied heeft altijd een naam: te lang voor de ruimte naast de speld, dan afgekort aan de kant met de meeste ruimte
        let rMax = W - 4, lMin = 4; for (const h of hindernis) if (h[1] < y + NAAM_H / 2 && h[3] > y - NAAM_H / 2) { if (h[0] > x) rMax = Math.min(rMax, h[0]); else if (h[2] < x) lMin = Math.max(lMin, h[2]); }
        const ruimteR = rMax - (x + 16), ruimteL = x - 16 - lMin;
        naamLinks = ruimteL > ruimteR; const ruimte = Math.max(24, Math.min(w, naamLinks ? ruimteL : ruimteR));
        keuze = naamLinks ? [x - 16 - ruimte, links[1], x - 16, links[3]] : [x + 16, rechts[1], x + 16 + ruimte, rechts[3]]; kortTot = ruimte;
      }
    }
    if (keuze) gezet.push(keuze);
    o.el.classList.toggle('naam-uit', !keuze);
    o.el.classList.toggle('naam-links', naamLinks);
    const nm = o.el.querySelector('.speld-naam'); if (kortTot) { nm.style.maxWidth = kortTot + 'px'; nm.classList.add('kort'); } else if (nm.classList.contains('kort')) { nm.style.maxWidth = ''; nm.classList.remove('kort'); }
  }
  kv.dataset.namen = gezet.length; // voor de tests
}

function zoomNaarNederland(anim = true) {
  const m = mobiel();
  kaart.fitBounds([[50.75, 3.36], [53.55, 7.23]], m ? { paddingTopLeft: [10, 70], paddingBottomRight: [56, 10], animate: anim } : { padding: [20, 20], animate: anim });
}

// 1.19.1: standaard licht; donker alleen als de gebruiker het kiest (knop bij de kaartknoppen). Het thema wordt vóór de eerste weergave
// in index.html gezet; de keuze staat in localStorage ('steentijdatlas.thema') en blijft bij een update bestaan.
const THEMA = 'steentijdatlas.thema';
const donker = () => document.documentElement.dataset.theme === 'dark';
const ICO_ZON = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>';
const ICO_MAAN = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/></svg>';
function toonThemaKnop() {
  const k = document.getElementById('themaknop'); if (!k) return;
  const d = donker();
  k.innerHTML = d ? ICO_ZON : ICO_MAAN;
  k.title = k.ariaLabel = d ? 'Lichte weergave' : 'Donkere weergave';
  k.setAttribute('aria-pressed', String(d));
}
function wisselThema() {
  const d = !donker();
  document.documentElement.dataset.theme = d ? 'dark' : 'light';
  try { localStorage.setItem(THEMA, d ? 'dark' : 'light'); } catch { /* geen opslag */ }
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', d ? '#151917' : '#ffffff');
  toonThemaKnop();
  zetBasislaag(F.basis); // Esri heeft een eigen donkere kaart
}

let labellaag;
function zetBasislaag(id, bewust = false) {
  const lijst = D.ruw.lagen.achtergronden;
  const def = lijst.find(l => l.id === id) || lijst.find(l => l.standaard) || lijst[0];
  if (basislaag) kaart.removeLayer(basislaag);
  if (labellaag) { kaart.removeLayer(labellaag); labellaag = null; }
  const eigenDonker = donker() && def.donkerUrl; // Esri heeft een eigen donkere kaart; andere kaarten worden in donker gedimd
  let geladen = 0, fouten = 0;
  const opties = { maxZoom: def.maxZoom || 19, maxNativeZoom: def.maxNativeZoom || def.maxZoom || 19, crossOrigin: false, detectRetina: false };
  basislaag = L.tileLayer(eigenDonker ? def.donkerUrl : def.url, { ...opties, attribution: def.attributie });
  basislaag.on('tileload', () => { geladen++; provLaag?.setStyle({ fill: false }); verbergMelding('basis'); });
  basislaag.on('tileerror', () => {
    fouten++;
    if (!geladen && fouten >= 4) {
      provLaag?.setStyle({ fill: true, fillColor: getComputedStyle(document.documentElement).getPropertyValue('--landvlak').trim() || '#dfe3dc', fillOpacity: .9 });
      toonMelding('basis', `De achtergrondkaart (${def.naam}) is niet bereikbaar. Je ziet een vereenvoudigde kaart met provinciegrenzen.`);
    }
  });
  basislaag.addTo(kaart).bringToBack();
  const lu = eigenDonker ? def.donkerLabelUrl : def.labelUrl;
  if (lu) labellaag = L.tileLayer(lu, { ...opties, pane: 'basislabels' }).addTo(kaart);
  document.getElementById('kaartvlak').dataset.basis = def.id === 'luchtfoto' ? 'foto' : eigenDonker ? 'donker' : 'kaart'; // donker: kaart dimmen, luchtfoto en eigen donkere kaart niet
  document.getElementById('kaartvlak').dataset.basisId = def.id + (eigenDonker ? '-donker' : '');
  if (bewust) F.basisBewust = true;
  F.basis = F.basisBewust ? def.id : null; bewaar();
}

function zetThema(id, aan) {
  const def = D.ruw.lagen.themalagen.find(l => l.id === id);
  if (!def) return;
  if (aan && !themaLagen.has(id) && def.type === 'geojson') {
    // eigen vlakkenbestand (bijv. stuifzand rond 1900): pas ophalen als de laag aangaat
    const laag = L.geoJSON(null, { pane: 'thema', interactive: false, attribution: def.attributie,
      style: { color: def.kleur, weight: 1.2, opacity: .9, fillColor: def.kleur, fillOpacity: .28, dashArray: '4 3' } });
    themaLagen.set(id, laag.addTo(kaart));
    fetch(def.url).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(d => { if (themaLagen.get(id) === laag) laag.addData(d); })
      .catch(() => toonMelding('thema-' + id, `De kaartlaag “${def.naam}” laadt nu niet. Probeer het later opnieuw.`));
  } else if (aan && !themaLagen.has(id)) {
    let geladen = 0, fouten = 0;
    const laag = L.tileLayer.wms(def.url, { pane: 'thema', layers: def.layers, format: 'image/png', transparent: true, opacity: def.opacity ?? .6, attribution: def.attributie, version: '1.3.0' });
    laag.on('tileload', () => geladen++);
    laag.on('tileerror', () => { if (!geladen && ++fouten === 3) toonMelding('thema-' + id, def.status === 'getest' ? `De kaartlaag “${def.naam}” laadt nu niet. Probeer het later opnieuw.` : `De kaartlaag “${def.naam}” laadt niet. Deze laag is nog niet getest.`); });
    themaLagen.set(id, laag.addTo(kaart));
  } else if (!aan && themaLagen.has(id)) {
    kaart.removeLayer(themaLagen.get(id)); themaLagen.delete(id); verbergMelding('thema-' + id);
  }
  F.thema = [...themaLagen.keys()]; bewaar();
  zetLagenTeller();
}
function zetLagenTeller() {
  const t = document.querySelector('#lagenknop .tel'); if (!t) return;
  const n = themaLagen.size;
  t.textContent = n || ''; t.hidden = !n;
  document.getElementById('lagenknop').setAttribute('aria-label', n ? `Kaartlagen kiezen (${n} aan)` : 'Kaartlagen kiezen');
}

const meldingen = new Map();
function toonMelding(sleutel, tekst) {
  meldingen.set(sleutel, tekst);
  const m = $('#melding');
  m.innerHTML = [...meldingen.values()].map(esc).join('<br>') + ' <button type="button" id="melding-sluit">Sluiten</button>';
  m.hidden = false;
  $('#melding-sluit').onclick = () => { meldingen.clear(); m.hidden = true; };
}
function verbergMelding(sleutel) {
  if (!meldingen.delete(sleutel)) return;
  if (!meldingen.size) $('#melding').hidden = true;
}

// 1.27.0: een subtype (rivierduin/donk binnen cat4) heeft een eigen kleur, korte naam en filter; zonder subtype geldt de categorie
function catVan(p) {
  const c = D.categorie.get(p.categorie), sub = p.subtype && D.subtype?.get(p.subtype);
  return sub ? { ...c, kleur: sub.kleur, kort: sub.kort, naam: sub.naam } : c;
}
function kleur(f) { return catVan(f.properties)?.kleur || '#666'; }

function stijl(f, actief = false) {
  const st = hoofdstatus(f.properties), c = kleur(f);
  const basis = { color: st === 'O' ? '#8b8f8c' : c, weight: actief ? 4 : 2.5, opacity: 1, fillColor: c, radius: actief ? 11 : 8 };
  if (st === 'A') return { ...basis, fillOpacity: .85 };
  if (st === 'B') return { ...basis, fillOpacity: .12, dashArray: '4 3' };
  if (st === 'C') return { ...basis, fillOpacity: .12 };
  return { ...basis, fillOpacity: 0, dashArray: '1 4' };
}

function wisselVlakken() {
  const dichtbij = kaart.getZoom() >= VLAK_ZOOM && vlakkenKlaar;
  document.getElementById('kaartvlak').dataset.weergave = dichtbij ? 'vlakken' : 'stippen';
  if (dichtbij) { gebiedLaag.removeLayer(ankerLaag); gebiedLaag.addLayer(vlakLaag); }
  else { gebiedLaag.removeLayer(vlakLaag); gebiedLaag.addLayer(ankerLaag); }
}

const uitgewerkt = f => f.properties.registratie !== 'afgeleid';

// 1.29.1: onder zoom RUST_ZOOM staan veel gebieden tegelijk in beeld: lichtere vulling en dunnere rand; het gekozen gebied valt op
const RUST_ZOOM = 13;
function vlakStijl(f, actief = false) {
  const st = hoofdstatus(f.properties), c = kleur(f), u = uitgewerkt(f), rust = kaart && kaart.getZoom() < RUST_ZOOM;
  return { renderer: tekenaar, color: c, weight: actief ? 3.5 : u ? (rust ? 1.5 : 2.5) : (rust ? .7 : 1), opacity: actief ? 1 : u ? (rust ? .8 : .95) : (rust ? .45 : .6), fillColor: c,
    fillOpacity: actief ? .4 : u ? (st === 'A' ? (rust ? .2 : .38) : (rust ? .12 : .25)) : (rust ? .06 : .14), dashArray: st === 'B' ? '4 3' : st === 'O' ? '1 4' : null };
}
function herstijlVlakken() {
  for (const [id, lagen] of markers) { const f = D.gebied.get(id); lagen.forEach(l => { if (l instanceof L.GeoJSON) l.setStyle(() => vlakStijl(f, id === geselecteerd)); }); }
}

// stip voor een afgeleid vlak bij lage zoom: klein en licht, zodat de uitgewerkte gebieden opvallen
function ankerStijl(f, actief = false) {
  const z = kaart.getZoom();
  const r = z < 8 ? 2 : z < 9.5 ? 3 : 4.5;
  return { renderer: tekenaar, radius: actief ? r + 4 : r, stroke: actief, color: kleur(f), weight: 2,
    fillColor: kleur(f), fillOpacity: actief ? .9 : z < 8 ? .38 : .5 };
}

// uitgewerkt gebied: duidelijke speld met naam (naam vanaf zoom 9)
function speld(f, latlng) {
  const p = f.properties, st = hoofdstatus(p);
  const icon = L.divIcon({ className: 'speld-ico', iconSize: [26, 26], iconAnchor: [13, 13],
    html: `<span class="speld st-${st}${geselecteerd === p.id ? ' actief' : ''}" style="--c:${kleur(f)}"></span><span class="speld-naam">${esc(p.naam.replace(/\s*\(.*\)$/, ''))}</span>` });
  return L.marker(latlng, { icon, title: p.naam, alt: p.naam, riseOnHover: true, zIndexOffset: 400, speldId: p.id, naam: p.naam.replace(/\s*\(.*\)$/, '') });
}

function tekenGebieden() {
  gebiedLaag.clearLayers(); groepLaag.clearLayers(); speldLijst = []; vlakLaag.clearLayers(); ankerLaag.clearLayers(); markers.clear(); vpLaag.clearLayers();
  if (!bijlagenKlaar && filterVraagtVondsten()) { // periode- en vondsttypefilter hebben de vondsten nodig: even wachten in plaats van eerst te veel of te weinig te tonen
    document.getElementById('kaartvlak').dataset.getekend = 0; zetFilterTellers(); return;
  }
  for (const f of D.gebieden) {
    if (!heeftLocatie(f) || !zichtbaar(f)) continue;
    const p = f.properties;
    const lagen = [];
    if (!f.geometry) {
      // begrenzing nog niet binnen: alvast de stip
      if (p.punt) lagen.push([ankerLaag, L.circleMarker([p.punt[1], p.punt[0]], { ...ankerStijl(f, geselecteerd === p.id), bubblingMouseEvents: false })]);
    } else if (p.locatie?.gevoelig) {
      // kwetsbare vindplaats: alleen een gegeneraliseerde cirkel (de openbare coördinaat is al gegeneraliseerd)
      const [lon, lat] = f.geometry.coordinates;
      lagen.push([gebiedLaag, L.circle([lat, lon], { bubblingMouseEvents: false, radius: 4000, color: kleur(f), weight: 1.5, dashArray: '5 4', fillColor: kleur(f), fillOpacity: .12 })]);
      lagen.push([gebiedLaag, speld(f, [lat, lon])]);
    } else if (f.geometry.type === 'Point') {
      const [lon, lat] = f.geometry.coordinates;
      lagen.push([gebiedLaag, uitgewerkt(f) ? speld(f, [lat, lon]) : L.circleMarker([lat, lon], { ...stijl(f, geselecteerd === p.id), bubblingMouseEvents: false })]);
    } else {
      lagen.push([vlakLaag, L.geoJSON(f, { bubblingMouseEvents: false, style: () => vlakStijl(f, geselecteerd === p.id) })]);
      if (uitgewerkt(f)) { const c = p.punt || L.geoJSON(f).getBounds().getCenter(); lagen.push([gebiedLaag, speld(f, Array.isArray(c) ? [c[1], c[0]] : c)]); }
      else if (p.punt) lagen.push([ankerLaag, L.circleMarker([p.punt[1], p.punt[0]], { ...ankerStijl(f, geselecteerd === p.id), bubblingMouseEvents: false })]);
    }
    for (const [doel, laag] of lagen) {
      if (!(laag instanceof L.Marker)) laag.bindTooltip(esc(p.naam), { direction: 'top', offset: [0, -6], className: 'lbl' });
      laag.on('click', e => { if (e.originalEvent) L.DomEvent.stop(e.originalEvent); kiesOpKaart(p.id); });
      laag.on('keypress', e => { if (e.originalEvent.key === 'Enter') kiesOpKaart(p.id); });
      if (laag instanceof L.Marker && laag.options.speldId) speldLijst.push(laag); else laag.addTo(doel); // spelden worden in hergroepeer() geplaatst
    }
    markers.set(p.id, lagen.map(x => x[1]));
  }
  document.getElementById('kaartvlak').dataset.getekend = markers.size; // voor de tests: aantal getekende gebieden
  archisLaag?.herteken(); // filters (periode, vondsttype) gelden ook voor de ARCHIS-laag
  requestAnimationFrame(plaatsLabels);
  hergroepeer();
  zetFilterTellers();
  wisselVlakken();
  tekenVindplaatsen();
}

// ---------- groepen (1.19.2) ----------
// Spelden die elkaar op het scherm raken worden één groepsspeld met een getal. Tik = inzoomen tot ze uit elkaar liggen.
// Een geselecteerd gebied staat altijd los. Vanaf GROEP_MAX_ZOOM nooit groepen.
const GROEP_AFSTAND = 46, GROEP_MAX_ZOOM = 13;
function hergroepeer() {
  if (!kaart || !groepLaag) return;
  const z = kaart.getZoom();
  groepLaag.clearLayers();
  const vast = [], vrij = [];
  for (const m of speldLijst) (m.options.speldId === geselecteerd || z >= GROEP_MAX_ZOOM ? vast : vrij).push(m);
  let groepen = vrij.map(m => { const pt = kaart.project(m.getLatLng(), z); return { x: pt.x, y: pt.y, leden: [m] }; });
  for (let weer = true; weer;) { // samenvoegen tot geen twee groepen elkaar meer raken
    weer = false;
    for (let i = 0; i < groepen.length; i++) for (let j = groepen.length - 1; j > i; j--) {
      const a = groepen[i], b = groepen[j];
      if (Math.hypot(a.x - b.x, a.y - b.y) < GROEP_AFSTAND || (Math.abs(a.x - b.x) < GROEP_AFSTAND - 6 && Math.abs(a.y - b.y) < GROEP_AFSTAND - 6)) { // ook als alleen de hoeken van de vakken elkaar raken (1.21.0)
        const na = a.leden.length, nb = b.leden.length;
        a.x = (a.x * na + b.x * nb) / (na + nb); a.y = (a.y * na + b.y * nb) / (na + nb);
        a.leden.push(...b.leden); groepen.splice(j, 1); weer = true;
      }
    }
  }
  const zichtbaarNu = new Set(vast);
  for (const g of groepen) {
    if (g.leden.length === 1) { zichtbaarNu.add(g.leden[0]); continue; }
    const ll = kaart.unproject(L.point(g.x, g.y), z), n = g.leden.length, leden = g.leden;
    const mk = L.marker(ll, { icon: L.divIcon({ className: 'kgroep-ico', iconSize: [44, 44], iconAnchor: [22, 22], html: `<span class="kgroep">${n}</span>` }),
      title: `${n} gebieden: tik om in te zoomen`, alt: `${n} gebieden: tik om in te zoomen`, zIndexOffset: 900, keyboard: true });
    mk.on('click', e => { if (e.originalEvent) L.DomEvent.stop(e.originalEvent); zoomInOpGroep(leden); });
    mk.on('keypress', e => { if (e.originalEvent.key === 'Enter') zoomInOpGroep(leden); });
    mk.addTo(groepLaag);
  }
  for (const m of speldLijst) {
    const aan = zichtbaarNu.has(m), erop = gebiedLaag.hasLayer(m);
    if (aan && !erop) gebiedLaag.addLayer(m); else if (!aan && erop) gebiedLaag.removeLayer(m);
  }
  document.getElementById('kaartvlak').dataset.spelden = speldLijst.length; // voor de tests: alle uitgewerkte gebieden, ook in groepen
  requestAnimationFrame(plaatsLabels);
}
function zoomInOpGroep(leden) {
  const b = L.latLngBounds(leden.map(m => m.getLatLng())), z = kaart.getZoom();
  let doel = Math.min(kaart.getBoundsZoom(b.pad(0.15), false, L.point(70, 70)), 17);
  if (doel <= z) doel = z + 1;
  kaart.flyTo(b.getCenter(), doel, { duration: .5 });
}

// ---------- vindplaatsen (1.7.0) ----------
// Een vindplaats staat als eigen punt op de kaart als de ligging in een openbare bron staat: met bron en nauwkeurigheid.
// Onzekere ligging: een cirkel met de straal van de nauwkeurigheid (100 m alleen bij de gekozen vindplaats, anders wordt het een wirwar). Zichtbaar vanaf VP_ZOOM, en altijd binnen een geopend gebied.
const VP_ZOOM = 13; // 1.29.1: was 11; uitgezoomd is de laag ARCHIS genoeg, en een gekozen gebied toont zijn vindplaatsen altijd
const STRAAL = { 'ca. 100 m': 100, 'ca. 500 m': 500, 'ca. 1 km': 1000 };
const opKaart = vp => !!(vp?.geometry && !vp.properties.gevoelig && vp.properties.ligging && vp.properties.ligging.nauwkeurigheid !== 'alleen gebied' && vp.properties.ligging.bronnen?.length);
const vpVondsten = vp => D.vondstenPerVindplaats.get(vp.properties.id) || []; // 1.26.0: via de index (een filter over alle vondsten per vindplaats werd bij ~4.900 vindplaatsen te traag)
const vpPunten = vp => { const g = vp.geometry; return g.type === 'Point' ? [g.coordinates] : g.coordinates; };
function vpStatus(vp) { const st = vpVondsten(vp).map(v => v.status); return ['A', 'B', 'C', 'O'].find(x => st.includes(x)) || hoofdstatus(D.gebied.get(vp.properties.gebied_id).properties); }
// filters (periode, bewijs, vondsttype) gelden ook voor de punten
function vpZichtbaar(vp) {
  const g = D.gebied.get(vp.properties.gebied_id);
  if (!g || !zichtbaar(g)) return false;
  const vs = vpVondsten(vp);
  if (vs.length && !vs.some(v => F.status.includes(v.status))) return false;
  if (F.perioden.length && !vs.some(v => F.perioden.includes(v.periode))) return false;
  if (F.vondsttype && !vs.some(v => v.vondsttype === F.vondsttype)) return false;
  return true;
}
// Tikzone van een vindplaats (1.21.0): onzichtbaar 44 x 44 px (stip zelf 9 px). Liggen zones over elkaar, dan wint het punt het dichtst bij de tik.
const TIKZONE = 44;
let vpGetekend = [], vpGrens = null;
const VP_MARGE = .75; // 1.26.0: marge rond het beeld waarbinnen vindplaatsen getekend staan
function dichtstePunt(e, eigen) {
  const oe = e.originalEvent;
  if (!oe || (!oe.clientX && !oe.clientY)) return eigen;                  // geen echte aanraking (bijvoorbeeld een scripttik): het aangetikte punt zelf
  const klik = kaart.mouseEventToContainerPoint(oe), afst = q => { const c = kaart.latLngToContainerPoint([q.lat, q.lon]); return (c.x - klik.x) ** 2 + (c.y - klik.y) ** 2; };
  let best = eigen, bd = afst(eigen);
  if (bd > (TIKZONE / 2) ** 2) return eigen;
  for (const q of vpGetekend) { const d = afst(q); if (d < bd) { bd = d; best = q; } }
  return best;
}
// 1.29.1: een ARCHIS-melding die al als vindplaats-stip staat (uitgewerkt gebied, vindplaatsen aan, stip getekend) wordt in de ARCHIS-laag niet nogmaals getekend
let vpPerMelding = null;
function archisDubbel(i) {
  if (!F.vindplaatsen) return false;
  if (!vpPerMelding && D.ruw.vindplaatsen?.features?.length) { vpPerMelding = new Map(); for (const vp of D.ruw.vindplaatsen.features) { const m = /ARCHIS-([12])-waarneming (\d+)/.exec(vp.properties.naam); if (m) vpPerMelding.set(m[1] + '-' + m[2], vp); } }
  if (!vpPerMelding) return false;
  const bt = archisData.b[i]; if (bt === 2) return false;   // een rapportbijlage-melding (1.36.0) heeft geen ARCHIS-1/2-nummer
  const vp = vpPerMelding.get(((bt === 1 || bt === 4) ? 2 : 1) + '-' + archisData.nr[i]);
  return !!vp && opKaart(vp) && vpZichtbaar(vp) && (kaart.getZoom() >= VP_ZOOM || vp.properties.gebied_id === geselecteerd || vp.properties.id === vpGeselecteerd);
}
let vpGeselecteerd = null, vpDeel = null; // vpDeel: welk punt van een MultiPoint-vindplaats is aangetikt (0-gebaseerd); null = geen enkel (alle punten even licht)
function tekenVindplaatsen() {
  if (!vpLaag) return;
  vpLaag.clearLayers(); vpGetekend = [];
  const kv = document.getElementById('kaartvlak');
  if (!F.vindplaatsen) { kaart.removeLayer(vpLaag); kv.dataset.vindplaatsen = 0; archisLaag?.herteken(); return; }
  const dichtbij = kaart.getZoom() >= VP_ZOOM;
  // 1.26.0: bij ~4.900 vindplaatsen alleen de punten in en vlak om het beeld tekenen (anders ~5.000 knooppunten in de pagina); bij schuiven wordt opnieuw getekend
  vpGrens = dichtbij ? kaart.getBounds().pad(VP_MARGE) : null;
  let n = 0;
  for (const vp of D.ruw.vindplaatsen.features) {
    if (!opKaart(vp) || !vpZichtbaar(vp)) continue;
    const p = vp.properties;
    if (!dichtbij && p.gebied_id !== geselecteerd && p.id !== vpGeselecteerd) continue;
    if (dichtbij && p.id !== vpGeselecteerd && !vpPunten(vp).some(([lon, lat]) => vpGrens.contains([lat, lon]))) continue;
    const r = STRAAL[p.ligging.nauwkeurigheid], st = vpStatus(vp), gekozen = p.id === vpGeselecteerd;
    vpPunten(vp).forEach(([lon, lat], i) => {
      const actief = gekozen && (vpDeel === null ? vpPunten(vp).length === 1 : i === vpDeel), mee = gekozen && !actief;
      // één cirkel: alleen de nauwkeurigheid van het aangetikte punt, lichte vulling met dunne rand
      if (r && actief) L.circle([lat, lon], { radius: r, interactive: false, className: 'vp-cirkel', color: 'currentColor', weight: 1, opacity: .75, fillOpacity: .12 }).addTo(vpLaag);
      const label = p.ligging.labels?.[i];
      const q = { lat, lon, id: p.id, deel: vpPunten(vp).length > 1 ? i : null }; vpGetekend.push(q);
      L.marker([lat, lon], { icon: L.divIcon({ className: 'vp-ico', iconSize: [TIKZONE, TIKZONE], iconAnchor: [TIKZONE / 2, TIKZONE / 2], html: `<span class="vp-sym st-${st}${actief ? ' actief' : ''}${mee ? ' mee' : ''}" data-vp="${esc(p.id)}"></span>` }),
        title: p.naam + (label ? ` (${label})` : ''), alt: p.naam, zIndexOffset: actief ? 900 : mee ? 700 : 600, riseOnHover: true })
        .bindTooltip(esc(p.naam) + (label ? ` · ${esc(label)}` : ''), { direction: 'top', offset: [0, -8], className: 'lbl' })
        .on('click', e => { if (e.originalEvent) L.DomEvent.stop(e.originalEvent); const k = dichtstePunt(e, q); kiesVindplaats(k.id, k.deel); })
        .addTo(vpLaag);
      n++;
    });
  }
  vpLaag.addTo(kaart);
  archisLaag?.herteken(); // de ARCHIS-laag slaat meldingen over die hier al als stip staan
  kv.dataset.vindplaatsen = n; // voor de tests: aantal getekende punten
}
function kiesVindplaats(id, deel = null) {
  geenVlucht = true;
  const h = 'kaart-' + id + (deel === null ? '' : '_' + deel); // MultiPoint: _<n> = het aangetikte deelpunt
  if (huidig().startsWith('kaart-')) vervang(h); else location.hash = h;
}
function vliegNaarVp(vp) {
  const pts = vpPunten(vp).map(([lon, lat]) => L.latLng(lat, lon)), m = mobiel();
  const r = STRAAL[vp.properties.ligging.nauwkeurigheid] || 0;
  const z = Math.max(kaart.getZoom(), r >= 500 ? 13 : 15);
  if (pts.length > 1 && vpDeel === null) { kaart.flyToBounds(L.latLngBounds(pts), m ? { paddingTopLeft: [24, 80], paddingBottomRight: [64, 190], duration: .6, maxZoom: 15 } : { padding: [40, 40], duration: .6, maxZoom: 15 }); return; }
  const pt = pts[vpDeel ?? 0];
  if (m) kaart.flyTo(vliegDoel(pt, z, r), z, { duration: .6 });
  else kaart.flyTo(pt, z, { duration: .6 });
}
// Telefoon: waar moet het punt (met zijn cirkel) staan zodat het niet onder het vaste kaartje, de zoekbalk of de knoppen valt?
function vrijGebied() {
  const c = kaart.getContainer().getBoundingClientRect(), W = c.width, H = c.height;
  const kt = document.getElementById('kaartje');
  const kb = kt && !kt.hidden ? kt.getBoundingClientRect() : null, zk = document.querySelector('.kaartzoek')?.getBoundingClientRect();
  return { W, H, boven: (zk ? zk.bottom - c.top : 0) + 22, onder: kb ? kb.top - c.top - 14 : H - 14, rechts: W - 66, links: 16 };
}
function doelPunt(pp, z, lat, straalM) { // waar op het scherm moet het punt (met zijn cirkel) staan, gegeven waar het nu staat (pp)
  const v = vrijGebied();
  const rpx = straalM ? straalM / (40075016.686 * Math.cos(lat * Math.PI / 180) / (256 * 2 ** z)) : 0, rr = Math.min(rpx, 90);
  const lo = v.boven + rr, hi = v.onder - rr;
  const y = hi >= lo ? Math.min(Math.max(pp.y, lo), hi) : (lo + hi) / 2;
  return L.point(Math.min(Math.max(pp.x, v.links + rr / 2), v.rechts - rr / 2), y);
}
function vliegDoel(pt, z, straalM) { // nieuw kaartmiddelpunt (flyTo) zodat het punt op een vrije plek staat
  const midden = kaart.getSize().divideBy(2), doel = doelPunt(midden, z, pt.lat, straalM);
  return kaart.unproject(kaart.project(pt, z).subtract(doel.subtract(midden)), z);
}
function schuifBoven(ll, straalM) { // tik: de kaart schuift mee (zonder te zoomen) tot het punt boven het kaartje staat
  if (!mobiel()) return;
  const z = kaart.getZoom(), pp = kaart.latLngToContainerPoint(ll), d = pp.subtract(doelPunt(pp, z, ll.lat, straalM));
  if (Math.abs(d.x) > 2 || Math.abs(d.y) > 2) kaart.panBy(d, { animate: true, duration: .4 });
}
// korte beschrijving van wat er gevonden is: perioden/culturen en vondsttypen
function vpSamenvatting(vp) {
  const vs = vpVondsten(vp), volg = D.ruw.classificatie.perioden.map(x => x.id);
  const per = [...new Set(vs.map(v => v.periode).filter(x => D.periode.has(x)))].sort((a, b) => volg.indexOf(a) - volg.indexOf(b))
    .map(x => kortPeriode(D.periode.get(x).naam));
  const cul = [...new Set(vs.map(v => v.cultuur).filter(Boolean))].map(x => D.cultuur.get(x)?.naam).filter(Boolean);
  const typen = [...new Set(vs.map(v => D.vondsttype.get(v.vondsttype)?.naam).filter(Boolean))];
  return { per, cul, typen, n: vs.length };
}
const bronLinks = lijst => (lijst || []).map(r => { const b = D.bron.get(r.id); return `<a class="bref kort" href="#bron-${esc(r.id)}" title="${esc(bronKort(b))}: ${esc(b?.titel)}">${esc(r.id)}</a>`; }).join(' ');

function toonVpKaartje(id, deel = null) {
  const el = $('#kaartje'), vp = D.vp.get(id);
  if (el.dataset.archis) sluitArchisKaartje();
  const g = vp && D.gebied.get(vp.properties.gebied_id);
  werk.classList.toggle('kaartje-open', !!g); if (g) zetBronvermelding(false);
  if (!g) { el.hidden = true; el.innerHTML = ''; return; }
  if (legendaOpen) zetLegenda(false);
  const p = vp.properties, l = p.ligging, s = vpSamenvatting(vp), st = vpStatus(vp);
  el.classList.remove('met-foto');
  el.innerHTML = `<div class="kaartje-link vp-kaartje" style="--c:${catVan(g.properties).kleur}">
      <span class="kaartje-kop"><b>${esc(p.naam)}${deel !== null && l.labels?.[deel] ? ` <span class="vp-deel">${esc(l.labels[deel])}</span>` : ''}</b><span class="badge st-${st}" title="${esc(D.status.get(st)?.naam)}">${st}</span></span>
      <small>${[s.per.join(', '), s.cul.join(', ')].filter(Boolean).map(esc).join(' · ') || 'Periode niet bekend'}${s.n ? ` · <b>${s.n}</b> vondst${s.n > 1 ? 'en' : ''}` : ''}</small>
      ${s.typen.length ? `<small class="vp-typen">${esc(s.typen.slice(0, 4).join(', '))}${s.typen.length > 4 ? ' …' : ''}</small>` : ''}
      <small class="vp-ligging">${ICO.pin}<span>Ligging ${esc(l.nauwkeurigheid)} · bron ${bronLinks(l.bronnen)}</span></small>
      <a class="kaartje-meer" href="#gebied-${esc(g.properties.id)}">${esc(g.properties.naam)} ${ICO.verder}</a></div>
    <button type="button" class="sluit" id="kaartje-sluit" aria-label="Kaartje sluiten">${ICO.sluit}</button>`;
  el.hidden = false;
  $('#kaartje-sluit').onclick = () => vervang('kaart');
}

// ---------- ARCHIS steentijd, heel Nederland (1.20.0) ----------
// Aparte kaartlaag. Sinds 1.23.0 standaard aan, maar pas NA het eerste beeld (spelden, vlakken en details zijn dan binnen): archisStart() laadt code en gegevens
// (data/archis-steentijd.json, js/archis.js) op de achtergrond. Een bewuste keuze in Kaartlagen staat in F.archis (true/false) en gaat voor; wie nooit koos (undefined) krijgt aan.
// Uitzetten geeft het geheugen vrij.
const archisGewenst = () => F.archis !== false;
function archisStart() {
  if (!archisGewenst() || archisAan) return;
  zetArchis(true, false);
}
let archisRuw = null, archisLaag = null, archisData = null, archisModule = null, archisAan = false, archisPopup = null;
const ARCHIS_BRON = { A1: ['ARCHIS 1 (stand 2002, Brandt & Wiemer)', 'CC BY-SA 4.0', 'https://doi.org/10.17026/DANS-ZAT-AZ7M'], A2: ['ARCHIS 2 (RCE, 2002–2015)', 'CC0 1.0', 'https://doi.org/10.17026/DANS-Z59-VTS9'], R: ['DANS-rapportbijlage (ARCHIS 3-zaaknummer, na 2015)', '', ''] };
async function zetArchis(aan, bewust = true) {
  archisAan = aan;
  if (bewust) { F.archis = aan; bewaar(); } // alleen een keuze van de gebruiker wordt onthouden
  const kv = document.getElementById('kaartvlak');
  if (!aan) {
    if (archisLaag) kaart.removeLayer(archisLaag);
    archisLaag = null; archisData = null; kv.dataset.archis = 0; kv.dataset.archisModus = '';
    sluitArchisKaartje(); tekenLegenda();
    return;
  }
  kv.dataset.archis = 'laden';
  try {
    // 1.24.0: code en gegevens tegelijk ophalen (voorheen na elkaar)
    const ruwBelofte = archisData ? null : (archisRuw || fetch('data/archis-steentijd.json', { cache: 'no-cache' })); archisRuw = null;
    const modBelofte = archisModule || import('./archis.js?v=1.37.0');
    const dataBelofte = archisData || modBelofte.then(m => m.laadArchis(ruwBelofte));
    archisModule = await modBelofte;
    archisData = await dataBelofte;
    if (!archisAan) { archisData = null; return; }            // inmiddels weer uitgezet
    archisLaag = archisModule.maakArchisLaag(L, archisData, {
      attributie: 'Meldingen: <a href="https://doi.org/10.17026/DANS-Z59-VTS9" target="_blank" rel="noopener">ARCHIS 2 (RCE, CC0)</a>, <a href="https://doi.org/10.17026/DANS-ZAT-AZ7M" target="_blank" rel="noopener">ARCHIS 1 (CC BY-SA 4.0)</a>',
      filters: () => ({ perioden: F.perioden, vondsttype: F.vondsttype }), bij: kiesArchis, dubbel: archisDubbel });
    archisLaag.addTo(kaart); window.__archisWeak = new WeakRef(archisData); tekenLegenda(); // __archisWeak: voor de geheugentest
  } catch (e) {
    archisAan = false; archisData = null; kv.dataset.archis = 0;
    if (bewust) { toonMelding('archis', 'De laag ARCHIS steentijd laadt nu niet. Probeer het later opnieuw.'); const k = document.getElementById('archis'); if (k) k.checked = false; }
  }
}
function archisKaartjeHtml(i, dans = null) {
  const b = archisModule.beschrijf(archisData, i, id => D.vondsttype.get(id)?.naam);
  const bron = ARCHIS_BRON[b.bron], g = b.gebied && D.gebied.get(b.gebied);
  const nr = String(b.nummer);
  const rap = k => dans?.rapporten?.[k], doi = r => r ? `https://doi.org/${r.doi}` : '', kort = t => (t || 'rapport').length > 60 ? t.slice(0, 58).trim() + '…' : t;
  if (b.bron === 'R') {   // 1.36.0: melding uit een DANS-rapportbijlage (ARCHIS 3-zaaknummer, na 2015); eigen bron, eigen kleur
    const z = dans?.nieuw?.find(x => x.k === b.sleutel), r = z && rap(z.rap);
    const cit = z && (z.cit.length > 150 ? z.cit.slice(0, 148).trim() + '…' : z.cit);
    return `<div class="kaartje-link vp-kaartje archis-kaartje" style="--c:var(--archis-r)">
      <span class="kaartje-kop"><b>Zaaknummer ${esc(z?.zaak || '')}</b><span class="badge st-O" title="Melding uit een rapportbijlage (ARCHIS 3, na 2015); de vondsten zelf zijn niet opnieuw bekeken">Rapport</span></span>
      <small>${esc(b.perioden.slice(0, 3).join('; ') || 'Periode niet bekend')}</small>
      <small class="vp-typen">${esc(b.soorten.join(' · ') || (z?.wat ? 'Soort vondst: ' + z.wat : 'Soort vondst niet bekend'))}</small>
      ${z ? `<small class="vp-ligging">${ICO.pin}<span>Ligging zoals in de tabel (RD) · <a href="${esc(doi(r))}" target="_blank" rel="noopener">${esc(kort(r?.titel))}</a>${r?.jaar ? ` (${esc(r.jaar)})` : ''}, pdf-p. ${esc(z.pag)}</span></small>
      <small class="vp-citaat">Tabelregel: „${esc(cit)}”</small>` : '<small class="vp-ligging">Gegevens laden…</small>'}
      ${g ? `<a class="kaartje-meer" href="#gebied-${esc(g.properties.id)}">${esc(g.properties.naam)} ${ICO.verder}</a>` : ''}</div>`;
  }
  const tweede = (b.tweede && dans?.tweede ? dans.tweede.filter(t => t.archis === `${b.bron}-${nr}`) : []).map(t => `<small class="vp-ligging">${ICO.pin}<span>Ook in een rapport: zaaknummer ${esc(t.zaak)}${t.afstand > 2 ? ` (${t.afstand} m verderop)` : ''}, zelfde periode en soort vondst; vermoedelijk dezelfde waarneming, niet vastgesteld · <a href="${esc(doi(rap(t.rap)))}" target="_blank" rel="noopener">${esc(kort(rap(t.rap)?.titel))}</a>, pdf-p. ${esc(t.pag)}</span></small>`).join('');
  return `<div class="kaartje-link vp-kaartje archis-kaartje" style="--c:var(--archis)">
      <span class="kaartje-kop"><b>ARCHIS-melding ${esc(nr)}</b><span class="badge st-O" title="Melding uit de ARCHIS-database; de vondsten zelf zijn niet opnieuw bekeken">${b.bron === 'A2' ? 'ARCHIS 2' : 'ARCHIS 1'}</span></span>
      <small>${esc(b.perioden.slice(0, 3).join('; ') || 'Periode niet bekend')}${b.perioden.length > 3 ? ' …' : ''}</small>
      <small class="vp-typen">${esc(b.soorten.join(' · ') || 'Soort vondst niet bekend')}</small>
      <small class="vp-ligging">${ICO.pin}<span>Ligging ca. 100 m (aangenomen) · <a href="${bron[2]}" target="_blank" rel="noopener">${esc(bron[0])}</a>, ${bron[1]}</span></small>
      ${tweede}
      ${g ? `<a class="kaartje-meer" href="#gebied-${esc(g.properties.id)}">${esc(g.properties.naam)} ${ICO.verder}</a>` : ''}</div>`;
}
async function kiesArchis(i, e) {
  if (i < 0) { sluitArchisKaartje(false); return; }
  const ll = L.latLng(archisData.lat[i], archisData.lon[i]);
  // 1.36.0: bij een melding uit een rapportbijlage (of met een tweede bron) eerst het kleine gegevensbestand met zaaknummer, rapport en tabelregel
  const dans = archisData.b[i] >= 2 ? await archisModule.laadDans().catch(() => null) : null;
  if (!archisData || archisLaag?.gekozen() !== i) return;   // inmiddels iets anders gekozen of de laag is uit
  if (mobiel()) {
    const el = $('#kaartje'); legendaOpen && zetLegenda(false); zetBronvermelding(false);
    if (huidig().startsWith('kaart-')) vervang('kaart');
    werk.classList.add('kaartje-open'); el.classList.remove('met-foto');
    el.innerHTML = archisKaartjeHtml(i, dans) + `<button type="button" class="sluit" id="kaartje-sluit" aria-label="Kaartje sluiten">${ICO.sluit}</button>`;
    el.hidden = false; el.dataset.archis = '1';
    $('#kaartje-sluit').onclick = () => sluitArchisKaartje();
    schuifBoven(ll, 100);
  } else {
    archisPopup?.remove();
    archisPopup = L.popup({ className: 'archis-popup', offset: [0, -4], closeButton: true, autoPanPadding: [60, 60] }).setLatLng(ll).setContent(archisKaartjeHtml(i, dans)).openOn(kaart);
    archisPopup.on('remove', () => { if (archisLaag) archisLaag.kies(-1); });
  }
}
function sluitArchisKaartje(herteken = true) {
  const el = $('#kaartje');
  if (el.dataset.archis) { delete el.dataset.archis; el.hidden = true; el.innerHTML = ''; werk.classList.remove('kaartje-open'); }
  if (archisPopup) { const p = archisPopup; archisPopup = null; p.remove(); }
  if (herteken && archisLaag && archisLaag.gekozen() >= 0) archisLaag.kies(-1);
}

// ---------- Suppleties en zandwinvakken Noordzee (1.28.0) ----------
// Twee aparte kaartlagen, standaard uit. Code (js/kust.js) en gegevens worden pas opgehaald als je een laag aanzet (of, bij een eerdere bewuste keuze,
// kort na het eerste beeld). Een winvak bij een suppletie staat alleen in het kaartje als de bron het zegt.
let kustModule = null; const kustLaag = {}, kustCache = {};
const KUST = { suppleties: ['data/suppleties.json', 'Suppleties'], winvakken: ['data/zandwinvakken.json', 'Zandwinvakken'] };
const kustData = soort => kustCache[soort] ||= fetch(KUST[soort][0], { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(e => { delete kustCache[soort]; throw e; });
async function zetKust(soort, aan, bewust = true) {
  if (bewust) { F[soort] = aan; bewaar(); }
  if (!aan) {
    if (kustLaag[soort]) kaart.removeLayer(kustLaag[soort]);
    kustLaag[soort] = null; sluitArchisKaartje(); tekenLegenda();
    return;
  }
  try {
    const [m, d] = await Promise.all([kustModule || import('./kust.js?v=1.37.0'), kustData(soort)]);   // code en gegevens tegelijk
    kustModule = m;
    if (F[soort] !== true || kustLaag[soort]) return;                                               // inmiddels weer uitgezet
    const bij = soort === 'suppleties'
      ? async (i, ll) => { const wv = await kustData('winvakken').then(x => x.items).catch(() => []); kiesKust(m.suppletieHtml(d.items[i], d, wv, id => D.gebied.get(id)?.properties.naam), ll); }
      : async (i, ll) => { const sp = await kustData('suppleties').then(x => x.items).catch(() => []); kiesKust(m.winvakHtml(d.items[i], d, sp), ll); };
    kustLaag[soort] = (soort === 'suppleties' ? m.maakSuppletieLaag : m.maakWinvakLaag)(L, d, { bij });
    kustLaag[soort].addTo(kaart); tekenLegenda();
  } catch (e) {
    kustLaag[soort] = null;
    if (bewust) { F[soort] = false; bewaar(); toonMelding(soort, `De laag ${KUST[soort][1]} laadt nu niet. Probeer het later opnieuw.`); const k = document.getElementById('kust-' + soort); if (k) k.checked = false; }
  }
}
function kiesKust(html, ll) {
  if (mobiel()) {
    const el = $('#kaartje'); legendaOpen && zetLegenda(false); zetBronvermelding(false);
    if (huidig().startsWith('kaart-')) vervang('kaart');
    werk.classList.add('kaartje-open'); el.classList.remove('met-foto');
    el.innerHTML = html + `<button type="button" class="sluit" id="kaartje-sluit" aria-label="Kaartje sluiten">${ICO.sluit}</button>`;
    el.hidden = false; el.dataset.archis = '1';
    $('#kaartje-sluit').onclick = () => sluitArchisKaartje();
    schuifBoven(ll, 100);
  } else {
    archisPopup?.remove();
    archisPopup = L.popup({ className: 'archis-popup', offset: [0, -4], closeButton: true, autoPanPadding: [60, 60], maxWidth: 340 }).setLatLng(ll).setContent(html).openOn(kaart);
  }
}
function kustHerstel() { for (const s of Object.keys(KUST)) if (F[s] === true) zetKust(s, true, false); }

// ---------- AMK-extra's (1.31.0) en Onderzocht zonder steentijdmelding (1.32.0) ----------
// Twee kaartlagen, standaard uit; code (js/amkextra.js, js/onderzocht.js) en gegevens worden pas opgehaald als je de laag aanzet
// (of, bij een eerdere bewuste keuze, kort na het eerste beeld). Kaartje of popup hergebruikt `kiesKust`.
const EXTRA = {
  amkextra: { url: 'data/amk-extra.json', naam: "AMK-extra's", mod: () => import('./amkextra.js?v=1.37.0'), pane: ['amkextra', 410], html: (m, d, i) => m.kaartjeHtml(d.items[i], d) },
  musea: { url: 'data/musea.json', naam: 'Museumvondsten', mod: () => import('./musea.js?v=1.37.0'), pane: ['musea', 407], html: (m, d, i) => m.kaartjeHtml(d, i) },
  onderzocht: { url: 'data/onderzocht/index.json', naam: 'Onderzocht zonder steentijdmelding', mod: () => import('./onderzocht.js?v=1.37.0'), pane: ['onderzocht', 405], html: (m, d, lijst) => m.kaartjeHtml(lijst, d) },
};
const extraLaag = {}, extraData = {}, extraMod = {};
async function zetExtra(soort, aan, bewust = true) {
  if (bewust) { F[soort] = aan; bewaar(); }
  if (!aan) {
    if (extraLaag[soort]) kaart.removeLayer(extraLaag[soort]);
    extraLaag[soort] = null; sluitArchisKaartje(); tekenLegenda();
    return;
  }
  const E = EXTRA[soort];
  try {
    const [m, d] = await Promise.all([extraMod[soort] ||= E.mod(), extraData[soort] ||= fetch(E.url, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })]);   // code en gegevens tegelijk
    extraData[soort] = d;
    if (F[soort] !== true || extraLaag[soort]) return;
    if (!kaart.getPane(E.pane[0])) kaart.createPane(E.pane[0]).style.zIndex = E.pane[1];
    extraLaag[soort] = m.maakLaag(L, d, { pane: E.pane[0], bij: (x, ll) => kiesKust(E.html(m, d, x), ll) });
    extraLaag[soort].addTo(kaart); tekenLegenda();
  } catch (e) {
    extraLaag[soort] = null; delete extraData[soort];
    if (bewust) { F[soort] = false; bewaar(); toonMelding(soort, `De laag ${E.naam} laadt nu niet. Probeer het later opnieuw.`); const k = document.getElementById('extra-' + soort); if (k) k.checked = false; }
  }
}
function extraHerstel() { for (const s of Object.keys(EXTRA)) if (F[s] === true && !extraLaag[s]) zetExtra(s, true, false); }


// ---------- filters ----------
function zichtbaar(f, negeer = '') {
  const p = f.properties;
  if (negeer !== 'cat' && !F.cats.includes(p.categorie)) return false;
  if (negeer !== 'cat' && p.subtype && F.subUit?.includes(p.subtype)) return false;
  if (negeer !== 'status' && !F.status.includes(hoofdstatus(p))) return false;
  if (F.provincie && !String(p.provincie).includes(F.provincie)) return false;
  if (negeer !== 'periode' && F.perioden.length) {
    const ps = periodenVanGebied(D, f);
    if (!F.perioden.some(x => ps.has(x))) return false;
  }
  if (F.vondsttype && !vondstenVanGebied(D, p.id).some(v => v.vondsttype === F.vondsttype)) return false;
  return true;
}
// zoeken filtert de kaart niet (meer): het geeft een lijst met resultaten
function past(f, q) {
  const p = f.properties;
  return [p.naam, p.id, p.provincie, p.gemeente, p.regio, p.samenvatting].join(' ').toLowerCase().includes(q);
}
function filtersGewijzigd() { bewaar(); tekenGebieden(); if (inhoud.querySelector('#flt')) toonFilters(true); else tekenResultaat(); }

// Hoeveel filtergroepen staan anders dan standaard? (voor de teller op de knop "Filters")
function aantalFilters() {
  const alle = D.ruw.classificatie.categorieen.length;
  return (F.cats.length !== alle || !!F.subUit?.length) + (F.status.length !== 4) + (F.perioden.length > 0) + !!F.provincie + !!F.vondsttype;
}
function zetFilterTellers() {
  const n = aantalFilters();
  document.querySelectorAll('[data-filtertel]').forEach(t => { t.textContent = n || ''; t.hidden = !n; });
}
// 1.30.0: resetknop. Zet kaart, filters, kaartlagen en de geopende plek terug zoals bij de eerste keer openen.
// Licht/donker blijft (eigen keuze). Een paar seconden staat er "Ongedaan maken".
let resetVorige = null, resetKlok = null;
function kaartStand() { return { F: JSON.parse(JSON.stringify(F)), centrum: kaart.getCenter(), zoom: kaart.getZoom(), hash: huidig() }; }
function zetKaartStand(st) {
  const doel = st.F.thema || [];
  [...themaLagen.keys()].filter(id => !doel.includes(id)).forEach(id => zetThema(id, false));
  F = JSON.parse(JSON.stringify(st.F));
  doel.forEach(id => zetThema(id, true));
  F.thema = [...themaLagen.keys()];
  zetBasislaag(F.basis);
  const archisWil = F.archis !== false;
  if (archisWil !== archisAan) zetArchis(archisWil, false);
  bewaar();
  for (const [soort, laag] of Object.entries(extraLaag)) if (laag && F[soort] !== true) zetExtra(soort, false, false);   // 1.31.0: resetknop zet ook deze lagen uit
  for (const soort of Object.keys(KUST)) if (kustLaag[soort] && F[soort] !== true) zetKust(soort, false, false);
  if (legendaOpen) zetLegenda(false);
  zetBronvermelding(false);
  vervang(st.hash || 'kaart');
  tekenGebieden();
  kaart.setView(st.centrum, st.zoom, { animate: false });
}
function resetKaart() {
  resetVorige = kaartStand();
  sluitArchisKaartje(false);
  zetKaartStand({ F: { ...standaardFilters(), cats: D.ruw.classificatie.categorieen.map(c => c.id) }, centrum: L.latLng(START_CENTRUM), zoom: START_ZOOM, hash: 'kaart' });
  const t = document.getElementById('reset-terug'); t.hidden = false;
  clearTimeout(resetKlok); resetKlok = setTimeout(() => { t.hidden = true; resetVorige = null; }, 6000);
}
function resetOngedaan() {
  const t = document.getElementById('reset-terug'); t.hidden = true; clearTimeout(resetKlok);
  if (resetVorige) { const st = resetVorige; resetVorige = null; zetKaartStand(st); }
}
function wisFilters() { const b = F.basis, bb = F.basisBewust, th = F.thema, vp = F.vindplaatsen; F = { ...standaardFilters(), cats: D.ruw.classificatie.categorieen.map(c => c.id), basis: b, basisBewust: bb, thema: th, vindplaatsen: vp }; bewaar(); tekenGebieden(); }

// ---------- routes en geschiedenis ----------
// Elk scherm heeft een eigen adres (#kaart, #kaart-GB-0002, #gebieden, #gebied-GB-0002, #zoeken, #filters, #lagen, #bronnen, #over).
// Zo werken de terugknop van de browser, veeg-terug op de iPhone en deeplinks vanzelf.
const geschiedenis = [];        // adressen binnen deze sessie, voor de eigen terugknop
const scrollPos = new Map();    // scrollstand per adres, zodat terug weer op dezelfde plek uitkomt
let vervangVolgende = false, geenVlucht = false, herkomst = null;
const huidig = () => decodeURIComponent(location.hash.slice(1)) || 'kaart';

function vervang(h) {
  if (huidig() === h) return;
  vervangVolgende = true;
  location.replace('#' + h);
}
function terug(standaard) {
  if (geschiedenis.length > 1) history.back();
  else location.hash = standaard || 'kaart';
}
// tik op een gebied op de kaart: op de telefoon een vast kaartje onderin, op desktop meteen de gebiedspagina
function kiesOpKaart(id) {
  if (!mobiel()) { location.hash = 'gebied-' + id; return; }
  geenVlucht = true;
  if (huidig().startsWith('kaart-')) vervang('kaart-' + id); else location.hash = 'kaart-' + id;
}

function soortVan(h) {
  if (h === 'kaart' || h.startsWith('kaart-')) return 'kaart';
  if (h.startsWith('gebied-')) return 'gebied';
  if (h.startsWith('museum-')) return 'museum';
  if (h === 'bronnen' || h.startsWith('bron-')) return 'bronnen';
  if (['gebieden', 'over', 'filters', 'lagen', 'zoeken'].includes(h)) return h;
  return 'kaart';
}

function route(alleenOpnieuw = false) {
  const h = huidig();
  if (alleenOpnieuw !== true) {
    const vorige = geschiedenis[geschiedenis.length - 1];
    if (vorige !== undefined) scrollPos.set(vorige, inhoud.scrollTop);
    var terugGegaan = geschiedenis.length > 1 && geschiedenis[geschiedenis.length - 2] === h;
    if (terugGegaan) geschiedenis.pop();
    else if (vervangVolgende && geschiedenis.length) geschiedenis[geschiedenis.length - 1] = h;
    else if (vorige !== h) geschiedenis.push(h);
    vervangVolgende = false;
  }
  const soort = soortVan(h);
  // welke tab hoort erbij? subpagina's (gebied, filters, lagen) houden de tab waar je vandaan kwam
  let tab = { kaart: 'kaart', zoeken: 'kaart', gebieden: 'gebieden', bronnen: 'bronnen', over: 'over' }[soort];
  if (!tab) tab = herkomst || (soort === 'gebied' ? 'gebieden' : 'kaart');
  herkomst = tab;
  document.querySelectorAll('[data-tab]').forEach(a => a.toggleAttribute('aria-current', a.dataset.tab === tab));
  document.querySelectorAll('[data-tab][aria-current]').forEach(a => a.setAttribute('aria-current', 'page'));

  const m = mobiel();
  werk.dataset.scherm = soort === 'kaart' && m ? 'kaart' : 'pagina';
  werk.classList.toggle('breed', ['gebied', 'bronnen', 'over', 'museum'].includes(soort));
  if (!m) kaart.invalidateSize({ pan: false }); // paneelbreedte kan net veranderd zijn; vóór het vliegen bijwerken

  const vlucht = !geenVlucht; geenVlucht = false;
  if (soort !== 'kaart') toonKaartje(null);
  if (soort === 'kaart') {
    const ruwId = h.startsWith('kaart-') ? h.slice(6) : null;
    const dm = ruwId && /^(VP-\d+)_(\d+)$/.exec(ruwId);   // #kaart-VP-0012_3: het vierde punt van een MultiPoint-vindplaats
    const id = dm ? dm[1] : ruwId;
    const vp = id && id.startsWith('VP-') ? D.vp.get(id) : null;
    if (id && id.startsWith('VP-') && !bijlagenKlaar) vpWacht = ruwId;
    if (vp && opKaart(vp)) { // vindplaats: punt oplichten, kaartje (telefoon) of gebiedspagina met de vindplaats (desktop)
      const nieuwDeel = dm && +dm[2] < vpPunten(vp).length ? +dm[2] : null;
      if (vpGeselecteerd !== id || vpDeel !== nieuwDeel) { vpGeselecteerd = id; vpDeel = nieuwDeel; tekenVindplaatsen(); }
      selecteer(vp.properties.gebied_id);
      if (m) toonVpKaartje(id, vpDeel); else toonGebied(vp.properties.gebied_id, id);
      if (vlucht) vliegNaarVp(vp);
      else if (m) schuifBoven(L.latLng(...vpPunten(vp)[vpDeel ?? 0].slice().reverse()), STRAAL[vp.properties.ligging.nauwkeurigheid]);
      if (terugGegaan && scrollPos.has(h)) inhoud.scrollTop = scrollPos.get(h);
      return;
    }
    if (vpGeselecteerd) { vpGeselecteerd = null; vpDeel = null; tekenVindplaatsen(); }
    const f = id && D.gebied.get(id);
    selecteer(f ? id : null);
    if (m) toonKaartje(f ? id : null);
    if (f && vlucht) vliegNaar(f);
    else if (m && f) schuifBoven(gebiedPunt(f), 0);
    else if (f) toonGebied(id);
    else if (inhoud.dataset.pagina !== 'start' || alleenOpnieuw === true) toonLijst('start');
  } else {
    if (vpGeselecteerd) { vpGeselecteerd = null; vpDeel = null; }
    if (soort !== 'gebied') selecteer(null);
    if (soort === 'gebied') toonGebied(h.slice(7));
    else if (soort === 'gebieden') toonLijst('lijst');
    else if (soort === 'zoeken') toonLijst('zoek');
    else if (soort === 'museum') toonMuseum(...h.slice(7).split('-').map(Number));
    else if (soort === 'bronnen') toonBronnen(h.startsWith('bron-') ? h.slice(5) : null);
    else if (soort === 'over') toonOver();
    else if (soort === 'filters') toonFilters();
    else if (soort === 'lagen') toonLagen();
  }
  if (terugGegaan && scrollPos.has(h)) inhoud.scrollTop = scrollPos.get(h);
}

function zetInhoud(html, pagina) {
  inhoud.innerHTML = html;
  inhoud.dataset.pagina = pagina || '';
  labelTabellen(inhoud);
  inhoud.scrollTop = 0;
  inhoud.querySelectorAll('[data-terug]').forEach(b => b.onclick = () => terug(b.dataset.terug));
}

// bovenrand van een subpagina: terugknop links, eventueel een knop rechts
function paginakop(rechts = '', titel = '') {
  const doel = { kaart: 'kaart', gebieden: 'gebieden', bronnen: 'bronnen', over: 'over' }[herkomst] || 'kaart';
  // de knop gaat terug in de geschiedenis: noem dan ook het scherm waar je echt naartoe gaat
  const vorige = geschiedenis.length > 1 ? soortVan(geschiedenis[geschiedenis.length - 2]) : doel;
  const label = { kaart: 'Kaart', gebieden: 'Gebieden', bronnen: 'Bronnen', over: 'Over', zoeken: 'Zoeken', gebied: 'Terug', filters: 'Filters', lagen: 'Kaartlagen' }[vorige] || 'Terug';
  return `<div class="paginakop"><button type="button" class="terugknop" data-terug="${doel}" aria-label="Terug naar ${label}">${ICO.terug}<span>${label}</span></button>
    ${titel ? `<b class="kop-titel">${esc(titel)}</b>` : ''}<span class="kop-rechts">${rechts}</span></div>`;
}

function gebiedPunt(f) { // een punt om het gebied bij te laten staan: de speld of het midden van het vlak
  const g = f.geometry;
  if (g?.type === 'Point') return L.latLng(g.coordinates[1], g.coordinates[0]);
  if (g) return L.geoJSON(g).getBounds().getCenter();
  if (f.bbox) return L.latLngBounds([[f.bbox[1], f.bbox[0]], [f.bbox[3], f.bbox[2]]]).getCenter();
  return f.properties.punt ? L.latLng(f.properties.punt[1], f.properties.punt[0]) : kaart.getCenter();
}
function vliegNaar(f) {
  if (f && !f.geometry && f.bbox) { const [w, s, o, n] = f.bbox; kaart.flyToBounds([[s, w], [n, o]], mobiel() ? { paddingTopLeft: [24, 80], paddingBottomRight: [64, 140], duration: .6 } : { padding: [30, 30], duration: .6 }); return; }
  if (!f?.geometry) return;
  const m = mobiel();
  const opties = m ? { paddingTopLeft: [24, 80], paddingBottomRight: [64, 140], duration: .6 } : { padding: [30, 30], duration: .6 };
  const g = f.geometry;
  if (g.type === 'Point') {
    const z = f.properties.locatie?.gevoelig ? 11 : 12;
    const ll = L.latLng(g.coordinates[1], g.coordinates[0]);
    if (m) kaart.flyTo(vliegDoel(ll, z, 0), z, { duration: .6 }); // onderin staat het kaartje else kaart.flyTo(ll, z, { duration: .6 });
  } else kaart.flyToBounds(L.geoJSON(g).getBounds(), opties);
}

// ---------- foto's (data/afbeeldingen.json, alleen vrije licenties) ----------
// srcset uit de opgeslagen formaten; breedte en hoogte vast in het element, dus niets verspringt tijdens het laden
function fotoImg(a, { sizes = '100vw', laden = 'lazy', cls = '' } = {}) {
  const v = Object.entries(a.varianten || {}).sort((x, y) => x[0] - y[0]);
  return `<img class="${cls}" src="${esc(a.bestand)}" ${v.length > 1 ? `srcset="${v.map(([w, f]) => `${esc(f)} ${w}w`).join(', ')}" sizes="${sizes}"` : ''} width="${a.breedte}" height="${a.hoogte}" alt="${esc(a.beschrijving)}" loading="${laden}" decoding="async">`;
}
const fotoVermelding = a => `<a class="foto-bron" href="${esc(a.bron)}" rel="noopener" target="_blank">Foto: ${esc(a.maker)} · ${esc(a.licentie)}</a>`;
const fotoKlein = a => a ? `<span class="foto-klein">${fotoImg(a, { sizes: '160px' })}</span>` : '';

// volledig scherm: de foto zo groot mogelijk, met beschrijving en naamsvermelding; sluiten met de knop, Escape of tik ernaast
function toonFotoGroot(id) {
  const a = D.ruw.afbeeldingen.find(x => x.id === id);
  if (!a) return;
  let dlg = $('#fotogroot');
  if (!dlg) {
    dlg = document.createElement('dialog');
    dlg.id = 'fotogroot'; dlg.className = 'fotogroot'; dlg.setAttribute('aria-label', 'Foto');
    document.body.append(dlg);
    dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('.fotogroot-sluit')) dlg.close(); });
  }
  const groot = Object.entries(a.varianten || {}).sort((x, y) => y[0] - x[0])[0]?.[1] || a.bestand;
  dlg.innerHTML = `<button type="button" class="sluit fotogroot-sluit" aria-label="Foto sluiten">${ICO.sluit}</button>
    <figure><img src="${esc(groot)}" width="${a.breedte}" height="${a.hoogte}" alt="${esc(a.beschrijving)}">
    <figcaption>${a.soort === 'vondsttype' ? '<b>Voorbeeld van dit type</b> · ' : ''}${esc(a.beschrijving)}<br>${fotoVermelding(a)}</figcaption></figure>`;
  dlg.showModal();
}
inhoud.addEventListener('click', e => { const k = e.target.closest('[data-foto]'); if (k) { e.preventDefault(); toonFotoGroot(k.dataset.foto); } });

// ---------- vast kaartje onderin (telefoon) ----------
function toonKaartje(id) {
  const el = $('#kaartje');
  if (el.dataset.archis) { if (id) sluitArchisKaartje(); else return; } // het ARCHIS-kaartje sluit door een tik ernaast, de sluitknop, of een ander kaartje
  const f = id && D.gebied.get(id);
  werk.classList.toggle('kaartje-open', !!f); if (f) zetBronvermelding(false);
  if (!f) { el.hidden = true; el.innerHTML = ''; return; }
  if (legendaOpen) zetLegenda(false);
  const p = f.properties, cat = catVan(p), st = hoofdstatus(p);
  const n = vondstenVanGebied(D, id).length;
  const fk = D.foto.get(id);
  el.classList.toggle('met-foto', !!fk);
  el.innerHTML = `<a class="kaartje-link" href="#gebied-${esc(id)}" style="--c:${cat.kleur}">${fotoKlein(fk)}
      <span class="kaartje-kop"><b>${esc(p.naam)}</b><span class="badge st-${st}" title="${esc(D.status.get(st)?.naam)}">${st}</span></span>
      <small>${esc(cat.kort)} · ${esc(String(p.provincie || '').split(/[,;/]/)[0])}${n ? ` · <b>${n}</b> vondst${n > 1 ? 'en' : ''}` : ''}</small>
      <span class="kaartje-meer">Bekijk gebied ${ICO.verder}</span></a>
    <button type="button" class="sluit" id="kaartje-sluit" aria-label="Kaartje sluiten">${ICO.sluit}</button>`;
  el.hidden = false;
  $('#kaartje-sluit').onclick = () => vervang('kaart');
}

// ---------- gebiedenlijst (ook zoeken, en het startpaneel op desktop) ----------
const kortPeriode = naam => naam === 'Steentijd, niet nader gedateerd' ? 'Steentijd (ongedateerd)' : naam;

function toonLijst(modus) {
  if (metDetails(() => toonLijst(modus), modus === 'start' ? 'start' : modus, true)) return;
  const kop = modus === 'zoek' ? paginakop('', 'Zoeken')
    : modus === 'start' ? '<h1 class="paginatitel start-kop">Steentijd in het Nederlandse landschap</h1>'
    : '<h1 class="paginatitel">Gebieden</h1>';
  zetInhoud(`
    <div id="lijstpagina" data-modus="${modus}">
      ${kop}
      <div class="zoekrij">
        <label class="sr" for="zoek">Zoek gebied</label>
        <input type="search" id="zoek" placeholder="Gebied of plaats" value="${esc(zoekterm)}" autocomplete="off" enterkeyhint="search">
        <a class="knop filterknop" href="#filters" id="filterknop" aria-label="Filters">${ICO.filter}<span>Filters</span><b class="tel" data-filtertel hidden></b></a>
      </div>
      <div id="resultaat"></div>
    </div>`, modus === 'start' ? 'start' : modus);
  const zoek = $('#zoek');
  let t; zoek.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { zoekterm = zoek.value.trim(); tekenResultaat(); }, 160); });
  zoek.addEventListener('keydown', e => { if (e.key === 'Enter') zoek.blur(); });
  tekenResultaat();
  zetFilterTellers();
  if (modus === 'zoek') setTimeout(() => zoek.focus({ preventScroll: true }), 50);
}

function kaartje(f) {
  const p = f.properties, cat = catVan(p), st = hoofdstatus(p);
  const n = vondstenVanGebied(D, p.id).length;
  const volg = D.ruw.classificatie.perioden.map(x => x.id);
  const ps = [...periodenVanGebied(D, f)].filter(x => D.periode.has(x)).sort((a, b) => volg.indexOf(a) - volg.indexOf(b)).map(x => kortPeriode(D.periode.get(x).naam));
  const fk = D.foto.get(p.id);
  return `<li><a class="kaartje${fk ? ' met-foto' : ''}" href="#gebied-${p.id}" style="--c:${cat.kleur}">${fotoKlein(fk)}
    <span class="kaartje-kop"><b>${esc(p.naam)}</b><span class="badge st-${st}" title="${esc(D.status.get(st)?.naam)}">${st}</span></span>
    <small>${esc(cat.kort)} · ${esc(String(p.provincie || '').split(/[,;/]/)[0])}${n ? ` · <b>${n}</b> vondst${n > 1 ? 'en' : ''}` : ''}</small>
    ${ps.length ? `<span class="perioden">${ps.map(x => `<span>${esc(x)}</span>`).join('')}</span>` : ''}</a></li>`;
}

function tekenResultaat() {
  const vak = $('#resultaat'); if (!vak) return;
  const zicht = D.gebieden.filter(f => zichtbaar(f));
  const nf = aantalFilters();
  const filterRegel = nf ? `<p class="teller" id="teller"><b>${zicht.length.toLocaleString('nl-NL')}</b> van ${D.gebieden.length.toLocaleString('nl-NL')} gebieden zichtbaar · <button type="button" class="linkknop" id="wis">Filters wissen</button></p>` : '';
  if (zoekterm) {
    const q = zoekterm.toLowerCase();
    // eerst gebieden waarvan de naam past (begin van de naam vóór ergens in de naam), daarna plaats en omschrijving
    const score = f => { const n = f.properties.naam.toLowerCase(); return n.startsWith(q) ? 0 : n.includes(q) ? 1 : 2; };
    const lijst = zicht.filter(f => past(f, q)).sort((a, b) => (score(a) - score(b)) || (uitgewerkt(b) - uitgewerkt(a)) || a.properties.naam.localeCompare(b.properties.naam, 'nl'));
    vak.innerHTML = `${filterRegel}<h2 class="sectie">${lijst.length ? `${lijst.length} gevonden` : 'Niets gevonden'}</h2>
      ${lijst.length ? `<ul class="lijst">${lijst.slice(0, 80).map(itemHtml).join('')}</ul>${lijst.length > 80 ? `<p class="teller">en nog ${lijst.length - 80}: typ verder om te verfijnen</p>` : ''}` : `<p class="leeg">Probeer een andere naam of plaats${nf ? ', of wis de filters' : ''}.</p>`}`;
  } else {
    const uit = zicht.filter(uitgewerkt).sort((a, b) => vondstenVanGebied(D, b.properties.id).length - vondstenVanGebied(D, a.properties.id).length || a.properties.naam.localeCompare(b.properties.naam, 'nl'));
    const rest = zicht.filter(f => !uitgewerkt(f));
    const perCat = D.ruw.classificatie.categorieen.map(c => [c, rest.filter(f => f.properties.categorie === c.id)]).filter(([, l]) => l.length);
    vak.innerHTML = `${filterRegel}
      <h2 class="sectie">Uitgewerkte gebieden <span class="n">${uit.length}</span></h2>
      ${uit.length ? `<ul class="kaartjes">${uit.map(kaartje).join('')}</ul>` : '<p class="leeg">Geen uitgewerkte gebieden met deze filters.</p>'}
      ${perCat.length ? `<h2 class="sectie">Overige gebieden <span class="n">${rest.length.toLocaleString('nl-NL')}</span></h2>
        ${perCat.map(([c, l]) => `<details class="groep" data-groep="${c.id}"><summary><span class="sym" style="--c:${c.kleur}"></span>${esc(c.naam)}<span class="n">${l.length.toLocaleString('nl-NL')}</span></summary><ul class="lijst"></ul></details>`).join('')}` : ''}`;
    // lange lijsten pas opbouwen als je de groep opent
    vak.querySelectorAll('details.groep').forEach(d => d.addEventListener('toggle', () => {
      const ul = d.querySelector('ul');
      if (d.open && !ul.childElementCount) ul.innerHTML = rest.filter(f => f.properties.categorie === d.dataset.groep).sort((a, b) => a.properties.naam.localeCompare(b.properties.naam, 'nl')).map(itemHtml).join('');
    }));
  }
  $('#wis')?.addEventListener('click', () => { wisFilters(); tekenResultaat(); });
}

function itemHtml(f) {
  const p = f.properties, st = hoofdstatus(p);
  const ps = [...periodenVanGebied(D, f)].map(x => D.periode.get(x)?.naam).filter(Boolean).map(kortPeriode).join(', ');
  return `<li><a class="item" href="#gebied-${p.id}"><span class="sym ${st}" style="--c:${kleur(f)}"></span><b>${esc(p.naam)}</b><span class="badge st-${st}">${st}</span>
    <small>${esc(p.provincie)}${p.oppervlakte_ha ? ' · ' + Math.round(p.oppervlakte_ha).toLocaleString('nl-NL') + ' ha' : ''}${ps ? ' · ' + esc(ps) : ''}${heeftLocatie(f) ? '' : ' · geen kaartlocatie'}${p.locatie?.gevoelig ? ' · locatie gegeneraliseerd' : ''}</small></a></li>`;
}

// ---------- filterpagina ----------
function toonFilters(alleenTellers = false) {
  if (!alleenTellers && metDetails(() => toonFilters(), 'filters', true)) return;
  const c = D.ruw.classificatie;
  const n = D.gebieden.filter(f => zichtbaar(f)).length;
  const zonderLocatie = D.gebieden.filter(f => !heeftLocatie(f) && zichtbaar(f)).length;
  if (alleenTellers && inhoud.querySelector('#flt')) {
    inhoud.querySelectorAll('[data-cat]').forEach(b => { b.querySelector('.n').textContent = D.gebieden.filter(f => f.properties.categorie === b.dataset.cat && zichtbaar(f, 'cat')).length; b.setAttribute('aria-pressed', F.cats.includes(b.dataset.cat)); });
    inhoud.querySelectorAll('[data-sub]').forEach(b => { b.querySelector('.n').textContent = D.gebieden.filter(f => f.properties.subtype === b.dataset.sub && zichtbaar(f, 'cat')).length; b.setAttribute('aria-pressed', !F.subUit.includes(b.dataset.sub)); });
    inhoud.querySelectorAll('[data-status]').forEach(b => b.setAttribute('aria-pressed', F.status.includes(b.dataset.status)));
    inhoud.querySelectorAll('[data-per]').forEach(b => b.setAttribute('aria-pressed', b.dataset.per === 'alle' ? !F.perioden.length : F.perioden.includes(b.dataset.per)));
    $('#teller').innerHTML = tellerTekst(n, zonderLocatie);
    $('#klaar').textContent = `Toon ${n.toLocaleString('nl-NL')} gebieden`;
    return;
  }
  const provincies = [...new Set(D.ruw.provincies.features.map(f => f.properties.naam))].sort();
  const vt = c.vondsttypen;
  const gebruikteTypen = new Set(D.ruw.vondsten.map(v => v.vondsttype));
  const opt = (lijst) => lijst.map(t => `<option value="${esc(t.id)}" ${F.vondsttype === t.id ? 'selected' : ''}>${esc(t.naam)}${gebruikteTypen.has(t.id) ? '' : ' (nog geen vondsten)'}</option>`).join('');
  zetInhoud(`
    <div id="flt" class="volpagina">
      <div class="paginakop sluitkop"><b class="kop-titel">Filters</b><button type="button" class="linkknop" id="reset">Wissen</button>
        <button type="button" class="sluit" data-terug="kaart" aria-label="Filters sluiten">${ICO.sluit}</button></div>
      <p class="teller" id="teller">${tellerTekst(n, zonderLocatie)}</p>

      <label class="veld">Soort gebied</label>
      <div class="rij">${c.categorieen.map(k => `<button type="button" class="chip" data-cat="${k.id}" aria-pressed="${F.cats.includes(k.id)}"><span class="sym" style="--c:${k.kleur}"></span>${esc(k.kort)} <span class="n">${D.gebieden.filter(f => f.properties.categorie === k.id && zichtbaar(f, 'cat')).length}</span></button>`).join('')}</div>

      ${(c.subtypes || []).length ? `<div class="rij">${c.subtypes.map(k => `<button type="button" class="chip" data-sub="${k.id}" aria-pressed="${!F.subUit.includes(k.id)}"><span class="sym" style="--c:${k.kleur}"></span>${esc(k.kort)} <span class="n">${D.gebieden.filter(f => f.properties.subtype === k.id && zichtbaar(f, 'cat')).length}</span></button>`).join('')}</div>` : ''}

      <label class="veld">Periode</label>
      <div class="rij"><button type="button" class="chip" data-per="alle" aria-pressed="${!F.perioden.length}">Alle</button>${c.perioden.map(p => `<button type="button" class="chip" data-per="${p.id}" aria-pressed="${F.perioden.includes(p.id)}">${esc(kortPeriode(p.naam))}</button>`).join('')}</div>

      <label class="veld">Bewijs</label>
      <div class="rij">${c.statussen.map(s => `<button type="button" class="chip" data-status="${s.id}" aria-pressed="${F.status.includes(s.id)}" title="${esc(s.omschrijving)}"><span class="sym ${s.id}" style="--c:var(--ink)"></span>${s.id} · ${esc(s.naam)}</button>`).join('')}</div>

      <div class="twee">
        <div><label class="veld" for="prov">Provincie</label>
        <select id="prov"><option value="">Alle</option>${provincies.map(p => `<option ${F.provincie === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}<option ${F.provincie === 'Noordzee' ? 'selected' : ''} value="Noordzee">Noordzee</option></select></div>
        <div><label class="veld" for="vtype">Vondsttype</label>
        <select id="vtype"><option value="">Alle</option>
          <optgroup label="Archeologie">${opt(vt.archeologie)}</optgroup>
          <optgroup label="Paleontologie">${opt(vt.paleontologie)}</optgroup></select></div>
      </div>
      <p><a class="knop breed-knop" href="#lagen">${ICO.lagen}<span>Kaartlagen</span></a></p>
      <div class="klaar-rij"><button type="button" class="knop primair" id="klaar">Toon ${n.toLocaleString('nl-NL')} gebieden</button></div>
    </div>`, 'filters');

  inhoud.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { schakel(F.cats, b.dataset.cat); filtersGewijzigd(); });
  inhoud.querySelectorAll('[data-sub]').forEach(b => b.onclick = () => { F.subUit = F.subUit || []; schakel(F.subUit, b.dataset.sub); filtersGewijzigd(); });
  inhoud.querySelectorAll('[data-status]').forEach(b => b.onclick = () => { schakel(F.status, b.dataset.status); filtersGewijzigd(); });
  inhoud.querySelectorAll('[data-per]').forEach(b => b.onclick = () => {
    if (b.dataset.per === 'alle') F.perioden = []; else { schakel(F.perioden, b.dataset.per); normaliseerPerioden(); }
    filtersGewijzigd();
  });
  $('#prov').onchange = e => { F.provincie = e.target.value; filtersGewijzigd(); };
  $('#vtype').onchange = e => { F.vondsttype = e.target.value; filtersGewijzigd(); };
  $('#reset').onclick = () => { wisFilters(); toonFilters(); };
  $('#klaar').onclick = () => terug('kaart');
}
// Alle perioden aan is hetzelfde als geen periodefilter. Anders zou "alles aan" juist alle gebieden
// zonder bekende periode verbergen (de 1.300+ stuifzanden uit landelijke kaarten).
function normaliseerPerioden() {
  const alle = D.ruw.classificatie.perioden.map(x => x.id);
  F.perioden = F.perioden.filter(x => alle.includes(x));
  if (F.perioden.length && alle.every(x => F.perioden.includes(x))) F.perioden = [];
}
function schakel(lijst, w) { const i = lijst.indexOf(w); i < 0 ? lijst.push(w) : lijst.splice(i, 1); }
function tellerTekst(n, z) {
  return `<b>${n.toLocaleString('nl-NL')}</b> van ${D.gebieden.length.toLocaleString('nl-NL')} gebieden zichtbaar${F.perioden.length ? ' · alleen gebieden met de gekozen periode' : ''}${z ? ` · ${z} zonder kaartlocatie (zie <a href="#gebieden">lijst</a>)` : ''}`;
}

// ---------- kaartlagen ----------
function toonLagen() {
  zetInhoud(`
    <div id="lagenpagina" class="volpagina lagen">
      <div class="paginakop sluitkop"><b class="kop-titel">Kaartlagen</b>
        <button type="button" class="sluit" data-terug="kaart" aria-label="Kaartlagen sluiten">${ICO.sluit}</button></div>
      <fieldset><legend>Achtergrond</legend>
      ${D.ruw.lagen.achtergronden.map(l => `<label><input type="radio" name="basis" value="${l.id}" ${(F.basis || D.ruw.lagen.achtergronden.find(x => x.standaard)?.id) === l.id ? 'checked' : ''}> ${esc(l.naam)}</label>`).join('')}</fieldset>
      <fieldset><legend>Landschapslagen</legend>
      ${D.ruw.lagen.themalagen.map(l => `<label><input type="checkbox" name="thema" value="${l.id}" ${themaLagen.has(l.id) ? 'checked' : ''}> ${esc(l.naam)} ${l.status !== 'getest' ? '<span class="st">(ongetest)</span>' : ''}</label>`).join('')}</fieldset>
      <fieldset><legend>Vindplaatsen</legend>
      <label><input type="checkbox" id="vp" ${F.vindplaatsen ? 'checked' : ''}> Vindplaatsen met ligging uit de bron</label></fieldset>
      <fieldset><legend>ARCHIS steentijd (heel Nederland)</legend>
      <label><input type="checkbox" id="archis" ${archisGewenst() ? 'checked' : ''}> Alle ARCHIS-meldingen met steentijdvondsten</label>
      <p class="laag-uitleg">Meldingen uit ARCHIS 1 (2002) en ARCHIS 2 (2002–2015) met een steentijdvondst, ook buiten de gebieden van de atlas. Het gaat om meldingen, niet om gecontroleerde vondsten. Meldingen na 2015 ontbreken. De laag staat standaard aan en komt na het eerste beeld op de achtergrond binnen (ca. 0,3 MB). Zet je haar uit, dan onthoudt de atlas dat.</p></fieldset>
      <fieldset><legend>Kust en Noordzee</legend>
      <label><input type="checkbox" id="kust-suppleties" ${F.suppleties === true ? 'checked' : ''}> Suppleties (zand op strand en vooroever)</label>
      <p class="laag-uitleg">Waar Rijkswaterstaat zand heeft opgespoten, met jaar en volume (1952–2025), plus 22 geplande suppleties. Het zand komt uit de Noordzee. Per kustvak staat erbij of er steentijdmeldingen (ARCHIS) of terreinen (AMK) binnen 250 m liggen. Het zandwinvak staat er alleen bij als de bron het noemt (suppletieprogramma 2026). Staat standaard uit; 0,04 MB.</p>
      <label><input type="checkbox" id="kust-winvakken" ${F.winvakken === true ? 'checked' : ''}> Zandwinvakken op de Noordzee</label>
      <p class="laag-uitleg">De vakken waar zand uit de Noordzee gewonnen mag worden (Rijkswaterstaat, CC0). Standaard uit.</p></fieldset>
      <fieldset><legend>Archeologische monumenten</legend>
      <label><input type="checkbox" id="extra-amkextra" ${F.amkextra === true ? 'checked' : ''}> AMK-extra's (nieuw of gewijzigd sinds 2014)</label>
      <p class="laag-uitleg">Archeologische rijksmonumenten (Rijksmonumentenregister, RCE, CC BY 4.0) die anders zijn dan op de Archeologische Monumentenkaart van 2014: nieuw, beschermd geworden, andere begrenzing of niet meer in het register. Tik op een vlak voor wat er veranderde. Staat standaard uit; 0,04 MB.</p></fieldset>
      <fieldset><legend>Museumvondsten</legend>
      <label><input type="checkbox" id="extra-musea" ${F.musea === true ? 'checked' : ''}> Steentijdvoorwerpen in museumcollecties</label>
      <p class="laag-uitleg">Voorwerpen uit Nederlandse museumcollecties (Rijksmuseum van Oudheden, Museon, Valkhof Museum e.a., via Europeana, metadata CC0), per plaats. De ligging is alleen de plaats- of gemeentenaam uit het museumrecord: de punt is het middelpunt van de woonplaats (gevuld) of de gemeente (open), niet de vindplek. Tik op een punt voor de lijst met foto's. Staat standaard uit.</p></fieldset>
      <fieldset><legend>Onderzoek (ARCHIS 2)</legend>
      <label><input type="checkbox" id="extra-onderzocht" ${F.onderzocht === true ? 'checked' : ''}> Onderzocht zonder steentijdmelding</label>
      <p class="laag-uitleg">Waar tussen 2002 en 2015 veldonderzoek is gedaan (boring, proefsleuf, opgraving of kartering) en ARCHIS 2 geen steentijdvondst meldt, als lichtgrijze arcering. Niet gemeld is niet hetzelfde als niet aanwezig. Bureauonderzoek staat er niet in. Zichtbaar vanaf zoom 11; de kaart haalt alleen de stukken op die in beeld zijn (5 tot 60 KB). Staat standaard uit.</p></fieldset>
      <div class="klaar-rij"><button type="button" class="knop primair" id="klaar">Klaar</button></div>
    </div>`, 'lagen');
  inhoud.querySelectorAll('input[name=basis]').forEach(r => r.onchange = () => zetBasislaag(r.value, true));
  inhoud.querySelectorAll('input[name=thema]').forEach(r => r.onchange = () => { zetThema(r.value, r.checked); tekenLegenda(); });
  $('#archis').onchange = e => zetArchis(e.target.checked);
  $('#kust-suppleties').onchange = e => zetKust('suppleties', e.target.checked);
  $('#kust-winvakken').onchange = e => zetKust('winvakken', e.target.checked);
  $('#extra-amkextra').onchange = e => zetExtra('amkextra', e.target.checked);
  $('#extra-musea').onchange = e => zetExtra('musea', e.target.checked);
  $('#extra-onderzocht').onchange = e => zetExtra('onderzocht', e.target.checked);
  $('#vp').onchange = e => { F.vindplaatsen = e.target.checked; bewaar(); tekenVindplaatsen(); tekenLegenda(); };
  $('#klaar').onclick = () => terug('kaart');
}

// ---------- gebiedspagina ----------
function selecteer(id) {
  const oud = geselecteerd; geselecteerd = id;
  if (selectieVlak) { kaart.removeLayer(selectieVlak); selectieVlak = null; }
  const sf = id && D.gebied.get(id);
  if (sf?.geometry && sf.geometry.type !== 'Point' && !sf.properties.locatie?.gevoelig) {
    selectieVlak = L.geoJSON(sf, { interactive: false, style: () => ({ ...vlakStijl(sf, true), renderer: undefined }) }).addTo(kaart);
  }
  document.getElementById('kaartvlak').dataset.selectie = selectieVlak ? 'vlak' : '';
  hergroepeer();
  tekenVindplaatsen();
  for (const k of [oud, id]) {
    const f = k && D.gebied.get(k);
    if (!f || f.properties.locatie?.gevoelig) continue;
    for (const m of markers.get(k) || []) {
      if (m instanceof L.GeoJSON) m.setStyle(vlakStijl(f, k === id));
      else if (m instanceof L.Marker) m.getElement()?.querySelector('.speld')?.classList.toggle('actief', k === id);
      else if (m.setStyle) m.setStyle(f.geometry?.type === 'Point' ? stijl(f, k === id) : ankerStijl(f, k === id));
    }
  }
}

function toonGebied(id, focusVp = null) {
  if (metDetails(() => toonGebied(id, focusVp), 'gebied')) return;
  const f = D.gebied.get(id);
  if (!f) return zetInhoud(`${paginakop()}<p class="leeg">Gebied ${esc(id)} bestaat niet.</p>`, 'gebied');
  const p = f.properties, cat = catVan(p), st = hoofdstatus(p);
  selecteer(id);
  if (!mobiel() && !focusVp) vliegNaar(f); // vindplaats gekozen: daar vliegt de kaart al heen. Op de telefoon ligt de kaart achter de pagina: pas vliegen bij 'Op de kaart'
  const vondsten = vondstenVanGebied(D, id);
  const vps = D.vindplaatsenPerGebied.get(id) || [];
  const bronnen = new Set();
  const ref = lijst => (lijst || []).map(r => { bronnen.add(r.id); const b = D.bron.get(r.id); return `<a class="bref" href="#bron-${r.id}" title="${esc(b?.titel)}">${esc(bronKort(b))}${r.pagina ? (String(r.pagina).startsWith('pdf-p.') ? ', ' : ', p. ') + esc(r.pagina) : ''} [${r.id}]</a>`; }).join('; ');
  const kortRef = lijst => (lijst || []).map(r => { bronnen.add(r.id); const b = D.bron.get(r.id); return `<a class="bref kort" href="#bron-${r.id}" title="${esc(bronKort(b))}: ${esc(b?.titel)}">${r.id}</a>`; }).join(' ');
  const statusBadge = (s, b) => `<span class="badge st-${s}" title="${esc(D.status.get(s)?.omschrijving)}">${s} · ${esc(D.status.get(s)?.naam)}</span>${b ? `<span>betrouwbaarheid: ${esc(b)}</span>` : ''}`;
  const bewering = b => `<div class="bewering"><p>${esc(b.tekst)}</p><div class="meta">${statusBadge(b.status, b.betrouwbaarheid)}${b.bronnen?.length ? `<span>Bron: ${ref(b.bronnen)}</span>` : '<span>Geen bron</span>'}</div>${b.onzekerheid ? `<p class="onzeker">${esc(b.onzekerheid)}</p>` : ''}</div>`;

  const SECTIES = [
    ['geologie', 'Geologie en geomorfologie'], ['ontstaan', 'Ontstaansgeschiedenis'], ['landschap', 'Landschap en landschapsontwikkeling'],
    ['relatie', 'Relatie met waterlopen, beekdalen, vennen en dekzandruggen'], ['archeologie', 'Archeologie'], ['paleontologie', 'Paleontologie'],
    ['onderzoek', 'Onderzoeken en rapporten'], ['toestand', 'Huidige toestand']];
  const per = Object.fromEntries(SECTIES.map(([k]) => [k, (p.beweringen || []).filter(b => b.onderwerp === k)]));
  const ontbreekt = SECTIES.filter(([k]) => !per[k].length && k !== 'toestand').map(([, n]) => n);

  const coord = f.geometry?.type === 'Point' && !p.locatie?.gevoelig ? `${f.geometry.coordinates[1].toFixed(5)}, ${f.geometry.coordinates[0].toFixed(5)}` : null;
  const arch = vondsten.filter(v => v.domein === 'archeologie'), pal = vondsten.filter(v => v.domein === 'paleontologie');
  const vtab = (lijst, isArch) => lijst.length ? `<table class="stack"><thead><tr><th>Vondst</th>${isArch ? '<th>Periode</th>' : ''}<th>Determinatie</th><th>Status</th><th>Bron</th></tr></thead><tbody>${lijst.map(v => `
    <tr><td>${(t => t ? `<button type="button" class="foto-type" data-foto="${esc(t.id)}" aria-label="Voorbeeldfoto: ${esc(t.beschrijving)}">${fotoImg(t, { sizes: '112px' })}</button>` : '')(D.typeFoto.get(v.vondsttype))}<b>${esc(D.vondsttype.get(v.vondsttype)?.naam)}</b>${v.aantal ? ` (${v.aantal}×)` : ''}<br><small>${esc(v.omschrijving)}</small>${v.onzekerheid ? `<br><small class="onzeker">${esc(v.onzekerheid)}</small>` : ''}</td>
    ${isArch ? `<td>${esc(D.periode.get(v.periode)?.naam || '–')}${v.cultuur ? '<br><small>' + esc(D.cultuur.get(v.cultuur)?.naam) + '</small>' : ''}</td>` : ''}
    <td>${esc(D.determinatie.get(v.determinatie)?.naam)}</td><td><span class="badge st-${v.status}">${v.status}</span> <small>${esc(v.betrouwbaarheid)}</small></td><td>${ref(v.bronnen)}</td></tr>`).join('')}</tbody></table>` : '<p class="ontbreekt">Nog geen vondsten geregistreerd.</p>';

  const tl = [...(p.tijdlijn || [])].sort((a, b) => a.t - b.t);
  const spring = [['tijdlijn', 'Tijdlijn', tl.length], ['vondsten', 'Vondsten', vondsten.length], ['bronnen', 'Bronnen', 1]].filter(x => x[2]);
  const tlHtml = tl.length ? `<ol class="tijdlijn">${tl.map((x, i) => {
    const breuk = i > 0 && tl[i - 1].t < 0 && x.t > 0 ? '<li class="breuk">… tienduizenden jaren later …</li>' : '';
    return `${breuk}<li class="${esc(x.soort)}"><span class="wanneer">${esc(x.label)}</span><span class="soort">${{ mens: 'mens', landschap: 'landschap', onderzoek: 'onderzoek' }[x.soort] || ''}${x.onzeker ? ' · onzeker' : ''}</span><br>${esc(x.tekst)} <small>${ref(x.bronnen)}</small></li>`;
  }).join('')}</ol>` : '<p class="ontbreekt">Nog geen tijdlijn: er zijn nog geen gedateerde landschaps- of bewoningsfasen met bron vastgelegd.</p>';

  // vindplaats met ligging volgens de bron; met een punt op de kaart: knop "Op de kaart"
  function vpItem(v) {
    const q = v.properties, l = q.ligging || {}, s = vpSamenvatting(v);
    (l.bronnen || []).forEach(r => bronnen.add(r.id));
    return `<li class="vindplaats${q.id === focusVp ? ' focus' : ''}" id="vp-${esc(q.id)}">
      <div class="vp-kop"><b>${esc(q.naam)}</b>${opKaart(v) ? `<a class="knop klein opkaart-vp" href="#kaart-${esc(q.id)}" aria-label="${esc(q.naam)} op de kaart">${ICO.pin}<span>Op de kaart</span></a>` : ''}</div>
      <small>${esc(D.context.get(q.context)?.naam || '')}${s.per.length ? ' · ' + esc(s.per.join(', ')) : ''}${s.n ? ` · ${s.n} vondst${s.n > 1 ? 'en' : ''}` : ''}</small>
      <p class="vp-ligging-tekst"><span class="badge nauwk">${q.gevoelig ? 'afgeschermd door de bron' : esc(l.nauwkeurigheid || '')}</span> ${esc(l.tekst || '')}${l.bronnen?.length ? ` <span class="refs">${bronLinks(l.bronnen)}</span>` : ''}</p></li>`;
  }

  zetInhoud(`
    ${paginakop(heeftLocatie(f) ? `<a class="knop opkaart" href="#kaart-${esc(p.id)}" id="opkaart">${ICO.pin}<span>Op de kaart</span></a>` : '')}
    ${(a => a ? `<figure class="foto-hoofd"><button type="button" class="foto-knop" data-foto="${esc(a.id)}" aria-label="Foto groot bekijken">${fotoImg(a, { sizes: '(max-width:800px) 100vw, 560px', laden: 'eager' })}</button><figcaption>${fotoVermelding(a)}</figcaption></figure>` : '')(D.foto.get(p.id))}
    <div class="rij" style="margin-top:6px"><span class="badge" style="background:${cat.kleur}22;color:inherit"><span class="sym" style="--c:${cat.kleur};width:10px;height:10px"></span>${esc(cat.naam)}</span>
      ${p.registratie === 'voorbeeld' ? '<span class="badge voorbeeld">Voorbeeldregistratie, nog te controleren</span>' : p.registratie === 'afgeleid' ? '<span class="badge">Afgeleid uit landelijke kaarten</span>' : '<span class="badge st-A">Gecontroleerd</span>'}
      ${p.locatie?.gevoelig ? '<span class="badge gev">Kwetsbare vindplaats</span>' : ''}</div>
    <h1>${esc(p.naam)}</h1>
    ${spring.length > 1 ? `<nav class="springrij" aria-label="Naar onderdeel">${spring.map(([k, n]) => `<button type="button" class="chip" data-naar="sec-${k}">${n}${k === 'vondsten' ? ` <span class="n">${vondsten.length}</span>` : ''}</button>`).join('')}</nav>` : ''}
    <p class="lead">${esc(p.samenvatting)}</p>
    <dl class="feiten">
      <dt>ID</dt><dd>${esc(p.id)}</dd>
      <dt>Provincie</dt><dd>${esc(p.provincie)}${p.gemeente ? ' · ' + esc(p.gemeente) : ''}</dd>
      <dt>Regio</dt><dd>${esc(p.regio || 'onbekend')}</dd>
      <dt>Bewijs</dt><dd>${statusBadge(st)}</dd>
      ${p.oppervlakte_ha ? `<dt>Oppervlakte</dt><dd>ca. ${Math.round(p.oppervlakte_ha).toLocaleString('nl-NL')} ha stuifzand</dd>` : ''}
      ${p.stuifzand1900_ha ? `<dt>Rond 1900</dt><dd>ca. ${Math.round(p.stuifzand1900_ha).toLocaleString('nl-NL')} ha kaal stuifzand</dd>` : ''}
      <dt>Ligging</dt><dd>${coord ? coord + '<br>' : ''}<small class="ligging">${esc(p.locatie?.nauwkeurigheid)}</small>${p.locatie?.bronnen?.length ? `<span class="refs">${kortRef(p.locatie.bronnen)}</span>` : ''}</dd>
      <dt>Toestand</dt><dd>${esc(p.toestand || 'onbekend')}</dd>
      <dt>Toegang</dt><dd>${esc(p.toegankelijkheid || 'onbekend')}</dd>
    </dl>
    ${p.onderzoek ? `<p class="onderzoek-regel">Onderzoek ${esc(p.onderzoek.periode.replace('-', '–'))}: ${p.onderzoek.veld} ${p.onderzoek.veld === 1 ? 'veldonderzoek' : 'veldonderzoeken'}, waarvan ${p.onderzoek.steentijd} met steentijdmelding.<small>Veldonderzoeken uit ARCHIS 2 (boring, proefsleuf, opgraving, kartering) die dit gebied raken. Niet gemeld is niet hetzelfde als niet aanwezig.</small></p>` : ''}
    ${p.locatie?.gevoelig ? '<div class="kader" style="font-size:14px">De bron noemt de exacte ligging bewust niet. De atlas toont daarom alleen een gegeneraliseerd gebied (cirkel van ca. 4 km).</div>' : ''}

    <h2>Perioden</h2>
    ${(p.perioden || []).length ? `<div class="rij">${p.perioden.map(x => `<span class="chip" style="cursor:default">${esc(D.periode.get(x.periode)?.naam)}${x.cultuur ? ' · ' + esc(D.cultuur.get(x.cultuur)?.naam) : ''} <span class="badge st-${x.status}">${x.status}</span></span>`).join('')}</div>
      ${p.perioden.filter(x => x.opmerking).map(x => `<p class="onzeker">${esc(x.opmerking)}</p>`).join('')}` : '<p class="ontbreekt">Nog geen archeologische perioden vastgesteld.</p>'}

    <h2 id="sec-tijdlijn">Tijdlijn van landschap en mens</h2>
    ${tlHtml}

    ${SECTIES.filter(([k]) => per[k].length && k !== 'toestand').map(([k, n]) => `<h2>${n}</h2>${per[k].map(bewering).join('')}`).join('')}
    ${per.toestand.length ? `<h2>Huidige toestand</h2>${per.toestand.map(bewering).join('')}` : ''}

    <h2 id="sec-vondsten">Vondsten</h2>
    ${vps.length ? `<h3>Vindplaatsen</h3><ul class="vp-lijst">${vps.map(vpItem).join('')}</ul>` : ''}
    <h3>Archeologisch</h3>${vtab(arch, true)}
    <h3>Paleontologisch</h3>${vtab(pal, false)}

    <div id="museumblok" data-gebied="${esc(id)}"></div>
    ${(p.open_vragen || []).length ? `<h2>Open onderzoeksvragen</h2><ul>${p.open_vragen.map(q => `<li>${esc(q)}</li>`).join('')}</ul>` : ''}
    ${ontbreekt.length ? `<p class="ontbreekt"><b>Nog niet beschreven:</b> ${ontbreekt.map(esc).join(', ')}.</p>` : ''}

    <h2 id="sec-bronnen">Bronnen bij dit gebied</h2>
    ${[...bronnen].sort().map(bid => bronHtml(D.bron.get(bid), false)).join('') || '<p class="ontbreekt">Geen bronnen.</p>'}
  `, 'gebied');
  inhoud.querySelectorAll('[data-naar]').forEach(b => b.onclick = () => document.getElementById(b.dataset.naar)?.scrollIntoView({ block: 'start' })); // direct: soepel scrollen over duizenden pixels duurt te lang
  if (focusVp) document.getElementById('vp-' + focusVp)?.scrollIntoView({ block: 'center' });
  museumBlok(id);
}
// 1.33.0: museumvondsten uit de omgeving: klein bestand (8 KB) pas als de gebiedspagina open is; niets bij een fout of zonder verbinding
let museaKlein = null;
async function museumBlok(id) {
  try {
    museaKlein ||= fetch('data/musea-gebieden.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
    const k = await museaKlein, lijst = k.gebieden[id];
    const el = document.querySelector('#museumblok');
    if (!lijst || !el || el.dataset.gebied !== id) return;
    const m = await (extraMod.musea ||= EXTRA.musea.mod());
    if (document.querySelector('#museumblok')?.dataset.gebied !== id) return;
    el.innerHTML = m.gebiedBlok(k, lijst);
    // 1.37.0: foto's pas laden als het blok in beeld komt (eerst het grote bestand, dan de miniaturen, die zelf lui laden)
    if (!el.querySelector('.mus-rijvak')) return;
    const vul = async () => {
      try {
        const d = extraData.musea ||= await fetch(EXTRA.musea.url, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
        if (document.querySelector('#museumblok')?.dataset.gebied === id) m.vulFotos(d, el);
      } catch { delete extraData.musea; }
    };
    if ('IntersectionObserver' in window) { const io = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) { io.disconnect(); vul(); } }, { rootMargin: '200px' }); io.observe(el); } else vul();
  } catch { museaKlein = null; }
}
// 1.33.0: lijst met voorwerpen van één plaats (#museum-<groep>)
async function toonMuseum(i, voorwerp = -1) {
  zetInhoud(`${paginakop()}<p class="leeg">Museumvondsten laden …</p>`, 'museum');
  try {
    const [m, d] = await Promise.all([extraMod.musea ||= EXTRA.musea.mod(), extraData.musea ||= fetch(EXTRA.musea.url, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })]);
    extraData.musea = d;
    if (!huidig().startsWith('museum-' + i)) return;
    if (!d.groepen[i]) return zetInhoud(`${paginakop()}<p class="leeg">Deze plaats staat niet bij de museumvondsten.</p>`, 'museum');
    let tot = Math.max(m.PER_PAGINA, voorwerp + 1);
    const teken = () => {
      zetInhoud(`${paginakop()}${m.paginaHtml(d, i, tot)}`, 'museum');
      const meer = $('#mus-meer'); if (meer) meer.onclick = () => { const y = inhoud.scrollTop; tot += 60; teken(); inhoud.scrollTop = y; };
    };
    teken();
    if (voorwerp >= 0) { const li = $('#mus-o' + voorwerp); if (li) { li.classList.add('mus-merk'); li.scrollIntoView({ block: 'center' }); } }
  } catch { delete extraData.musea; zetInhoud(`${paginakop()}<p class="leeg">De museumvondsten laden nu niet. Probeer het later opnieuw.</p>`, 'museum'); }
}
// ---------- bronnenregister ----------
function bronHtml(b, metGebruik = true) {
  if (!b) return '';
  const gebruik = [...(D.bronGebruik.get(b.id) || [])].sort();
  const gebieden = gebruik.filter(x => x.startsWith('GB-')).map(x => `<a href="#gebied-${x}">${esc(D.gebied.get(x)?.properties.naam || x)}</a>`);
  const vondsten = gebruik.filter(x => x.startsWith('V-'));
  return `<div class="bron" id="b-${esc(b.id)}"><div class="rij"><b>${esc(b.id)}</b><span class="badge">${esc(b.type.replace(/-/g, ' '))}</span><span class="badge">betrouwbaarheid: ${esc(b.betrouwbaarheid)}</span>${linkKapot(b) ? '<span class="badge link-kapot">link werkt niet</span>' : ''}</div>
    <div>${esc(b.auteurs)}${b.jaar ? ` (${esc(b.jaar)})` : ''}. <i>${esc(b.titel)}</i>. ${esc(b.uitgave || '')}${b.pagina ? ', p. ' + esc(b.pagina) : ''}.</div>
    ${b.url ? `<div class="cit"><a href="${esc(b.url)}" rel="noopener" target="_blank">${esc(b.doi ? 'doi:' + b.doi : b.url.replace(/^https:\/\//, '').slice(0, 70) + (b.url.length > 78 ? '…' : ''))}</a></div>` : ''}
    ${b.bronvermelding ? `<div class="cit">${esc(b.bronvermelding)}</div>` : ''}
    ${b.opmerking ? `<p class="onzeker">${esc(b.opmerking)}</p>` : ''}
    ${metGebruik ? `<div class="gebruik">Gebruikt bij: ${gebieden.join(', ') || '–'}${vondsten.length ? ` · ${vondsten.length} vondst${vondsten.length > 1 ? 'en' : ''}` : ''}</div>` : ''}</div>`;
}

function toonBronnen(focus) {
  if (metDetails(() => toonBronnen(focus), 'bronnen')) return;
  if (focus) return toonBron(focus);
  const typen = [...new Set(D.ruw.bronnen.map(b => b.type))].sort();
  zetInhoud(`
    <h1 class="paginatitel">Bronnen</h1>
    <div class="zoekrij bronzoek">
      <label class="sr" for="bzoek">Zoek in bronnen</label>
      <input type="search" id="bzoek" placeholder="Auteur, titel, jaar of ID" autocomplete="off" enterkeyhint="search">
      <label class="sr" for="btype">Type bron</label>
      <select id="btype"><option value="">Alle typen</option>${typen.map(t => `<option value="${esc(t)}">${esc(t.replace(/-/g, ' '))}</option>`).join('')}</select>
    </div>
    <p class="teller" id="bteller"></p>
    <ul class="lijst" id="blijst"></ul>
    <p class="ontbreekt">Wetenschappelijke publicaties en onderzoeksrapporten wegen zwaarder dan websites en nieuws.</p>`, 'bronnen');
  const teken = () => {
    const q = $('#bzoek').value.trim().toLowerCase(), t = $('#btype').value;
    const lijst = D.ruw.bronnen.filter(b => (!t || b.type === t) && (!q || JSON.stringify(b).toLowerCase().includes(q)));
    $('#bteller').innerHTML = `<b>${lijst.length}</b> van ${D.ruw.bronnen.length} bronnen`;
    $('#blijst').innerHTML = lijst.map(bronItem).join('') || '<li class="leeg">Geen bronnen gevonden.</li>';
  };
  let w; $('#bzoek').oninput = () => { clearTimeout(w); w = setTimeout(teken, 120); };
  $('#bzoek').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
  $('#btype').onchange = teken; teken();
}

// één regel per bron in de lijst; tik = de hele bron met de gebieden die hem gebruiken
// bron waarvan de bewaking vond dat de link niet meer werkt (data/bronnen.json: linkStatus.werkt === false)
const linkKapot = b => b.linkStatus?.werkt === false;

function bronItem(b) {
  const n = [...(D.bronGebruik.get(b.id) || [])].filter(x => x.startsWith('GB-')).length;
  return `<li><a class="item bron-item bron" href="#bron-${esc(b.id)}" data-bron="${esc(b.id)}">
    <span class="bron-titel">${esc(b.titel)}</span>
    <small><span class="bron-id">${esc(b.id)}</span>${linkKapot(b) ? ' <span class="badge link-kapot">link werkt niet</span>' : ''} · ${esc(bronKort(b))} · ${esc(b.type.replace(/-/g, ' '))}${n ? ` · ${n.toLocaleString('nl-NL')} gebied${n > 1 ? 'en' : ''}` : ''}</small></a></li>`;
}

function toonBron(id) {
  if (metDetails(() => toonBron(id), 'bron')) return;
  const b = D.bron.get(id);
  if (!b) return zetInhoud(`${paginakop()}<p class="leeg">Bron ${esc(id)} bestaat niet.</p>`, 'bron');
  const gebruik = [...(D.bronGebruik.get(b.id) || [])];
  const gb = gebruik.filter(x => x.startsWith('GB-')).map(x => D.gebied.get(x)).filter(Boolean).sort((x, y) => x.properties.naam.localeCompare(y.properties.naam, 'nl'));
  const uit = gb.filter(uitgewerkt), rest = gb.filter(f => !uitgewerkt(f));
  const nv = gebruik.filter(x => x.startsWith('V-')).length;
  zetInhoud(`${paginakop()}
    <div class="bronpagina" id="b-${esc(b.id)}">
      <div class="rij" style="margin-top:6px"><span class="badge">${esc(b.id)}</span><span class="badge">${esc(b.type.replace(/-/g, ' '))}</span><span class="badge">betrouwbaarheid: ${esc(b.betrouwbaarheid)}</span>${linkKapot(b) ? '<span class="badge link-kapot">link werkt niet</span>' : ''}</div>
      <h1>${esc(b.titel)}</h1>
      <p class="lead">${esc(b.auteurs)}${b.jaar ? ` (${esc(b.jaar)})` : ''}${b.uitgave ? '. ' + esc(b.uitgave) : ''}${b.pagina ? ', p. ' + esc(b.pagina) : ''}</p>
      ${b.url ? `<p><a class="knop breed-knop" href="${esc(b.url)}" rel="noopener" target="_blank">${b.doi ? 'doi:' + esc(b.doi) : 'Open de bron'}</a></p>` : ''}
      ${b.opmerking ? `<p class="onzeker">${esc(b.opmerking)}</p>` : ''}
      <h2>Gebruikt bij</h2>
      ${uit.length ? `<ul class="kaartjes">${uit.map(kaartje).join('')}</ul>` : ''}
      ${rest.length ? `<details class="groep" id="bron-rest"><summary>Stuifzanden uit landelijke kaarten<span class="n">${rest.length.toLocaleString('nl-NL')}</span></summary><ul class="lijst"></ul></details>` : ''}
      ${nv ? `<p class="teller">en bij ${nv} vondst${nv > 1 ? 'en' : ''}</p>` : ''}
      ${!gb.length && !nv ? '<p class="ontbreekt">Nog niet gebruikt bij een gebied of vondst.</p>' : ''}
    </div>`, 'bron');
  $('#bron-rest')?.addEventListener('toggle', e => { const ul = e.target.querySelector('ul'); if (e.target.open && !ul.childElementCount) ul.innerHTML = rest.map(itemHtml).join(''); });
}

// ---------- over ----------
function toonOver() {
  if (metDetails(() => toonOver(), 'over', true)) return;
  const c = D.ruw.classificatie;
  zetInhoud(`
    <h1 class="paginatitel">Over deze atlas</h1>
    <p class="voet"><span class="badge voorbeeld">In opbouw</span> <span class="voet-tekst">vondsten worden nog gecontroleerd</span>
      <button type="button" class="versie" data-versie>Versie ${esc(window.steentijdatlasVersie || '')} · wat is er nieuw?</button></p>
    <p class="lead">De Steentijdatlas verbindt het landschap met de archeologie: hoe Nederland eruitzag, waar mensen leefden en welke sporen we nu terugvinden.</p>
    <h2>Bewijsstatus</h2>
    <dl class="feiten">${c.statussen.map(s => `<dt><span class="badge st-${s.id}">${s.id}</span></dt><dd><b>${esc(s.naam)}</b>: ${esc(s.omschrijving)}</dd>`).join('')}</dl>
    <h2>Werkwijze</h2>
    <ul>
      <li>Er worden geen vindplaatsen, vondsten, dateringen of coördinaten verzonnen. Elke bewering verwijst naar een bron in het register.</li>
      <li>Een oppervlaktevondst is niet automatisch de oorspronkelijke vindplaats: ploegen, erosie, verstuiving, rivierwerking, baggeren en zandwinning kunnen materiaal verplaatsen. De context staat bij elke vindplaats.</li>
      <li>Staat de ligging van een vindplaats in een openbare bron, dan staat hij op de kaart, met bron en nauwkeurigheid. Alleen als de bron zelf de ligging afschermt, toont de atlas een gegeneraliseerd gebied.</li>
      <li>Archeologische en paleontologische vondsten worden apart geregistreerd.</li>
    </ul>
    <h2>Categorieën</h2>
    <ul class="lijst">${c.categorieen.map(k => `<li style="padding:10px 0"><span class="sym" style="--c:${k.kleur}"></span> <b>${esc(k.naam)}</b>${k.thema ? ' <small>(thematische laag)</small>' : ''}<br><small>${esc(k.omschrijving)}</small>${k.context ? `<br><small>${esc(k.context)} ${k.bronnen.map(r => `<a class="bref" href="#bron-${r.id}">[${r.id}]</a>`).join(' ')}</small>` : ''}</li>`).join('')}</ul>
    <h2>Gegevens</h2>
    <p>Alle gegevens zijn open en staan als JSON/GeoJSON in de map <code>data/</code>: <a href="data/gebieden.geojson">gebieden</a>, <a href="data/vindplaatsen.geojson">vindplaatsen</a>, <a href="data/vondsten.json">vondsten</a>, <a href="data/bronnen.json">bronnen</a>, <a href="data/classificatie.json">classificatie</a>.</p>
    <p><a class="knop" href="beheer.html">Naar de beheeromgeving</a></p>
    <h2>Wijzigingslogboek</h2>
    <table class="stack"><thead><tr><th>Datum</th><th>Door</th><th>Object</th><th>Toelichting</th></tr></thead><tbody>${D.ruw.wijzigingen.slice().reverse().map(w => `<tr><td>${esc(w.datum)}</td><td>${esc(w.door)}</td><td>${esc(w.object)}</td><td>${esc(w.toelichting)}</td></tr>`).join('')}</tbody></table>
    ${D.ruw.afbeeldingen.length ? `<h2>Foto's</h2>
    <p class="ontbreekt">Alle foto's komen van Wikimedia Commons en hebben een vrije licentie. Foto's van vondsten zijn voorbeelden van het vondsttype, niet de vondsten uit de gebieden zelf.</p>
    <ul class="lijst fotolijst">${D.ruw.afbeeldingen.map(a => `<li><button type="button" class="foto-type" data-foto="${esc(a.id)}" aria-label="Foto groot bekijken">${fotoImg(a, { sizes: '112px' })}</button><span>${esc(a.beschrijving)}<br><small>${fotoVermelding(a)}${a.licentieUrl ? ` · <a href="${esc(a.licentieUrl)}" rel="noopener" target="_blank">licentie</a>` : ''}</small></span></li>`).join('')}</ul>` : ''}
    <h2>Kaartgegevens</h2>
    <p class="ontbreekt">Achtergrond: Esri lichtgrijs (© Esri, HERE, Garmin, OpenStreetMap contributors en de GIS-community), BRT-Achtergrondkaart en luchtfoto via PDOK, of OpenStreetMap. Provinciegrenzen: CBS/PDOK 2025 (vereenvoudigd). Stuifzand rond 1900 en de verdwenen stuifzanden: HGN 1900, CC BY 4.0 Wageningen Environmental Research (bewerkt). Bronnen per kaartlaag staan in <code>data/lagen.json</code>.</p>
    <p class="ontbreekt">Gegevens uit ARCHIS versie 1 (Brandt &amp; Wiemer 2002, DANS, <a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="noopener" target="_blank">CC BY-SA 4.0</a>) vallen, zoals ze hier staan, ook onder CC BY-SA 4.0.</p>
    <p class="ontbreekt">Gegevens uit ARCHIS versie 2 (Rijksdienst voor het Cultureel Erfgoed, 2002–2015, DANS) vallen onder <a href="https://creativecommons.org/publicdomain/zero/1.0/" rel="noopener" target="_blank">CC0 1.0</a>.</p>`, 'over');
}
// ---------- legenda: compact vast blok, open en dicht met de knop op de kaart ----------
function zetLegenda(open) {
  legendaOpen = open;
  $('#legenda').hidden = !open;
  document.getElementById('legendaknop')?.setAttribute('aria-expanded', String(open));
  if (open && mobiel() && huidig().startsWith('kaart-')) vervang('kaart'); // niet tegelijk met het kaartje
}
function tekenLegenda() {
  const c = D.ruw.classificatie;
  $('#legenda-inhoud').innerHTML = `
    <h4>Op de kaart</h4><ul>
      <li><span class="sym speld-sym" style="--c:var(--accent)"></span>Uitgewerkt gebied</li>
      <li><span class="sym klein" style="--c:var(--ink)"></span>Stuifzand uit landelijke kaart</li></ul>
    <h4>Soort gebied</h4><ul>${c.categorieen.map(k => `<li><span class="sym" style="--c:${k.kleur}"></span>${esc(k.kort)}</li>`).join('')}${(c.subtypes || []).map(k => `<li><span class="sym" style="--c:${k.kleur}"></span>${esc(k.kort)}</li>`).join('')}</ul>
    <h4>Bewijs (vulling)</h4><ul>
      <li><span class="sym A" style="--c:var(--ink)"></span>A · bevestigde vondst</li>
      <li><span class="sym B" style="--c:var(--ink)"></span>B · verwachting</li>
      <li><span class="sym C" style="--c:var(--ink)"></span>C · landschapscontext</li>
      <li><span class="sym O"></span>O · onvoldoende onderbouwd</li>
      <li><span class="sym gev" style="--c:var(--ink)"></span>Kwetsbaar: gegeneraliseerd</li>
      </ul>
    ${themaLagen.has('stuifzand-1900') ? `<h4>Kaartlaag</h4><ul><li><span class="sym sz1900-sym"></span>Stuifzand rond 1900</li></ul>` : ''}
    ${archisLaag ? `<h4>ARCHIS steentijd</h4><ul>
      <li><span class="sym archis-groep-sym"></span>Groep meldingen (met aantal)</li>
      <li><span class="archis-punt-sym"></span>Melding (vanaf zoom 12)</li>
      <li><span class="archis-punt-sym archis-r-sym"></span>Rapportbijlage (ARCHIS-3-zaaknummer, na 2015)</li>
      <li class="legenda-bron">ARCHIS 2 (RCE, CC0) en ARCHIS 1 (CC BY-SA 4.0); DANS-rapportbijlagen; meldingen, geen gecontroleerde vondsten</li></ul>` : ''}
    ${kustLaag.suppleties ? `<h4>Suppleties</h4><ul>
      <li><span class="suppletie-sym"></span>Suppletie (kustvak, 1952–2025)</li>
      <li><span class="suppletie-gepland-sym"></span>Geplande suppletie (programma 2026)</li>
      <li class="legenda-bron">Rijkswaterstaat, suppletiedatabase; ligging naar de rijksstrandpalen</li></ul>` : ''}
    ${kustLaag.winvakken ? `<h4>Zandwinvakken Noordzee</h4><ul>
      <li><span class="winvak-sym"></span>Zandwinvak (gestippeld: niet vergund)</li>
      <li class="legenda-bron">Rijkswaterstaat, Wingebieden op de Noordzee, CC0</li></ul>` : ''}
    ${extraLaag.amkextra ? `<h4>AMK-extra's</h4><ul>${[['nieuw', 'Nieuw na 2014'], ['bescherming', 'Bescherming gewijzigd'], ['begrenzing', 'Begrenzing gewijzigd'], ['vervallen', 'Vervallen']].map(([k, t]) => `<li><span class="amkx-sym amkx-${k}"></span>${t}${extraData.amkextra?.aantallen?.[k] != null ? ` (${extraData.amkextra.aantallen[k]})` : ''}</li>`).join('')}
      <li class="legenda-bron">Archeologische rijksmonumenten (RCE, CC BY 4.0) vergeleken met de AMK 2014</li></ul>` : ''}
    ${extraLaag.musea ? `<h4>Museumvondsten</h4><ul>
      <li><span class="mus-sym"></span>Voorwerpen per woonplaats (± woonplaats)</li>
      <li><span class="mus-sym open"></span>Voorwerpen per gemeente (± gemeente)</li>
      <li class="legenda-bron">Middelpunt van de plaats, niet de vindplek. Europeana / Collectie Nederland, metadata CC0</li></ul>` : ''}
    ${extraLaag.onderzocht ? `<h4>Onderzocht, niets gemeld</h4><ul>
      <li><span class="onz-sym"></span>Veldonderzoek 2002–2015 zonder steentijdmelding (vanaf zoom 11)</li>
      <li class="legenda-bron">Niet gemeld is niet hetzelfde als niet aanwezig. ARCHIS 2 (RCE, CC0); bureauonderzoek niet getoond</li></ul>` : ''}
    ${F.vindplaatsen ? `<h4>Vindplaatsen (vanaf zoom ${VP_ZOOM})</h4><ul>
      <li><span class="vp-sym st-A"></span>Vindplaats met bevestigde vondst (A)</li>
      <li><span class="vp-sym st-C"></span>Andere vindplaats</li>
      <li><span class="sym vp-cirkel-sym"></span>Nauwkeurigheid van het aangetikte punt</li></ul>` : ''}`;
  $('#legenda-sluit').onclick = () => zetLegenda(false);
}
}
