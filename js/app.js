// Nederlandse Steentijdatlas — publieksapplicatie
import { laadRuweData, indexeer, vondstenVanGebied, hoofdstatus, periodenVanGebied, esc, bronKort, labelTabellen } from './data.js?v=1.2.0';

{
const $ = s => document.querySelector(s);
const inhoud = $('#paneel-inhoud');
const paneel = $('#paneel');
const werk = document.querySelector('.werk');
const mobiel = () => matchMedia('(max-width:800px)').matches;
const OPSLAG = 'steentijdatlas.filters.v1';

let D;               // geïndexeerde data
let kaart, basislaag, provLaag, gebiedLaag, vpLaag, vlakLaag, ankerLaag, tekenaar;
const VLAK_ZOOM = 11; // vanaf dit zoomniveau de echte begrenzing, daaronder een stip
const themaLagen = new Map();
const markers = new Map(); // gebied-id -> leaflet-laag
let geselecteerd = null;
let selectieVlak = null; // geopend gebied: altijd met echte begrenzing, ook ver uitgezoomd

const standaardFilters = () => ({ cats: null, status: ['A', 'B', 'C', 'O'], perioden: [], provincie: '', vondsttype: '', zoek: '', vindplaatsen: false, basis: null, thema: [] });
let F = standaardFilters();
try { Object.assign(F, JSON.parse(localStorage.getItem(OPSLAG) || '{}')); } catch { /* geen opslag beschikbaar */ }
const bewaar = () => { try { localStorage.setItem(OPSLAG, JSON.stringify(F)); } catch { /* negeren */ } };

// ---------- start ----------
start();
async function start() {
  try {
    const ruw = await laadRuweData('', (n, t) => { $('#laden').textContent = `Atlas laden… ${n} van ${t} bestanden`; });
    D = indexeer(ruw);
    if (!F.cats) F.cats = D.ruw.classificatie.categorieen.map(c => c.id);
    werk.dataset.stand = paneel.dataset.stand;
    maakKaart();
    tekenLegenda();
    window.addEventListener('hashchange', route);
    route();
  } catch (e) {
    inhoud.innerHTML = `<div class="kader waarsch"><b>De atlas kon niet laden.</b><br>${esc(e.message)}<br><small>Open de site via een webserver (zie README), niet als los bestand.</small></div>`;
  }
}

// ---------- kaart ----------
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
  kaart.createPane('thema').style.zIndex = 250; // WMS-lagen apart, zodat het donkerfilter alleen de achtergrond raakt
  L.control.scale({ imperial: false, position: 'bottomright' }).addTo(kaart);
  kaart.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
  zoomNaarNederland(false);
  zetLabels();

  provLaag = L.geoJSON(D.ruw.provincies, { interactive: false, style: { color: '#8b928d', weight: .8, opacity: .45, fill: false } }).addTo(kaart);
  zetBasislaag(F.basis || D.ruw.lagen.achtergronden.find(l => l.standaard).id);
  F.thema.forEach(id => zetThema(id, true));

  tekenaar = L.canvas({ padding: 0.4, tolerance: 6 }); // canvas: vlot met >1000 gebieden; tolerance = ruimer tikdoel
  gebiedLaag = L.layerGroup().addTo(kaart);
  vlakLaag = L.layerGroup();
  ankerLaag = L.layerGroup();
  vpLaag = L.layerGroup();
  tekenGebieden();
  let vorigeZoom = kaart.getZoom();
  kaart.on('zoomend', () => {
    werk.classList.toggle('dichtbij', kaart.getZoom() >= 10); wisselVlakken(); zetLabels();
    const z = kaart.getZoom(), grens = x => (x < 8 ? 0 : x < 9.5 ? 1 : 2);
    if (grens(z) !== grens(vorigeZoom)) for (const [id, lagen] of markers) { const f = D.gebied.get(id); if (f.geometry.type !== 'Point' && !f.properties.locatie?.gevoelig) lagen.forEach(l => { if (!(l instanceof L.GeoJSON) && l.setStyle) l.setStyle(ankerStijl(f, id === geselecteerd)); }); }
    vorigeZoom = z;
  });
}

// namen van uitgewerkte gebieden pas vanaf zoom 9, anders vallen ze over elkaar
function zetLabels() { document.getElementById('kaartvlak').dataset.labels = kaart.getZoom() >= 9 ? 'aan' : 'uit'; }

function zoomNaarNederland(anim = true) {
  const pad = mobiel() ? [10, 10] : [20, 20];
  kaart.fitBounds([[50.75, 3.36], [53.55, 7.23]], { padding: pad, animate: anim });
}

function zetBasislaag(id) {
  const def = D.ruw.lagen.achtergronden.find(l => l.id === id) || D.ruw.lagen.achtergronden[0];
  if (basislaag) kaart.removeLayer(basislaag);
  let geladen = 0, fouten = 0;
  basislaag = L.tileLayer(def.url, { maxZoom: def.maxZoom || 19, attribution: def.attributie, crossOrigin: false, detectRetina: false });
  basislaag.on('tileload', () => { geladen++; provLaag?.setStyle({ fill: false }); verbergMelding('basis'); });
  basislaag.on('tileerror', () => {
    fouten++;
    if (!geladen && fouten >= 4) {
      provLaag?.setStyle({ fill: true, fillColor: getComputedStyle(document.documentElement).getPropertyValue('--landvlak').trim() || '#dfe3dc', fillOpacity: .9 });
      toonMelding('basis', `De achtergrondkaart (${def.naam}) is niet bereikbaar. Je ziet een vereenvoudigde kaart met provinciegrenzen.`);
    }
  });
  basislaag.addTo(kaart).bringToBack();
  document.getElementById('kaartvlak').dataset.basis = def.id === 'luchtfoto' ? 'foto' : 'kaart'; // donker: kaart dimmen, luchtfoto niet
  F.basis = def.id; bewaar();
}

function zetThema(id, aan) {
  const def = D.ruw.lagen.themalagen.find(l => l.id === id);
  if (!def) return;
  if (aan && !themaLagen.has(id)) {
    let geladen = 0, fouten = 0;
    const laag = L.tileLayer.wms(def.url, { pane: 'thema', layers: def.layers, format: 'image/png', transparent: true, opacity: def.opacity ?? .6, attribution: def.attributie, version: '1.3.0' });
    laag.on('tileload', () => geladen++);
    laag.on('tileerror', () => { if (!geladen && ++fouten === 3) toonMelding('thema-' + id, `De kaartlaag “${def.naam}” laadt niet. Deze laag is nog niet getest.`); });
    themaLagen.set(id, laag.addTo(kaart));
  } else if (!aan && themaLagen.has(id)) {
    kaart.removeLayer(themaLagen.get(id)); themaLagen.delete(id); verbergMelding('thema-' + id);
  }
  F.thema = [...themaLagen.keys()]; bewaar();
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

function kleur(f) { return D.categorie.get(f.properties.categorie)?.kleur || '#666'; }

function stijl(f, actief = false) {
  const st = hoofdstatus(f.properties), c = kleur(f);
  const basis = { color: st === 'O' ? '#8b8f8c' : c, weight: actief ? 4 : 2.5, opacity: 1, fillColor: c, radius: actief ? 11 : 8 };
  if (st === 'A') return { ...basis, fillOpacity: .85 };
  if (st === 'B') return { ...basis, fillOpacity: .12, dashArray: '4 3' };
  if (st === 'C') return { ...basis, fillOpacity: .12 };
  return { ...basis, fillOpacity: 0, dashArray: '1 4' };
}

function wisselVlakken() {
  const dichtbij = kaart.getZoom() >= VLAK_ZOOM;
  document.getElementById('kaartvlak').dataset.weergave = dichtbij ? 'vlakken' : 'stippen';
  if (dichtbij) { gebiedLaag.removeLayer(ankerLaag); gebiedLaag.addLayer(vlakLaag); }
  else { gebiedLaag.removeLayer(vlakLaag); gebiedLaag.addLayer(ankerLaag); }
}

const uitgewerkt = f => f.properties.registratie !== 'afgeleid';

function vlakStijl(f, actief = false) {
  const st = hoofdstatus(f.properties), c = kleur(f), u = uitgewerkt(f);
  return { renderer: tekenaar, color: c, weight: actief ? 3.5 : u ? 2.5 : 1, opacity: actief ? 1 : u ? .95 : .6, fillColor: c,
    fillOpacity: actief ? .4 : u ? (st === 'A' ? .38 : .25) : .14, dashArray: st === 'B' ? '4 3' : st === 'O' ? '1 4' : null };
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
  return L.marker(latlng, { icon, title: p.naam, alt: p.naam, riseOnHover: true, zIndexOffset: 400 });
}

function tekenGebieden() {
  gebiedLaag.clearLayers(); vlakLaag.clearLayers(); ankerLaag.clearLayers(); markers.clear(); vpLaag.clearLayers();
  for (const f of D.gebieden) {
    if (!f.geometry || !zichtbaar(f)) continue;
    const p = f.properties;
    const lagen = [];
    if (p.locatie?.gevoelig) {
      // kwetsbare vindplaats: alleen een gegeneraliseerde cirkel (de openbare coördinaat is al gegeneraliseerd)
      const [lon, lat] = f.geometry.coordinates;
      lagen.push([gebiedLaag, L.circle([lat, lon], { radius: 4000, color: kleur(f), weight: 1.5, dashArray: '5 4', fillColor: kleur(f), fillOpacity: .12 })]);
      lagen.push([gebiedLaag, speld(f, [lat, lon])]);
    } else if (f.geometry.type === 'Point') {
      const [lon, lat] = f.geometry.coordinates;
      lagen.push([gebiedLaag, uitgewerkt(f) ? speld(f, [lat, lon]) : L.circleMarker([lat, lon], stijl(f, geselecteerd === p.id))]);
    } else {
      lagen.push([vlakLaag, L.geoJSON(f, { style: () => vlakStijl(f, geselecteerd === p.id) })]);
      if (uitgewerkt(f)) { const c = p.punt || L.geoJSON(f).getBounds().getCenter(); lagen.push([gebiedLaag, speld(f, Array.isArray(c) ? [c[1], c[0]] : c)]); }
      else if (p.punt) lagen.push([ankerLaag, L.circleMarker([p.punt[1], p.punt[0]], ankerStijl(f, geselecteerd === p.id))]);
    }
    for (const [doel, laag] of lagen) {
      if (!(laag instanceof L.Marker)) laag.bindTooltip(esc(p.naam), { direction: 'top', offset: [0, -6], className: 'lbl' });
      laag.on('click', () => { location.hash = 'gebied-' + p.id; });
      laag.on('keypress', e => { if (e.originalEvent.key === 'Enter') location.hash = 'gebied-' + p.id; });
      laag.addTo(doel);
    }
    markers.set(p.id, lagen.map(x => x[1]));
  }
  document.getElementById('kaartvlak').dataset.getekend = markers.size; // voor de tests: aantal getekende gebieden
  wisselVlakken();
  if (F.vindplaatsen) {
    for (const vp of D.ruw.vindplaatsen.features) {
      const g = D.gebied.get(vp.properties.gebied_id);
      if (!vp.geometry || vp.properties.gevoelig || !g || !zichtbaar(g) || vp.geometry.type !== 'Point') continue;
      const [lon, lat] = vp.geometry.coordinates;
      L.marker([lat, lon], { icon: L.divIcon({ className: '', html: '<span class="sym vp"></span>', iconSize: [9, 9] }), keyboard: false, zIndexOffset: 500 })
        .bindTooltip(esc(vp.properties.naam), { direction: 'bottom', className: 'lbl' })
        .on('click', () => { location.hash = 'gebied-' + g.properties.id; })
        .addTo(vpLaag);
    }
    vpLaag.addTo(kaart);
  } else kaart.removeLayer(vpLaag);
}

// ---------- filters ----------
function zichtbaar(f, negeer = '') {
  const p = f.properties;
  if (negeer !== 'cat' && !F.cats.includes(p.categorie)) return false;
  if (negeer !== 'status' && !F.status.includes(hoofdstatus(p))) return false;
  if (F.provincie && !String(p.provincie).includes(F.provincie)) return false;
  if (negeer !== 'periode' && F.perioden.length) {
    const ps = periodenVanGebied(D, f);
    if (!F.perioden.some(x => ps.has(x))) return false;
  }
  if (F.vondsttype && !vondstenVanGebied(D, p.id).some(v => v.vondsttype === F.vondsttype)) return false;
  if (F.zoek) {
    const q = F.zoek.toLowerCase();
    const tekst = [p.naam, p.id, p.provincie, p.gemeente, p.regio, p.samenvatting].join(' ').toLowerCase();
    if (!tekst.includes(q)) return false;
  }
  return true;
}

function filtersGewijzigd() { bewaar(); tekenGebieden(); if (inhoud.querySelector('#flt')) toonFilters(true); else tekenResultaat(); }

// ---------- routes ----------
let vorigeHash = '', dezeHash = '';
function route() {
  const h = decodeURIComponent(location.hash.slice(1));
  vorigeHash = dezeHash; dezeHash = h;
  document.querySelectorAll('.tabs a').forEach(a => a.removeAttribute('aria-current'));
  const tab = h.startsWith('gebied-') ? 'gebieden' : h.startsWith('bron') ? 'bronnen' : h === 'filters' ? 'kaart' : (h || 'kaart');
  document.querySelector(`.tabs a[data-tab="${tab}"]`)?.setAttribute('aria-current', 'page');
  werk.classList.toggle('breed', h.startsWith('gebied-') || tab === 'bronnen' || tab === 'over');
  setTimeout(() => kaart.invalidateSize(), 260);
  if (h.startsWith('gebied-')) return toonGebied(h.slice(7));
  selecteer(null);
  if (tab === 'gebieden') return toonLijst();
  if (tab === 'bronnen') return toonBronnen(h.startsWith('bron-') ? h.slice(5) : null);
  if (tab === 'over') return toonOver();
  if (h === 'filters') return toonFilters();
  toonStart();
}

function zetInhoud(html, stand) {
  inhoud.innerHTML = html;
  labelTabellen(inhoud);
  inhoud.scrollTop = 0;
  if (mobiel() && stand) zetStand(stand);
}
function zetStand(stand) {
  paneel.dataset.stand = stand; werk.dataset.stand = stand;
  setTimeout(() => kaart?.invalidateSize({ pan: false }), 280);
}

// ---------- startscherm: zoeken + uitgewerkte gebieden ----------
// Hoeveel filtergroepen staan anders dan standaard? (voor de teller op de knop "Filters")
function aantalFilters() {
  const alle = D.ruw.classificatie.categorieen.length;
  return (F.cats.length !== alle) + (F.status.length !== 4) + (F.perioden.length > 0) + !!F.provincie + !!F.vondsttype;
}
function wisFilters() { const b = F.basis, th = F.thema, z = F.zoek, vp = F.vindplaatsen; F = { ...standaardFilters(), cats: D.ruw.classificatie.categorieen.map(c => c.id), basis: b, thema: th, zoek: z, vindplaatsen: vp }; bewaar(); tekenGebieden(); }

function toonStart() {
  zetInhoud(`
    <div id="start">
      <h1 class="start-kop">Steentijd in het Nederlandse landschap</h1>
      <div class="zoekrij">
        <label class="sr" for="zoek">Zoek gebied</label>
        <input type="search" id="zoek" placeholder="Gebied of plaats" value="${esc(F.zoek)}" autocomplete="off" enterkeyhint="search">
        <a class="knop filterknop" href="#filters" id="filterknop" aria-label="Filters">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5h18M6 12h12M10 19h4"/></svg>
          <span>Filters</span><b class="tel" id="filtertel"></b></a>
      </div>
      <div id="resultaat"></div>
      <p class="voet"><span class="badge voorbeeld">In opbouw</span> <span class="voet-tekst">vondsten worden nog gecontroleerd</span>
        <button type="button" class="versie" data-versie>Versie ${esc(window.steentijdatlasVersie || '')}</button></p>
    </div>`, 'half');
  const zoek = $('#zoek');
  let t; zoek.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { F.zoek = zoek.value.trim(); filtersGewijzigd(); }, 180); });
  zoek.addEventListener('focus', () => { if (mobiel() && paneel.dataset.stand === 'klein') zetStand('half'); });
  tekenResultaat();
}

function kaartje(f) {
  const p = f.properties, cat = D.categorie.get(p.categorie), st = hoofdstatus(p);
  const n = vondstenVanGebied(D, p.id).length;
  const volg = D.ruw.classificatie.perioden.map(x => x.id);
  const ps = [...periodenVanGebied(D, f)].filter(x => D.periode.has(x)).sort((a, b) => volg.indexOf(a) - volg.indexOf(b)).map(x => D.periode.get(x).naam);
  return `<li><a class="kaartje" href="#gebied-${p.id}" style="--c:${cat.kleur}">
    <span class="kaartje-kop"><b>${esc(p.naam)}</b><span class="badge st-${st}" title="${esc(D.status.get(st)?.naam)}">${st}</span></span>
    <small>${esc(cat.kort)} · ${esc(String(p.provincie || '').split(/[,;/]/)[0])}${n ? ` · <b>${n}</b> vondst${n > 1 ? 'en' : ''}` : ''}</small>
    ${ps.length ? `<span class="perioden">${ps.map(x => `<span>${esc(x)}</span>`).join('')}</span>` : ''}</a></li>`;
}

function tekenResultaat() {
  const vak = $('#resultaat'); if (!vak) return;
  const zicht = D.gebieden.filter(f => zichtbaar(f));
  const nf = aantalFilters();
  const tel = $('#filtertel'); if (tel) { tel.textContent = nf || ''; tel.hidden = !nf; }
  const filterRegel = nf ? `<p class="teller" id="teller"><b>${zicht.length.toLocaleString('nl-NL')}</b> van ${D.gebieden.length.toLocaleString('nl-NL')} zichtbaar · <button type="button" class="linkknop" id="wis">Filters wissen</button></p>` : '';
  if (F.zoek) {
    const lijst = zicht.slice().sort((a, b) => (uitgewerkt(b) - uitgewerkt(a)) || a.properties.naam.localeCompare(b.properties.naam, 'nl'));
    vak.innerHTML = `${filterRegel}<h2 class="sectie">${lijst.length ? `${lijst.length} gevonden` : 'Niets gevonden'}</h2>
      ${lijst.length ? `<ul class="lijst">${lijst.slice(0, 40).map(itemHtml).join('')}</ul>${lijst.length > 40 ? `<p><a class="knop klein" href="#gebieden">Alle ${lijst.length} als lijst</a></p>` : ''}` : `<p class="leeg">Probeer een andere naam of plaats${nf ? ', of wis de filters' : ''}.</p>`}`;
  } else {
    const uit = zicht.filter(uitgewerkt).sort((a, b) => vondstenVanGebied(D, b.properties.id).length - vondstenVanGebied(D, a.properties.id).length || a.properties.naam.localeCompare(b.properties.naam, 'nl'));
    const rest = zicht.length - uit.length;
    vak.innerHTML = `${filterRegel}
      <h2 class="sectie">Uitgewerkte gebieden <span class="n">${uit.length}</span></h2>
      ${uit.length ? `<ul class="kaartjes">${uit.map(kaartje).join('')}</ul>` : '<p class="leeg">Geen uitgewerkte gebieden met deze filters.</p>'}
      ${rest ? `<a class="knop breed-knop" href="#gebieden"><span class="sym" style="--c:${D.categorie.get('cat2')?.kleur || '#7f8a4a'};width:10px;height:10px"></span>Alle ${zicht.length.toLocaleString('nl-NL')} gebieden als lijst</a>` : ''}`;
  }
  $('#wis')?.addEventListener('click', () => { wisFilters(); tekenResultaat(); });
}

// ---------- filterscherm ----------
function toonFilters(alleenTellers = false) {
  const c = D.ruw.classificatie;
  const n = D.gebieden.filter(f => zichtbaar(f)).length;
  const zonderLocatie = D.gebieden.filter(f => !f.geometry && zichtbaar(f)).length;
  if (alleenTellers && inhoud.querySelector('#flt')) {
    inhoud.querySelectorAll('[data-cat]').forEach(b => { b.querySelector('.n').textContent = D.gebieden.filter(f => f.properties.categorie === b.dataset.cat && zichtbaar(f, 'cat')).length; b.setAttribute('aria-pressed', F.cats.includes(b.dataset.cat)); });
    inhoud.querySelectorAll('[data-status]').forEach(b => b.setAttribute('aria-pressed', F.status.includes(b.dataset.status)));
    inhoud.querySelectorAll('[data-per]').forEach(b => b.setAttribute('aria-pressed', F.perioden.includes(b.dataset.per)));
    $('#teller').innerHTML = tellerTekst(n, zonderLocatie);
    $('#klaar').textContent = `Toon ${n.toLocaleString('nl-NL')} gebieden`;
    return;
  }
  const provincies = [...new Set(D.ruw.provincies.features.map(f => f.properties.naam))].sort();
  const vt = c.vondsttypen;
  const gebruikteTypen = new Set(D.ruw.vondsten.map(v => v.vondsttype));
  const opt = (lijst) => lijst.map(t => `<option value="${esc(t.id)}" ${F.vondsttype === t.id ? 'selected' : ''}>${esc(t.naam)}${gebruikteTypen.has(t.id) ? '' : ' (nog geen vondsten)'}</option>`).join('');
  zetInhoud(`
    <div id="flt">
      <div class="filterkop"><a class="terug" href="#kaart">‹ Terug</a><button type="button" class="linkknop" id="reset">Wissen</button></div>
      <h1>Filters</h1>
      <p class="teller" id="teller">${tellerTekst(n, zonderLocatie)}</p>

      <label class="veld">Soort gebied</label>
      <div class="rij">${c.categorieen.map(k => `<button type="button" class="chip" data-cat="${k.id}" aria-pressed="${F.cats.includes(k.id)}"><span class="sym" style="--c:${k.kleur}"></span>${esc(k.kort)} <span class="n">${D.gebieden.filter(f => f.properties.categorie === k.id && zichtbaar(f, 'cat')).length}</span></button>`).join('')}</div>

      <label class="veld">Periode</label>
      <div class="rij">${c.perioden.map(p => `<button type="button" class="chip" data-per="${p.id}" aria-pressed="${F.perioden.includes(p.id)}">${esc(p.naam)}</button>`).join('')}</div>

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

      <details class="uitklap lagen"><summary>Kaartlagen</summary>
        <fieldset><legend>Achtergrond</legend>
        ${D.ruw.lagen.achtergronden.map(l => `<label><input type="radio" name="basis" value="${l.id}" ${F.basis === l.id ? 'checked' : ''}> ${esc(l.naam)}</label>`).join('')}</fieldset>
        <fieldset><legend>Landschapslagen</legend>
        ${D.ruw.lagen.themalagen.map(l => `<label><input type="checkbox" name="thema" value="${l.id}" ${themaLagen.has(l.id) ? 'checked' : ''}> ${esc(l.naam)} ${l.status !== 'getest' ? '<span class="st">(ongetest)</span>' : ''}</label>`).join('')}</fieldset>
        <fieldset><legend>Vindplaatsen</legend>
        <label><input type="checkbox" id="vp" ${F.vindplaatsen ? 'checked' : ''}> Vindplaatsen als aparte punten tonen</label></fieldset>
      </details>
      <div class="klaar-rij"><a class="knop primair" href="#kaart" id="klaar">Toon ${n.toLocaleString('nl-NL')} gebieden</a></div>
    </div>`, 'vol');

  inhoud.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { schakel(F.cats, b.dataset.cat); filtersGewijzigd(); });
  inhoud.querySelectorAll('[data-status]').forEach(b => b.onclick = () => { schakel(F.status, b.dataset.status); filtersGewijzigd(); });
  inhoud.querySelectorAll('[data-per]').forEach(b => b.onclick = () => { schakel(F.perioden, b.dataset.per); filtersGewijzigd(); });
  $('#prov').onchange = e => { F.provincie = e.target.value; filtersGewijzigd(); };
  $('#vtype').onchange = e => { F.vondsttype = e.target.value; filtersGewijzigd(); };
  $('#reset').onclick = () => { wisFilters(); toonFilters(); };
  inhoud.querySelectorAll('input[name=basis]').forEach(r => r.onchange = () => zetBasislaag(r.value));
  inhoud.querySelectorAll('input[name=thema]').forEach(r => r.onchange = () => zetThema(r.value, r.checked));
  $('#vp').onchange = e => { F.vindplaatsen = e.target.checked; bewaar(); tekenGebieden(); tekenLegenda(); };
}
function schakel(lijst, w) { const i = lijst.indexOf(w); i < 0 ? lijst.push(w) : lijst.splice(i, 1); }
function tellerTekst(n, z) {
  return `<b>${n.toLocaleString('nl-NL')}</b> van ${D.gebieden.length.toLocaleString('nl-NL')} gebieden zichtbaar${z ? ` · ${z} zonder kaartlocatie (zie <a href="#gebieden">lijst</a>)` : ''}`;
}

// ---------- lijst ----------
function toonLijst() {
  const zicht = D.gebieden.filter(f => zichtbaar(f));
  const perCat = D.ruw.classificatie.categorieen.map(c => [c, zicht.filter(f => f.properties.categorie === c.id).sort((a, b) => a.properties.naam.localeCompare(b.properties.naam, 'nl'))]);
  zetInhoud(`
    <h1>Gebieden</h1>
    <p class="lead">${zicht.length.toLocaleString('nl-NL')} van ${D.gebieden.length.toLocaleString('nl-NL')} gebieden${aantalFilters() ? ' (gefilterd)' : ''}. <a href="#filters">Filters</a></p>
    ${perCat.map(([c, lijst]) => `
      <h2><span class="sym" style="--c:${c.kleur}"></span> ${esc(c.naam)}</h2>
      ${lijst.length ? `<ul class="lijst">${lijst.map(f => itemHtml(f)).join('')}</ul>` : `<p class="leeg">Nog geen registraties in deze categorie${F.cats.includes(c.id) ? '' : ' (categorie staat uit)'}.</p>`}
    `).join('')}`, 'half');
}
function itemHtml(f) {
  const p = f.properties, st = hoofdstatus(p);
  const ps = [...periodenVanGebied(D, f)].map(x => D.periode.get(x)?.naam).filter(Boolean).join(', ');
  return `<li><a class="item" href="#gebied-${p.id}"><span class="sym ${st}" style="--c:${kleur(f)}"></span><b>${esc(p.naam)}</b><span class="badge st-${st}">${st}</span>
    <small>${esc(p.provincie)}${p.oppervlakte_ha ? ' · ' + Math.round(p.oppervlakte_ha).toLocaleString('nl-NL') + ' ha' : ''}${ps ? ' · ' + esc(ps) : ''}${f.geometry ? '' : ' · geen kaartlocatie'}${p.locatie?.gevoelig ? ' · locatie gegeneraliseerd' : ''}</small></a></li>`;
}

// ---------- gebiedspagina ----------
function terugDoel() { return vorigeHash && !vorigeHash.startsWith('gebied-') ? vorigeHash : 'kaart'; }
function selecteer(id) {
  const oud = geselecteerd; geselecteerd = id;
  if (selectieVlak) { kaart.removeLayer(selectieVlak); selectieVlak = null; }
  const sf = id && D.gebied.get(id);
  if (sf?.geometry && sf.geometry.type !== 'Point' && !sf.properties.locatie?.gevoelig) {
    selectieVlak = L.geoJSON(sf, { interactive: false, style: () => ({ ...vlakStijl(sf, true), renderer: undefined }) }).addTo(kaart);
  }
  document.getElementById('kaartvlak').dataset.selectie = selectieVlak ? 'vlak' : '';
  for (const k of [oud, id]) {
    const f = k && D.gebied.get(k);
    if (!f || f.properties.locatie?.gevoelig) continue;
    for (const m of markers.get(k) || []) {
      if (m instanceof L.GeoJSON) m.setStyle(vlakStijl(f, k === id));
      else if (m instanceof L.Marker) m.getElement()?.querySelector('.speld')?.classList.toggle('actief', k === id);
      else if (m.setStyle) m.setStyle(f.geometry.type === 'Point' ? stijl(f, k === id) : ankerStijl(f, k === id));
    }
  }
}

function toonGebied(id) {
  const f = D.gebied.get(id);
  if (!f) return zetInhoud(`<a class="terug" href="#gebieden">‹ Alle gebieden</a><p class="leeg">Gebied ${esc(id)} bestaat niet.</p>`);
  const p = f.properties, cat = D.categorie.get(p.categorie), st = hoofdstatus(p);
  selecteer(id);
  if (f.geometry) {
    const g = f.geometry;
    if (g.type === 'Point') {
      const ll = [g.coordinates[1], g.coordinates[0]];
      const z = p.locatie?.gevoelig ? 11 : 12;
      kaart.flyTo(ll, z, { duration: .6 });
    } else kaart.flyToBounds(L.geoJSON(g).getBounds(), { padding: [30, 30] });
  }
  const vondsten = vondstenVanGebied(D, id);
  const vps = D.vindplaatsenPerGebied.get(id) || [];
  const bronnen = new Set();
  const ref = lijst => (lijst || []).map(r => { bronnen.add(r.id); const b = D.bron.get(r.id); return `<a class="bref" href="#bron-${r.id}" title="${esc(b?.titel)}">${esc(bronKort(b))}${r.pagina ? ', p. ' + esc(r.pagina) : ''} [${r.id}]</a>`; }).join('; ');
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
    <tr><td><b>${esc(D.vondsttype.get(v.vondsttype)?.naam)}</b>${v.aantal ? ` (${v.aantal}×)` : ''}<br><small>${esc(v.omschrijving)}</small>${v.onzekerheid ? `<br><small class="onzeker">${esc(v.onzekerheid)}</small>` : ''}</td>
    ${isArch ? `<td>${esc(D.periode.get(v.periode)?.naam || '–')}${v.cultuur ? '<br><small>' + esc(D.cultuur.get(v.cultuur)?.naam) + '</small>' : ''}</td>` : ''}
    <td>${esc(D.determinatie.get(v.determinatie)?.naam)}</td><td><span class="badge st-${v.status}">${v.status}</span> <small>${esc(v.betrouwbaarheid)}</small></td><td>${ref(v.bronnen)}</td></tr>`).join('')}</tbody></table>` : '<p class="ontbreekt">Nog geen vondsten geregistreerd.</p>';

  const tl = [...(p.tijdlijn || [])].sort((a, b) => a.t - b.t);
  const tlHtml = tl.length ? `<ol class="tijdlijn">${tl.map((x, i) => {
    const breuk = i > 0 && tl[i - 1].t < 0 && x.t > 0 ? '<li class="breuk">… tienduizenden jaren later …</li>' : '';
    return `${breuk}<li class="${esc(x.soort)}"><span class="wanneer">${esc(x.label)}</span><span class="soort">${{ mens: 'mens', landschap: 'landschap', onderzoek: 'onderzoek' }[x.soort] || ''}${x.onzeker ? ' · onzeker' : ''}</span><br>${esc(x.tekst)} <small>${ref(x.bronnen)}</small></li>`;
  }).join('')}</ol>` : '<p class="ontbreekt">Nog geen tijdlijn: er zijn nog geen gedateerde landschaps- of bewoningsfasen met bron vastgelegd.</p>';

  zetInhoud(`
    <a class="terug" href="#${esc(terugDoel())}">‹ ${terugDoel() === 'gebieden' ? 'Alle gebieden' : terugDoel().startsWith('bron') ? 'Bronnen' : 'Terug'}</a>
    <div class="rij" style="margin-top:6px"><span class="badge" style="background:${cat.kleur}22;color:inherit"><span class="sym" style="--c:${cat.kleur};width:10px;height:10px"></span>${esc(cat.naam)}</span>
      ${p.registratie === 'voorbeeld' ? '<span class="badge voorbeeld">Voorbeeldregistratie, nog te controleren</span>' : p.registratie === 'afgeleid' ? '<span class="badge">Afgeleid uit landelijke kaarten</span>' : '<span class="badge st-A">Gecontroleerd</span>'}
      ${p.locatie?.gevoelig ? '<span class="badge gev">Kwetsbare vindplaats</span>' : ''}</div>
    <h1>${esc(p.naam)}</h1>
    <p class="lead">${esc(p.samenvatting)}</p>
    <dl class="feiten">
      <dt>ID</dt><dd>${esc(p.id)}</dd>
      <dt>Provincie</dt><dd>${esc(p.provincie)}${p.gemeente ? ' · ' + esc(p.gemeente) : ''}</dd>
      <dt>Regio</dt><dd>${esc(p.regio || 'onbekend')}</dd>
      <dt>Bewijs</dt><dd>${statusBadge(st)}</dd>
      ${p.oppervlakte_ha ? `<dt>Oppervlakte</dt><dd>ca. ${Math.round(p.oppervlakte_ha).toLocaleString('nl-NL')} ha stuifzand</dd>` : ''}
      <dt>Ligging</dt><dd>${coord ? coord + '<br>' : ''}<small>${esc(p.locatie?.nauwkeurigheid)}${p.locatie?.bronnen?.length ? ' · ' + ref(p.locatie.bronnen) : ''}</small></dd>
      <dt>Toestand</dt><dd>${esc(p.toestand || 'onbekend')}</dd>
      <dt>Toegang</dt><dd>${esc(p.toegankelijkheid || 'onbekend')}</dd>
    </dl>
    ${p.locatie?.gevoelig ? '<div class="kader" style="font-size:14px">Om de vindplaats te beschermen toont de atlas alleen een gegeneraliseerd gebied (cirkel van ca. 4 km). De exacte ligging staat niet in de openbare gegevens.</div>' : ''}

    <h2>Perioden</h2>
    ${(p.perioden || []).length ? `<div class="rij">${p.perioden.map(x => `<span class="chip" style="cursor:default">${esc(D.periode.get(x.periode)?.naam)}${x.cultuur ? ' · ' + esc(D.cultuur.get(x.cultuur)?.naam) : ''} <span class="badge st-${x.status}">${x.status}</span></span>`).join('')}</div>
      ${p.perioden.filter(x => x.opmerking).map(x => `<p class="onzeker">${esc(x.opmerking)}</p>`).join('')}` : '<p class="ontbreekt">Nog geen archeologische perioden vastgesteld.</p>'}

    <h2>Tijdlijn van landschap en mens</h2>
    ${tlHtml}

    ${SECTIES.filter(([k]) => per[k].length && k !== 'toestand').map(([k, n]) => `<h2>${n}</h2>${per[k].map(bewering).join('')}`).join('')}
    ${per.toestand.length ? `<h2>Huidige toestand</h2>${per.toestand.map(bewering).join('')}` : ''}

    <h2>Vondsten</h2>
    ${vps.length ? `<p class="ontbreekt">${vps.length} vindplaats${vps.length > 1 ? 'en' : ''}: ${vps.map(v => `${esc(v.properties.naam)} <small>(${esc(D.context.get(v.properties.context)?.naam)})</small>`).join('; ')}</p>` : ''}
    <h3>Archeologisch</h3>${vtab(arch, true)}
    <h3>Paleontologisch</h3>${vtab(pal, false)}

    <h2>Foto's en afbeeldingen</h2>
    ${(p.afbeeldingen || []).length ? p.afbeeldingen.map(a => `<figure><img src="${esc(a.url)}" alt="${esc(a.alt)}" loading="lazy" style="max-width:100%"><figcaption>${esc(a.bijschrift)} ${ref(a.bronnen)}</figcaption></figure>`).join('') : '<p class="leeg">Nog geen afbeeldingen met een vrije licentie of toestemming toegevoegd.</p>'}

    ${(p.open_vragen || []).length ? `<h2>Open onderzoeksvragen</h2><ul>${p.open_vragen.map(q => `<li>${esc(q)}</li>`).join('')}</ul>` : ''}
    ${ontbreekt.length ? `<p class="ontbreekt"><b>Nog niet beschreven:</b> ${ontbreekt.map(esc).join(', ')}.</p>` : ''}

    <h2>Bronnen bij dit gebied</h2>
    ${[...bronnen].sort().map(bid => bronHtml(D.bron.get(bid), false)).join('') || '<p class="ontbreekt">Geen bronnen.</p>'}
  `, 'half');
}

// ---------- bronnenregister ----------
function bronHtml(b, metGebruik = true) {
  if (!b) return '';
  const gebruik = [...(D.bronGebruik.get(b.id) || [])].sort();
  const gebieden = gebruik.filter(x => x.startsWith('GB-')).map(x => `<a href="#gebied-${x}">${esc(D.gebied.get(x)?.properties.naam || x)}</a>`);
  const vondsten = gebruik.filter(x => x.startsWith('V-'));
  return `<div class="bron" id="b-${esc(b.id)}"><div class="rij"><b>${esc(b.id)}</b><span class="badge">${esc(b.type.replace(/-/g, ' '))}</span><span class="badge">betrouwbaarheid: ${esc(b.betrouwbaarheid)}</span></div>
    <div>${esc(b.auteurs)}${b.jaar ? ` (${esc(b.jaar)})` : ''}. <i>${esc(b.titel)}</i>. ${esc(b.uitgave || '')}${b.pagina ? ', p. ' + esc(b.pagina) : ''}.</div>
    ${b.url ? `<div class="cit"><a href="${esc(b.url)}" rel="noopener" target="_blank">${esc(b.doi ? 'doi:' + b.doi : b.url.replace(/^https:\/\//, '').slice(0, 70) + (b.url.length > 78 ? '…' : ''))}</a></div>` : ''}
    ${b.opmerking ? `<p class="onzeker">${esc(b.opmerking)}</p>` : ''}
    ${metGebruik ? `<div class="gebruik">Gebruikt bij: ${gebieden.join(', ') || '–'}${vondsten.length ? ` · ${vondsten.length} vondst${vondsten.length > 1 ? 'en' : ''}` : ''}</div>` : ''}</div>`;
}

function toonBronnen(focus) {
  const typen = [...new Set(D.ruw.bronnen.map(b => b.type))].sort();
  zetInhoud(`
    <h1>Bronnenregister</h1>
    <p class="lead">${D.ruw.bronnen.length} bronnen. Eén bron kan bij meerdere gebieden en vondsten horen. Wetenschappelijke publicaties en onderzoeksrapporten wegen zwaarder dan websites en nieuws.</p>
    <div class="zoek"><label class="veld" for="bzoek">Zoek in bronnen</label><input type="search" id="bzoek" placeholder="Auteur, titel, jaar of ID"></div>
    <label class="veld" for="btype">Type bron</label>
    <select id="btype"><option value="">Alle typen</option>${typen.map(t => `<option value="${esc(t)}">${esc(t.replace(/-/g, ' '))}</option>`).join('')}</select>
    <div id="blijst"></div>`, 'vol');
  const teken = () => {
    const q = $('#bzoek').value.toLowerCase(), t = $('#btype').value;
    const lijst = D.ruw.bronnen.filter(b => (!t || b.type === t) && (!q || JSON.stringify(b).toLowerCase().includes(q)));
    $('#blijst').innerHTML = lijst.map(b => bronHtml(b)).join('') || '<p class="leeg">Geen bronnen gevonden.</p>';
  };
  $('#bzoek').oninput = teken; $('#btype').onchange = teken; teken();
  if (focus) { const el = document.getElementById('b-' + focus); if (el) { el.scrollIntoView({ block: 'start' }); el.style.background = 'var(--soft)'; } }
}

// ---------- over ----------
function toonOver() {
  const c = D.ruw.classificatie;
  zetInhoud(`
    <h1>Over deze atlas</h1>
    <p class="lead">De Steentijdatlas verbindt het landschap met de archeologie: hoe Nederland eruitzag, waar mensen leefden en welke sporen we nu terugvinden.</p>
    <h2>Bewijsstatus</h2>
    <dl class="feiten">${c.statussen.map(s => `<dt><span class="badge st-${s.id}">${s.id}</span></dt><dd><b>${esc(s.naam)}</b>: ${esc(s.omschrijving)}</dd>`).join('')}</dl>
    <h2>Werkwijze</h2>
    <ul>
      <li>Er worden geen vindplaatsen, vondsten, dateringen of coördinaten verzonnen. Elke bewering verwijst naar een bron in het register.</li>
      <li>Een oppervlaktevondst is niet automatisch de oorspronkelijke vindplaats: ploegen, erosie, verstuiving, rivierwerking, baggeren en zandwinning kunnen materiaal verplaatsen. De context staat bij elke vindplaats.</li>
      <li>Kwetsbare vindplaatsen worden alleen gegeneraliseerd getoond. Exacte coördinaten horen niet in de openbare data.</li>
      <li>Archeologische en paleontologische vondsten worden apart geregistreerd.</li>
    </ul>
    <h2>Categorieën</h2>
    <ul class="lijst">${c.categorieen.map(k => `<li style="padding:10px 0"><span class="sym" style="--c:${k.kleur}"></span> <b>${esc(k.naam)}</b>${k.thema ? ' <small>(thematische laag)</small>' : ''}<br><small>${esc(k.omschrijving)}</small>${k.context ? `<br><small>${esc(k.context)} ${k.bronnen.map(r => `<a class="bref" href="#bron-${r.id}">[${r.id}]</a>`).join(' ')}</small>` : ''}</li>`).join('')}</ul>
    <h2>Gegevens</h2>
    <p>Alle gegevens zijn open en staan als JSON/GeoJSON in de map <code>data/</code>: <a href="data/gebieden.geojson">gebieden</a>, <a href="data/vindplaatsen.geojson">vindplaatsen</a>, <a href="data/vondsten.json">vondsten</a>, <a href="data/bronnen.json">bronnen</a>, <a href="data/classificatie.json">classificatie</a>.</p>
    <p><a class="knop" href="beheer.html">Naar de beheeromgeving</a></p>
    <p><a href="#" data-versie>Versie ${esc(window.steentijdatlasVersie || '')} · wat is er nieuw?</a></p>
    <h2>Wijzigingslogboek</h2>
    <table class="stack"><thead><tr><th>Datum</th><th>Door</th><th>Object</th><th>Toelichting</th></tr></thead><tbody>${D.ruw.wijzigingen.slice().reverse().map(w => `<tr><td>${esc(w.datum)}</td><td>${esc(w.door)}</td><td>${esc(w.object)}</td><td>${esc(w.toelichting)}</td></tr>`).join('')}</tbody></table>
    <h2>Kaartgegevens</h2>
    <p class="ontbreekt">Achtergrond: BRT-Achtergrondkaart en luchtfoto via PDOK, of OpenStreetMap. Provinciegrenzen: CBS/PDOK 2025 (vereenvoudigd). Bronnen per kaartlaag staan in <code>data/lagen.json</code>.</p>`, 'vol');
}

// ---------- legenda ----------
function tekenLegenda() {
  const c = D.ruw.classificatie;
  $('#legenda-inhoud').innerHTML = `
    <h4>Op de kaart</h4><ul>
      <li><span class="sym speld-sym" style="--c:var(--accent)"></span>Uitgewerkt gebied</li>
      <li><span class="sym klein" style="--c:var(--ink)"></span>Stuifzand uit landelijke kaart</li></ul>
    <h4>Gebiedscategorie</h4><ul>${c.categorieen.map(k => `<li><span class="sym" style="--c:${k.kleur}"></span>${esc(k.kort)}</li>`).join('')}</ul>
    <h4>Bewijs (vulling van het symbool)</h4><ul>
      <li><span class="sym A" style="--c:var(--ink)"></span>A · bevestigde vondst</li>
      <li><span class="sym B" style="--c:var(--ink)"></span>B · verwachting</li>
      <li><span class="sym C" style="--c:var(--ink)"></span>C · landschapscontext</li>
      <li><span class="sym O"></span>O · onvoldoende onderbouwd</li>
      <li><span class="sym gev" style="--c:var(--ink)"></span>Kwetsbaar: gegeneraliseerd</li>
      ${F.vindplaatsen ? '<li><span class="sym vp"></span>Vindplaats</li>' : ''}</ul>`;
  const knop = $('#legenda-knop');
  if (!knop.dataset.klaar) {
    knop.dataset.klaar = 1;
    if (mobiel()) knop.setAttribute('aria-expanded', 'false');
    knop.onclick = () => knop.setAttribute('aria-expanded', knop.getAttribute('aria-expanded') === 'true' ? 'false' : 'true');
  }
}

// ---------- mobiel onderblad ----------
{
  const standen = ['klein', 'half', 'vol'];
  const greep = $('#greep');
  let startY = null, startH = 0, bewogen = false;
  greep.addEventListener('pointerdown', e => { startY = e.clientY; startH = paneel.getBoundingClientRect().height; bewogen = false; greep.setPointerCapture(e.pointerId); paneel.style.transition = 'none'; });
  greep.addEventListener('pointermove', e => {
    if (startY == null) return;
    const dy = e.clientY - startY; if (Math.abs(dy) > 6) bewogen = true;
    if (bewogen) paneel.style.height = Math.max(100, Math.min(werk.clientHeight - 8, startH - dy)) + 'px';
  });
  greep.addEventListener('pointerup', e => {
    paneel.style.transition = '';
    if (startY == null) return;
    const h = paneel.getBoundingClientRect().height, H = werk.clientHeight;
    paneel.style.height = '';
    if (!bewogen) zetStand(standen[(standen.indexOf(paneel.dataset.stand) + 1) % 3]);
    else zetStand(h < H * .3 ? 'klein' : h < H * .72 ? 'half' : 'vol');
    startY = null;
  });
}
}
