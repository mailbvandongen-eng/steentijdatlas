// Beheeromgeving van de Steentijdatlas.
// Werkt op een lokale werkkopie in de browser. Publiceren = exporteren en de bestanden in data/ vervangen (zie docs/BEHEER.md).
import { laadRuweData, esc, labelTabellen } from './data.js?v=1.21.0';
import { valideer, maakProvincieZoeker } from './validatie.js?v=1.21.0';
import { leesCsv, schrijfCsv, GEBIED_KOLOMMEN, gebiedNaarRij, rijNaarGebied, VONDST_KOLOMMEN, vondstNaarRij, rijNaarVondst, BRON_KOLOMMEN, bronNaarRij, rijNaarBron } from './csv.js?v=1.21.0';

{
const $ = s => document.querySelector(s);
const inhoud = $('#beheer-inhoud');
new MutationObserver(() => labelTabellen(inhoud)).observe(inhoud, { childList: true, subtree: true });
const SLEUTEL = 'steentijdatlas.werkkopie.v1';
let R;            // werkkopie van de ruwe data
let gepubliceerd; // zoals geladen uit data/
let provincieVan;
let minikaart;

const kopie = o => JSON.parse(JSON.stringify(o));
const vandaag = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const toast = t => { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, 2600); };

start();
async function start() {
  try {
    gepubliceerd = await laadRuweData();
    provincieVan = maakProvincieZoeker(gepubliceerd.provincies);
    let lokaal = null;
    try { lokaal = JSON.parse(localStorage.getItem(SLEUTEL) || 'null'); } catch { /* geen opslag */ }
    R = lokaal?.data ? { ...kopie(gepubliceerd), ...lokaal.data } : kopie(gepubliceerd);
    if (lokaal?.data?.gebieden) R.gebieden = herstelVlakken(lokaal.data.gebieden);
    if (lokaal?.data) for (const k of ['vindplaatsen', 'vondsten']) R[k] = herstelVerschil(lokaal.data[k], gepubliceerd[k]);
    toonWerkkopieMelding(lokaal?.opgeslagen);
    addEventListener('hashchange', route);
    route();
  } catch (e) {
    inhoud.innerHTML = `<div class="kader waarsch">Laden mislukt: ${esc(e.message)}</div>`;
  }
}

// Werkkopie-opslag: de atlasdata is te groot voor localStorage. Gebieden die niet afwijken van data/ worden niet bewaard
// (alleen hun id, dus ook hun polygoon niet); gewijzigde en nieuwe gebieden gaan volledig mee, met hun eigen vlakken.
// Exports blijven volledig. Past het toch niet, dan meldt bewaar() dat duidelijk.
let gepubTekst; // id -> JSON-tekst van het gepubliceerde gebied
function zonderVlakken(gebieden) {
  gepubTekst ??= new Map(gepubliceerd.gebieden.features.map(f => [f.properties.id, JSON.stringify(f)]));
  return { ...gebieden, features: gebieden.features.map(f => gepubTekst.get(f.properties.id) === JSON.stringify(f) ? { gelijk: f.properties.id } : f) };
}
function herstelVlakken(opgeslagen) {
  const pub = new Map(gepubliceerd.gebieden.features.map(f => [f.properties.id, f]));
  return { ...opgeslagen, features: opgeslagen.features.map(f => f.gelijk ? (pub.has(f.gelijk) ? kopie(pub.get(f.gelijk)) : null) : f).filter(Boolean) };
}

// 1.19.3: ook vindplaatsen en vondsten bewaren we alleen als ze afwijken van data/ (anders past de werkkopie niet meer in localStorage).
// Opslagvorm: { verschil: true, gewijzigd: [...], verwijderd: [id, ...] }; een oudere, volledige opslag blijft leesbaar.
const idVan = x => x.id ?? x.properties?.id;
function maakVerschil(huidig, pub) {
  const lijst = Array.isArray(huidig) ? huidig : huidig.features, orig = Array.isArray(pub) ? pub : pub.features;
  const o = new Map(orig.map(x => [idVan(x), JSON.stringify(x)])), nu = new Set(lijst.map(idVan));
  return { verschil: true, gewijzigd: lijst.filter(x => o.get(idVan(x)) !== JSON.stringify(x)), verwijderd: [...o.keys()].filter(i => !nu.has(i)) };
}
function herstelVerschil(opgeslagen, pub) {
  if (!opgeslagen?.verschil) return opgeslagen;
  const orig = Array.isArray(pub) ? pub : pub.features, nieuw = new Map(opgeslagen.gewijzigd.map(x => [idVan(x), x])), weg = new Set(opgeslagen.verwijderd);
  const uit = orig.filter(x => !weg.has(idVan(x))).map(x => nieuw.has(idVan(x)) ? nieuw.get(idVan(x)) : kopie(x));
  const ids = new Set(orig.map(idVan));
  for (const x of opgeslagen.gewijzigd) if (!ids.has(idVan(x))) uit.push(x);
  return Array.isArray(pub) ? uit : { ...pub, features: uit };
}

function bewaar(object, actie, toelichting) {
  R.wijzigingen.push({ datum: vandaag(), door: 'beheer (lokaal)', object, actie, toelichting });
  const data = { gebieden: zonderVlakken(R.gebieden), vindplaatsen: maakVerschil(R.vindplaatsen, gepubliceerd.vindplaatsen), vondsten: maakVerschil(R.vondsten, gepubliceerd.vondsten), bronnen: R.bronnen, wijzigingen: R.wijzigingen };
  try { localStorage.setItem(SLEUTEL, JSON.stringify({ opgeslagen: new Date().toISOString(), data })); toonWerkkopieMelding(new Date().toISOString()); }
  catch { toast('Let op: dit past niet in de lokale opslag van deze browser. Exporteer je wijzigingen direct.'); }
}

function toonWerkkopieMelding(tijd) {
  const el = $('#werkkopie');
  if (!tijd) { el.hidden = true; return; }
  el.hidden = false;
  el.innerHTML = `Je werkt in een <b>lokale werkkopie</b> (laatst bewaard ${esc(new Date(tijd).toLocaleString('nl-NL'))}). Wijzigingen staan alleen in deze browser tot je ze exporteert en publiceert.
    <div class="rij" style="margin-top:8px"><a class="knop klein" href="#uitwisselen">Exporteren</a><button class="knop klein" id="verwerp" type="button">Werkkopie verwerpen</button></div>`;
  $('#verwerp').onclick = () => {
    if (!$('#verwerp').dataset.zeker) { $('#verwerp').dataset.zeker = 1; $('#verwerp').textContent = 'Zeker? Klik nogmaals'; return; }
    try { localStorage.removeItem(SLEUTEL); } catch { /* */ }
    R = kopie(gepubliceerd); toonWerkkopieMelding(null); route(); toast('Werkkopie verworpen');
  };
}

function route() {
  const h = decodeURIComponent(location.hash.slice(1)) || 'gebieden';
  const [tab, id] = h.split(':');
  document.querySelectorAll('.tabs a').forEach(a => a.toggleAttribute('aria-current', a.dataset.tab === tab));
  document.querySelectorAll('.tabs a[aria-current]').forEach(a => a.setAttribute('aria-current', 'page'));
  scrollTo(0, 0);
  ({ gebieden: () => id ? formGebied(id) : lijstGebieden(), vondsten: () => id ? formVondst(id) : lijstVondsten(), bronnen: () => id ? formBron(id) : lijstBronnen(),
     uitwisselen: uitwisselen, controle: controle, logboek: logboek }[tab] || lijstGebieden)();
}

const C = () => R.classificatie;
const opties = (lijst, waarde, leeg) => (leeg != null ? `<option value="">${esc(leeg)}</option>` : '') + lijst.map(o => `<option value="${esc(o.id)}" ${o.id === waarde ? 'selected' : ''}>${esc(o.naam || o.id)}</option>`).join('');
const volgendId = (prefix, lijst, n) => prefix + String(Math.max(0, ...lijst.map(x => parseInt(x.split('-')[1], 10) || 0)) + 1).padStart(n, '0');
const bronRefs = lijst => (lijst || []).map(b => b.id + (b.pagina ? '@' + b.pagina : '')).join(' ');
const leesRefs = s => s.split(/[\s,]+/).filter(Boolean).map(x => { const [id, pagina] = x.split('@'); return pagina ? { id: id.toUpperCase(), pagina } : { id: id.toUpperCase() }; });
const bronDatalist = () => `<datalist id="bronlijst">${R.bronnen.map(b => `<option value="${esc(b.id)}">${esc(b.titel.slice(0, 80))}</option>`).join('')}</datalist>`;

// ---------- gebieden ----------
function lijstGebieden() {
  const g = R.gebieden.features;
  inhoud.innerHTML = `
    <div class="kop"><h1>Gebieden</h1><a class="knop primair" href="#gebieden:nieuw">Nieuw gebied</a></div>
    <p class="lead">${g.length} gebieden. Kies een gebied om het te bewerken.</p>
    <input type="search" id="z" placeholder="Zoek op naam of ID" aria-label="Zoek gebied">
    <ul class="lijst" id="l"></ul>`;
  const teken = () => {
    const q = $('#z').value.toLowerCase();
    $('#l').innerHTML = g.filter(f => (f.properties.naam + f.properties.id).toLowerCase().includes(q)).map(f => {
      const p = f.properties, c = C().categorieen.find(x => x.id === p.categorie);
      return `<li><a class="item" href="#gebieden:${p.id}"><span class="sym" style="--c:${c?.kleur}"></span><b>${esc(p.naam)}</b><span class="id">${p.id}</span><small>${esc(c?.kort)} · ${esc(p.provincie)} · ${(p.beweringen || []).length} beweringen · ${esc(p.registratie)}</small></a></li>`;
    }).join('');
  };
  $('#z').oninput = teken; teken();
}

const ONDERWERPEN = ['geologie', 'ontstaan', 'landschap', 'relatie', 'archeologie', 'paleontologie', 'onderzoek', 'toestand'].map(id => ({ id }));
const SOORTEN = ['mens', 'landschap', 'onderzoek'].map(id => ({ id }));

function formGebied(id) {
  const nieuw = id === 'nieuw';
  const f = nieuw ? { type: 'Feature', geometry: null, properties: { id: volgendId('GB-', R.gebieden.features.map(x => x.properties.id), 4), naam: '', categorie: 'cat1', provincie: '', registratie: 'voorbeeld', locatie: { nauwkeurigheid: '', gevoelig: false, bronnen: [] }, beweringen: [], perioden: [], tijdlijn: [], open_vragen: [], afbeeldingen: [] } }
    : R.gebieden.features.find(x => x.properties.id === id);
  if (!f) { inhoud.innerHTML = `<p class="leeg">Gebied ${esc(id)} niet gevonden.</p>`; return; }
  const p = f.properties, g = f.geometry;
  const provs = gepubliceerd.provincies.features.map(x => ({ id: x.properties.naam })).concat([{ id: 'Noordzee (voor de kust van Zeeland)' }]);
  inhoud.innerHTML = `${bronDatalist()}
    <a class="terug" href="#gebieden">‹ Gebieden</a>
    <h1>${nieuw ? 'Nieuw gebied' : esc(p.naam)}</h1>
    <form id="fg" novalidate>
      <div class="form">
        <div><label class="veld">ID</label><input type="text" value="${esc(p.id)}" disabled></div>
        <div><label class="veld" for="naam">Naam *</label><input type="text" id="naam" value="${esc(p.naam)}" required></div>
        <div><label class="veld" for="categorie">Categorie *</label><select id="categorie">${opties(C().categorieen, p.categorie)}</select></div>
        <div><label class="veld" for="registratie">Registratie</label><select id="registratie">${opties([{ id: 'voorbeeld', naam: 'Voorbeeld (nog te controleren)' }, { id: 'gecontroleerd', naam: 'Gecontroleerd door deskundige' }], p.registratie)}</select></div>
        <div><label class="veld" for="provincie">Provincie *</label><select id="provincie">${opties(provs, p.provincie, '— kies —')}</select></div>
        <div><label class="veld" for="gemeente">Gemeente</label><input type="text" id="gemeente" value="${esc(p.gemeente || '')}"></div>
        <div><label class="veld" for="regio">Regio</label><input type="text" id="regio" value="${esc(p.regio || '')}"></div>
        <div class="breed"><label class="veld" for="samenvatting">Samenvatting</label><textarea id="samenvatting">${esc(p.samenvatting || '')}</textarea></div>
        <div><label class="veld" for="toestand">Huidige toestand</label><textarea id="toestand">${esc(p.toestand || '')}</textarea></div>
        <div><label class="veld" for="toegang">Toegankelijkheid</label><textarea id="toegang">${esc(p.toegankelijkheid || '')}</textarea></div>
      </div>

      <h2>Locatie</h2>
      <div class="form">
        <div><label class="veld" for="lat">Breedtegraad (lat)</label><input type="text" inputmode="decimal" id="lat" value="${g?.type === 'Point' ? g.coordinates[1] : ''}"></div>
        <div><label class="veld" for="lon">Lengtegraad (lon)</label><input type="text" inputmode="decimal" id="lon" value="${g?.type === 'Point' ? g.coordinates[0] : ''}"></div>
        <div class="breed"><div id="mk" class="minikaart" aria-label="Klik op de kaart om de locatie te kiezen"></div><p class="hint">Klik op de kaart om de coördinaat over te nemen. Gebruik alleen een coördinaat die uit een bron komt en vul die bron hieronder in. ${g && g.type !== 'Point' ? 'Dit gebied heeft een vlakgeometrie; die wordt bewaard zolang je lat/lon leeg laat.' : ''}</p></div>
        <div class="breed"><label class="veld" for="nauwk">Nauwkeurigheid *</label><input type="text" id="nauwk" value="${esc(p.locatie?.nauwkeurigheid || '')}" placeholder="bijv. indicatief punt, gegeneraliseerd naar dorpskern"></div>
        <div><label class="veld" for="lbron">Bron(nen) voor de locatie</label><input type="text" id="lbron" list="bronlijst" value="${esc(bronRefs(p.locatie?.bronnen))}" placeholder="B-001 B-002@p.12"></div>
        <div><label class="vink"><input type="checkbox" id="gevoelig" ${p.locatie?.gevoelig ? 'checked' : ''}> Ligging afgeschermd door de bron (alleen gegeneraliseerd tonen)</label></div>
      </div>
      <p class="hint">Staat de ligging in een openbare bron, dan mag die op de kaart (met bron en nauwkeurigheid). Alleen als de bron zelf de ligging afschermt: vink dit aan en voer een gegeneraliseerde coördinaat in (bijv. dorpskern).</p>

      <h2>Beweringen</h2>
      <p class="hint">Eén bewering per feit. Status A = bevestigde vondst, B = verwachting, C = landschapscontext, O = onvoldoende onderbouwd. Bronnen als ID's, eventueel met pagina: <code>B-001@22081</code>.</p>
      <div class="rijen" id="bew"></div>
      <button type="button" class="knop klein" id="bew-plus">+ Bewering</button>

      <h2>Perioden</h2>
      <div class="rijen" id="per"></div>
      <button type="button" class="knop klein" id="per-plus">+ Periode</button>

      <h2>Tijdlijn</h2>
      <p class="hint">Sorteerwaarde t in kalenderjaren (negatief = v.Chr.). Het label is wat de lezer ziet.</p>
      <div class="rijen" id="tl"></div>
      <button type="button" class="knop klein" id="tl-plus">+ Tijdlijnmoment</button>

      <h2>Open onderzoeksvragen</h2>
      <textarea id="vragen" placeholder="Eén vraag per regel">${esc((p.open_vragen || []).join('\n'))}</textarea>

      <div id="meldingen"></div>
      <div class="acties"><button class="knop primair" type="submit">Opslaan in werkkopie</button><a class="knop" href="#gebieden">Annuleren</a>${nieuw ? '' : `<a class="knop" href="index.html#gebied-${esc(p.id)}" target="_blank">Bekijk in atlas</a>`}</div>
    </form>`;

  const bew = rijEditor('#bew', p.beweringen, b => `
    <div class="form">
      <div><label class="veld">Onderwerp</label><select data-k="onderwerp">${opties(ONDERWERPEN, b.onderwerp)}</select></div>
      <div><label class="veld">Status</label><select data-k="status">${opties(C().statussen.map(s => ({ id: s.id, naam: s.id + ' · ' + s.naam })), b.status)}</select></div>
      <div class="breed"><label class="veld">Bewering</label><textarea data-k="tekst">${esc(b.tekst || '')}</textarea></div>
      <div><label class="veld">Bronnen</label><input type="text" data-k="bronnen" list="bronlijst" value="${esc(bronRefs(b.bronnen))}"></div>
      <div><label class="veld">Betrouwbaarheid</label><select data-k="betrouwbaarheid">${opties(C().betrouwbaarheid, b.betrouwbaarheid)}</select></div>
      <div class="breed"><label class="veld">Onzekerheid / kanttekening</label><textarea data-k="onzekerheid" style="min-height:56px">${esc(b.onzekerheid || '')}</textarea></div>
    </div>`, { onderwerp: 'archeologie', status: 'A', betrouwbaarheid: 'hoog', bronnen: [] });
  const per = rijEditor('#per', p.perioden, x => `
    <div class="form">
      <div><label class="veld">Periode</label><select data-k="periode">${opties(C().perioden, x.periode)}</select></div>
      <div><label class="veld">Cultuur / traditie</label><select data-k="cultuur">${opties(C().culturen, x.cultuur, '— geen / onbekend —')}</select></div>
      <div><label class="veld">Status</label><select data-k="status">${opties(C().statussen, x.status)}</select></div>
      <div><label class="veld">Betrouwbaarheid</label><select data-k="betrouwbaarheid">${opties(C().betrouwbaarheid, x.betrouwbaarheid)}</select></div>
      <div><label class="veld">Bronnen</label><input type="text" data-k="bronnen" list="bronlijst" value="${esc(bronRefs(x.bronnen))}"></div>
      <div><label class="veld">Opmerking</label><input type="text" data-k="opmerking" value="${esc(x.opmerking || '')}"></div>
    </div>`, { periode: 'meso', status: 'A', betrouwbaarheid: 'hoog', bronnen: [] });
  const tl = rijEditor('#tl', p.tijdlijn, x => `
    <div class="form">
      <div><label class="veld">Label</label><input type="text" data-k="label" value="${esc(x.label || '')}" placeholder="bijv. ca. 50.000 jaar geleden"></div>
      <div><label class="veld">Sorteerwaarde t</label><input type="number" data-k="t" value="${esc(x.t ?? '')}"></div>
      <div><label class="veld">Soort</label><select data-k="soort">${opties(SOORTEN, x.soort)}</select></div>
      <div><label class="veld">Bronnen</label><input type="text" data-k="bronnen" list="bronlijst" value="${esc(bronRefs(x.bronnen))}"></div>
      <div class="breed"><label class="veld">Tekst</label><input type="text" data-k="tekst" value="${esc(x.tekst || '')}"></div>
      <div><label class="vink"><input type="checkbox" data-k="onzeker" ${x.onzeker ? 'checked' : ''}> Onzeker</label></div>
    </div>`, { soort: 'mens', bronnen: [] });
  $('#bew-plus').onclick = bew.plus; $('#per-plus').onclick = per.plus; $('#tl-plus').onclick = tl.plus;

  // minikaart
  if (minikaart) { minikaart.remove(); minikaart = null; }
  minikaart = L.map('mk', { zoomSnap: .5 }).fitBounds([[50.75, 3.36], [53.55, 7.23]]);
  L.geoJSON(gepubliceerd.provincies, { interactive: false, style: { color: '#8b928d', weight: 1, fillColor: '#dfe3dc', fillOpacity: .8 } }).addTo(minikaart);
  L.tileLayer(R.lagen.achtergronden[0].url, { attribution: R.lagen.achtergronden[0].attributie }).addTo(minikaart);
  let pin = null;
  const zetPin = (lat, lon) => { if (pin) pin.remove(); pin = L.circleMarker([lat, lon], { radius: 8, color: '#2f5d50', fillOpacity: .8 }).addTo(minikaart); };
  if (g?.type === 'Point') { zetPin(g.coordinates[1], g.coordinates[0]); minikaart.setView([g.coordinates[1], g.coordinates[0]], 11); }
  minikaart.on('click', e => { $('#lat').value = e.latlng.lat.toFixed(6); $('#lon').value = e.latlng.lng.toFixed(6); zetPin(e.latlng.lat, e.latlng.lng); const pv = provincieVan([e.latlng.lng, e.latlng.lat]); if (pv && !$('#provincie').value) $('#provincie').value = pv; });

  $('#fg').onsubmit = e => {
    e.preventDefault();
    const voor = JSON.stringify(f);
    const np = { ...p,
      naam: $('#naam').value.trim(), categorie: $('#categorie').value, registratie: $('#registratie').value, provincie: $('#provincie').value,
      gemeente: $('#gemeente').value.trim() || null, regio: $('#regio').value.trim() || null, samenvatting: $('#samenvatting').value.trim(),
      toestand: $('#toestand').value.trim() || null, toegankelijkheid: $('#toegang').value.trim() || null,
      locatie: { nauwkeurigheid: $('#nauwk').value.trim(), gevoelig: $('#gevoelig').checked, bronnen: leesRefs($('#lbron').value) },
      beweringen: bew.lees().map(b => ({ ...b, bronnen: leesRefs(b.bronnen), onzekerheid: b.onzekerheid || undefined })),
      perioden: per.lees().map(x => ({ ...x, cultuur: x.cultuur || null, bronnen: leesRefs(x.bronnen), opmerking: x.opmerking || undefined })),
      tijdlijn: tl.lees().map(x => ({ ...x, t: Number(x.t), bronnen: leesRefs(x.bronnen), onzeker: x.onzeker || undefined })),
      open_vragen: $('#vragen').value.split('\n').map(s => s.trim()).filter(Boolean) };
    const lat = parseFloat($('#lat').value.replace(',', '.')), lon = parseFloat($('#lon').value.replace(',', '.'));
    const geom = Number.isFinite(lat) && Number.isFinite(lon) ? { type: 'Point', coordinates: [lon, lat] } : (g && g.type !== 'Point' ? g : null);
    const nf = { type: 'Feature', geometry: geom, properties: JSON.parse(JSON.stringify(np)) };
    // controleer alleen dit gebied
    const proef = { ...R, gebieden: { ...R.gebieden, features: [...R.gebieden.features.filter(x => x.properties.id !== p.id), nf] } };
    const fouten = valideer(proef, { provincieVan }).filter(r => r.object === p.id);
    $('#meldingen').innerHTML = fouten.length ? `<div class="kader"><b>Controle</b><ul>${fouten.map(r => `<li class="${r.niveau === 'fout' ? 'fout' : ''}">${esc(r.niveau)}: ${esc(r.melding)}</li>`).join('')}</ul></div>` : '';
    if (fouten.some(r => r.niveau === 'fout')) { toast('Niet opgeslagen: los eerst de fouten op'); $('#meldingen').scrollIntoView({ block: 'center' }); return; }
    if (nieuw) R.gebieden.features.push(nf); else Object.assign(f, nf);
    if (voor === JSON.stringify(nf)) { toast('Geen wijzigingen'); return; }
    bewaar(p.id, nieuw ? 'aangemaakt' : 'gewijzigd', nieuw ? `Nieuw gebied ${np.naam}` : `Gebied ${np.naam} bijgewerkt`);
    toast('Opgeslagen in werkkopie');
    location.hash = 'gebieden:' + p.id;
  };
}

// Herhaalbare rijen in een formulier
function rijEditor(sel, lijst, sjabloon, leeg) {
  const el = $(sel);
  const voegToe = x => {
    const d = document.createElement('div'); d.className = 'rijblok';
    d.innerHTML = sjabloon(x) + '<button type="button" class="knop klein weg" aria-label="Verwijderen">✕</button>';
    d.querySelector('.weg').onclick = () => d.remove();
    el.append(d);
  };
  (lijst || []).forEach(voegToe);
  return {
    plus: () => voegToe({ ...leeg }),
    lees: () => [...el.children].map(d => Object.fromEntries([...d.querySelectorAll('[data-k]')].map(i => [i.dataset.k, i.type === 'checkbox' ? i.checked : i.value.trim()])))
  };
}

// ---------- vondsten ----------
function lijstVondsten() {
  const vp = new Map(R.vindplaatsen.features.map(f => [f.properties.id, f.properties]));
  inhoud.innerHTML = `
    <div class="kop"><h1>Vondsten</h1><a class="knop primair" href="#vondsten:nieuw">Nieuwe vondst</a></div>
    <p class="lead">${R.vondsten.length} vondsten bij ${R.vindplaatsen.features.length} vindplaatsen. Archeologie en paleontologie blijven gescheiden.</p>
    <div class="tabel-scroll"><table class="stack"><thead><tr><th>ID</th><th>Domein</th><th>Type</th><th>Vindplaats</th><th>Status</th></tr></thead><tbody>
    ${R.vondsten.map(v => `<tr><td><a href="#vondsten:${v.id}">${v.id}</a></td><td>${esc(v.domein)}</td><td>${esc(v.vondsttype)}</td><td>${esc(vp.get(v.vindplaats_id)?.naam || v.vindplaats_id)}</td><td><span class="badge st-${v.status}">${v.status}</span></td></tr>`).join('')}
    </tbody></table></div>
    <h2>Vindplaatsen</h2>
    <p class="hint">Een vindplaats hoort bij één gebied. Nieuwe vindplaatsen voeg je toe via import (GeoJSON) of hieronder.</p>
    <ul class="lijst">${R.vindplaatsen.features.map(f => `<li style="padding:10px 0"><b>${esc(f.properties.id)}</b> ${esc(f.properties.naam)} <small>· ${esc(f.properties.gebied_id)} · ${esc(f.properties.context)}${f.properties.gevoelig ? ' · gevoelig' : ''}</small></li>`).join('')}</ul>
    <details class="uitklap"><summary>Nieuwe vindplaats</summary>
      <form id="fvp" class="form">
        <div><label class="veld" for="vpg">Gebied</label><select id="vpg">${opties(R.gebieden.features.map(f => ({ id: f.properties.id, naam: f.properties.id + ' ' + f.properties.naam })))}</select></div>
        <div><label class="veld" for="vpn">Naam</label><input type="text" id="vpn"></div>
        <div><label class="veld" for="vpc">Context</label><select id="vpc">${opties(C().contexten)}</select></div>
        <div><label class="veld" for="vpk">Ligging volgens de bron</label><input type="text" id="vpk" placeholder="bijv. zuidrand van het stuifzand"></div>
        <div><label class="vink"><input type="checkbox" id="vps"> Gevoelig (alleen als de bron de ligging afschermt)</label></div>
        <div class="breed"><button class="knop" type="submit">Vindplaats toevoegen (zonder punt op de kaart)</button></div>
      </form></details>`;
  $('#fvp').onsubmit = e => {
    e.preventDefault();
    const g = R.gebieden.features.find(f => f.properties.id === $('#vpg').value);
    if (!$('#vpn').value.trim()) return toast('Geef de vindplaats een naam');
    const id = volgendId('VP-', R.vindplaatsen.features.map(f => f.properties.id), 4);
    // 1.7.0: een nieuwe vindplaats krijgt geen punt; een ligging uit een bron voeg je toe via GeoJSON-import (veld ligging)
    R.vindplaatsen.features.push({ type: 'Feature', geometry: null, properties: { id, gebied_id: g.properties.id, naam: $('#vpn').value.trim(), context: $('#vpc').value, locatie_nauwkeurigheid: 'alleen gebied (geen ligging in de bron)', gevoelig: $('#vps').checked || !!g.properties.locatie?.gevoelig, registratie: 'voorbeeld', opmerking: null,
      ligging: { tekst: $('#vpk').value.trim() || 'Binnen het gebied; geen precieze plek in de bron.', nauwkeurigheid: 'alleen gebied', bronnen: [] } } });
    bewaar(id, 'aangemaakt', `Vindplaats ${$('#vpn').value.trim()}`); toast('Vindplaats toegevoegd'); lijstVondsten();
  };
}

function formVondst(id) {
  const nieuw = id === 'nieuw';
  const v = nieuw ? { id: volgendId('V-', R.vondsten.map(x => x.id), 4), vindplaats_id: R.vindplaatsen.features[0]?.properties.id, domein: 'archeologie', vondsttype: 'afslag', aantal: null, determinatie: 'melding', periode: 'onb', cultuur: null, status: 'A', betrouwbaarheid: 'middel', bronnen: [], omschrijving: '', onzekerheid: null, registratie: 'voorbeeld' }
    : R.vondsten.find(x => x.id === id);
  if (!v) { inhoud.innerHTML = '<p class="leeg">Vondst niet gevonden.</p>'; return; }
  const typen = d => C().vondsttypen[d];
  inhoud.innerHTML = `${bronDatalist()}<a class="terug" href="#vondsten">‹ Vondsten</a><h1>${nieuw ? 'Nieuwe vondst' : esc(v.id)}</h1>
    <form id="fv" class="form">
      <div><label class="veld" for="vp">Vindplaats</label><select id="vp">${opties(R.vindplaatsen.features.map(f => ({ id: f.properties.id, naam: f.properties.id + ' ' + f.properties.naam })), v.vindplaats_id)}</select></div>
      <div><label class="veld" for="dom">Domein</label><select id="dom">${opties([{ id: 'archeologie', naam: 'Archeologie' }, { id: 'paleontologie', naam: 'Paleontologie' }], v.domein)}</select></div>
      <div><label class="veld" for="typ">Vondsttype</label><select id="typ">${opties(typen(v.domein), v.vondsttype)}</select></div>
      <div><label class="veld" for="aantal">Aantal</label><input type="number" id="aantal" min="1" value="${v.aantal ?? ''}"></div>
      <div><label class="veld" for="det">Determinatie</label><select id="det">${opties(C().determinatieniveaus, v.determinatie)}</select></div>
      <div><label class="veld" for="per">Periode</label><select id="per">${opties(C().perioden, v.periode, '— geen (paleontologie) —')}</select></div>
      <div><label class="veld" for="cul">Cultuur</label><select id="cul">${opties(C().culturen, v.cultuur, '— geen / onbekend —')}</select></div>
      <div><label class="veld" for="st">Status</label><select id="st">${opties(C().statussen, v.status)}</select></div>
      <div><label class="veld" for="bt">Betrouwbaarheid</label><select id="bt">${opties(C().betrouwbaarheid, v.betrouwbaarheid)}</select></div>
      <div><label class="veld" for="br">Bronnen</label><input type="text" id="br" list="bronlijst" value="${esc(bronRefs(v.bronnen))}"></div>
      <div class="breed"><label class="veld" for="oms">Omschrijving</label><textarea id="oms">${esc(v.omschrijving || '')}</textarea></div>
      <div class="breed"><label class="veld" for="onz">Onzekerheid</label><textarea id="onz">${esc(v.onzekerheid || '')}</textarea></div>
      <div class="breed" id="meldingen"></div>
      <div class="acties breed"><button class="knop primair" type="submit">Opslaan in werkkopie</button><a class="knop" href="#vondsten">Annuleren</a></div>
    </form>`;
  $('#dom').onchange = () => { $('#typ').innerHTML = opties(typen($('#dom').value)); };
  $('#fv').onsubmit = e => {
    e.preventDefault();
    const nv = { id: v.id, vindplaats_id: $('#vp').value, domein: $('#dom').value, vondsttype: $('#typ').value, aantal: $('#aantal').value ? Number($('#aantal').value) : null, determinatie: $('#det').value, periode: $('#per').value || null, cultuur: $('#cul').value || null, status: $('#st').value, betrouwbaarheid: $('#bt').value, bronnen: leesRefs($('#br').value), omschrijving: $('#oms').value.trim(), onzekerheid: $('#onz').value.trim() || null, registratie: v.registratie || 'voorbeeld' };
    const proef = { ...R, vondsten: [...R.vondsten.filter(x => x.id !== v.id), nv] };
    const fouten = valideer(proef, {}).filter(r => r.object === v.id);
    $('#meldingen').innerHTML = fouten.length ? `<div class="kader"><ul>${fouten.map(r => `<li class="${r.niveau === 'fout' ? 'fout' : ''}">${esc(r.niveau)}: ${esc(r.melding)}</li>`).join('')}</ul></div>` : '';
    if (fouten.some(r => r.niveau === 'fout')) return toast('Niet opgeslagen: los eerst de fouten op');
    if (nieuw) R.vondsten.push(nv); else Object.assign(v, nv);
    bewaar(v.id, nieuw ? 'aangemaakt' : 'gewijzigd', `Vondst ${v.id} (${nv.vondsttype})`); toast('Opgeslagen in werkkopie'); location.hash = 'vondsten';
  };
}

// ---------- bronnen ----------
function lijstBronnen() {
  inhoud.innerHTML = `<div class="kop"><h1>Bronnen</h1><a class="knop primair" href="#bronnen:nieuw">Nieuwe bron</a></div>
    <p class="lead">${R.bronnen.length} bronnen.</p><input type="search" id="z" placeholder="Zoek in bronnen" aria-label="Zoek bron"><ul class="lijst" id="l"></ul>`;
  const teken = () => {
    const q = $('#z').value.toLowerCase();
    $('#l').innerHTML = R.bronnen.filter(b => JSON.stringify(b).toLowerCase().includes(q)).map(b => `<li><a class="item" href="#bronnen:${b.id}"><span class="id">${b.id}</span><b>${esc(b.titel)}</b><span class="badge">${esc(b.betrouwbaarheid)}</span><small>${esc(b.auteurs)} ${b.jaar ? '(' + b.jaar + ')' : ''} · ${esc(b.type)}</small></a></li>`).join('');
  };
  $('#z').oninput = teken; teken();
}
const BRONTYPEN = ['wetenschappelijk-artikel', 'onderzoeksrapport', 'proefschrift', 'populairwetenschappelijk-artikel', 'historische-publicatie', 'beleidsrapport', 'overheid', 'archis-melding', 'pan-melding', 'collectie', 'nieuwsbericht-instelling', 'nieuwsbericht', 'website', 'mondeling'].map(id => ({ id, naam: id.replace(/-/g, ' ') }));
function formBron(id) {
  const nieuw = id === 'nieuw';
  const b = nieuw ? { id: volgendId('B-', R.bronnen.map(x => x.id), 3), type: 'wetenschappelijk-artikel', betrouwbaarheid: 'hoog' } : R.bronnen.find(x => x.id === id);
  if (!b) { inhoud.innerHTML = '<p class="leeg">Bron niet gevonden.</p>'; return; }
  const veld = (k, naam, breed = false, type = 'text') => `<div class="${breed ? 'breed' : ''}"><label class="veld" for="b-${k}">${naam}</label><input type="${type}" id="b-${k}" value="${esc(b[k] ?? '')}"></div>`;
  inhoud.innerHTML = `<a class="terug" href="#bronnen">‹ Bronnen</a><h1>${nieuw ? 'Nieuwe bron' : esc(b.id)}</h1>
    <form id="fb" class="form">
      <div><label class="veld">ID</label><input type="text" value="${esc(b.id)}" disabled></div>
      <div><label class="veld" for="b-type">Type</label><select id="b-type">${opties(BRONTYPEN, b.type)}</select></div>
      ${veld('auteurs', 'Auteur(s) of organisatie *', true)}${veld('titel', 'Titel *', true)}
      ${veld('jaar', 'Jaar', false, 'number')}${veld('uitgave', 'Tijdschrift / reeks / uitgever')}
      ${veld('pagina', 'Pagina of paragraaf')}${veld('doi', 'DOI')}
      ${veld('url', 'Directe URL (https://)', true, 'url')}
      <div><label class="veld" for="b-betr">Betrouwbaarheid</label><select id="b-betr">${opties(C().betrouwbaarheid, b.betrouwbaarheid)}</select></div>
      <div class="breed"><label class="veld" for="b-opmerking">Opmerking / onzekerheid</label><textarea id="b-opmerking">${esc(b.opmerking || '')}</textarea></div>
      <div class="breed" id="meldingen"></div>
      <div class="acties breed"><button class="knop primair" type="submit">Opslaan in werkkopie</button><a class="knop" href="#bronnen">Annuleren</a></div>
    </form>`;
  $('#fb').onsubmit = e => {
    e.preventDefault();
    const nb = Object.fromEntries(Object.entries({ id: b.id, type: $('#b-type').value, betrouwbaarheid: $('#b-betr').value, auteurs: $('#b-auteurs').value.trim(), titel: $('#b-titel').value.trim(), jaar: $('#b-jaar').value ? Number($('#b-jaar').value) : null, uitgave: $('#b-uitgave').value.trim(), pagina: $('#b-pagina').value.trim(), doi: $('#b-doi').value.trim(), url: $('#b-url').value.trim(), opmerking: $('#b-opmerking').value.trim() }).filter(([k, v]) => v !== '' || k === 'jaar'));
    const fouten = valideer({ ...R, bronnen: [...R.bronnen.filter(x => x.id !== b.id), nb] }, {}).filter(r => r.object === b.id && r.niveau === 'fout' && !r.melding.includes('nergens'));
    $('#meldingen').innerHTML = fouten.length ? `<div class="kader"><ul>${fouten.map(r => `<li class="fout">${esc(r.melding)}</li>`).join('')}</ul></div>` : '';
    if (fouten.length) return toast('Niet opgeslagen: los eerst de fouten op');
    if (nieuw) R.bronnen.push(nb); else { Object.keys(b).forEach(k => delete b[k]); Object.assign(b, nb); }
    bewaar(nb.id, nieuw ? 'aangemaakt' : 'gewijzigd', `Bron ${nb.id}: ${nb.titel.slice(0, 60)}`); toast('Opgeslagen in werkkopie'); location.hash = 'bronnen';
  };
}

// ---------- import / export ----------
const EXPORTS = {
  'gebieden.geojson': () => JSON.stringify(R.gebieden, null, 2),
  'vindplaatsen.geojson': () => JSON.stringify(R.vindplaatsen, null, 1),
  'vondsten.json': () => JSON.stringify(R.vondsten, null, 1),
  'bronnen.json': () => JSON.stringify(R.bronnen, null, 2),
  'wijzigingen.json': () => JSON.stringify(R.wijzigingen, null, 2),
  'gebieden.csv': () => schrijfCsv(R.gebieden.features.map(gebiedNaarRij), GEBIED_KOLOMMEN),
  'vondsten.csv': () => schrijfCsv(R.vondsten.map(vondstNaarRij), VONDST_KOLOMMEN),
  'bronnen.csv': () => schrijfCsv(R.bronnen.map(bronNaarRij), BRON_KOLOMMEN)
};
function uitwisselen() {
  inhoud.innerHTML = `<h1>Import en export</h1>
    <p class="lead">Exporteer de werkkopie en vervang daarmee de bestanden in <code>data/</code> om wijzigingen te publiceren. GeoJSON bevat alles; CSV bevat de basisvelden (handig voor spreadsheets).</p>
    <h2>Exporteren</h2>
    <div class="rij">${Object.keys(EXPORTS).map(n => `<button type="button" class="knop klein" data-exp="${n}">${n}</button>`).join('')}</div>
    <p class="hint">Werkt downloaden niet (bijvoorbeeld in een ingesloten voorbeeld), dan verschijnt de inhoud hieronder om te kopiëren.</p>
    <div id="expvak"></div>
    <h2>Importeren</h2>
    <p>Kies een bestand: <b>GeoJSON</b> met gebieden (ID's GB-…) of vindplaatsen (VP-…), <b>JSON</b> met bronnen of vondsten, of <b>CSV</b> met de kolommen uit de export. Bestaande ID's worden bijgewerkt, nieuwe toegevoegd. Je ziet eerst een controle.</p>
    <input type="file" id="imp" accept=".geojson,.json,.csv,text/csv,application/json">
    <div id="impvak"></div>`;
  inhoud.querySelectorAll('[data-exp]').forEach(k => k.onclick = async () => {
    const naam = k.dataset.exp, tekst = EXPORTS[naam]();
    try {
      const url = URL.createObjectURL(new Blob([tekst], { type: naam.endsWith('csv') ? 'text/csv' : 'application/json' }));
      const a = Object.assign(document.createElement('a'), { href: url, download: naam }); document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch { /* download geblokkeerd */ }
    $('#expvak').innerHTML = `<h3>${esc(naam)}</h3><button type="button" class="knop klein" id="kopieer">Kopieer naar klembord</button><pre class="export">${esc(tekst.slice(0, 20000))}${tekst.length > 20000 ? '\n…' : ''}</pre>`;
    $('#kopieer').onclick = async () => { try { await navigator.clipboard.writeText(tekst); toast('Gekopieerd'); } catch { toast('Kopiëren niet toegestaan; selecteer de tekst handmatig'); } };
  });
  $('#imp').onchange = async e => {
    const file = e.target.files[0]; if (!file) return;
    const tekst = await file.text();
    let soort, items;
    try {
      if (/\.csv$/i.test(file.name)) {
        const rijen = leesCsv(tekst), kol = Object.keys(rijen[0] || {});
        if (kol.includes('vindplaats_id')) { soort = 'vondsten'; items = rijen.map(rijNaarVondst); }
        else if (kol.includes('titel')) { soort = 'bronnen'; items = rijen.map(rijNaarBron); }
        else if (kol.includes('categorie')) { soort = 'gebieden'; items = rijen.map(r => rijNaarGebied(r, R.gebieden.features.find(f => f.properties.id === r.id))); }
        else throw new Error('Onbekende CSV-kolommen');
      } else {
        const j = JSON.parse(tekst);
        if (j.type === 'FeatureCollection') { soort = /^VP-/.test(j.features[0]?.properties?.id) ? 'vindplaatsen' : 'gebieden'; items = j.features; }
        else if (Array.isArray(j) && j[0]?.titel) { soort = 'bronnen'; items = j; }
        else if (Array.isArray(j) && j[0]?.vindplaats_id) { soort = 'vondsten'; items = j; }
        else throw new Error('Onbekend JSON-formaat');
      }
    } catch (err) { $('#impvak').innerHTML = `<div class="kader waarsch">Kan dit bestand niet lezen: ${esc(err.message)}</div>`; return; }
    const proef = kopie(R);
    const lijst = soort === 'gebieden' ? proef.gebieden.features : soort === 'vindplaatsen' ? proef.vindplaatsen.features : proef[soort];
    const idVan = x => x.properties?.id ?? x.id;
    let nieuw = 0, bij = 0;
    for (const it of items) { const i = lijst.findIndex(x => idVan(x) === idVan(it)); if (i >= 0) { lijst[i] = it; bij++; } else { lijst.push(it); nieuw++; } }
    const res = valideer(proef, { provincieVan }), fouten = res.filter(r => r.niveau === 'fout');
    $('#impvak').innerHTML = `<div class="kader"><b>${esc(file.name)}</b>: ${items.length} ${soort} · ${nieuw} nieuw · ${bij} bijgewerkt.<br>
      Controle na import: <b>${fouten.length} fouten</b>, ${res.length - fouten.length} waarschuwingen.
      ${fouten.length ? `<ul>${fouten.slice(0, 30).map(r => `<li class="fout">${esc(r.object)}: ${esc(r.melding)}</li>`).join('')}</ul>` : ''}
      <div class="rij" style="margin-top:8px"><button type="button" class="knop primair" id="toepassen" ${fouten.length ? 'disabled' : ''}>Import toepassen</button></div>
      ${fouten.length ? '<p class="hint">Importeren met fouten kan niet. Pas het bestand aan en probeer opnieuw.</p>' : ''}</div>`;
    const knop = $('#toepassen');
    if (knop) knop.onclick = () => { R = proef; bewaar(soort, 'import', `${file.name}: ${nieuw} nieuw, ${bij} bijgewerkt`); toast('Import toegepast'); uitwisselen(); };
  };
}

// ---------- controle en logboek ----------
function controle() {
  const res = valideer(R, { provincieVan }), f = res.filter(r => r.niveau === 'fout');
  inhoud.innerHTML = `<h1>Gegevenscontrole</h1><p class="lead">${f.length} fouten en ${res.length - f.length} waarschuwingen in de werkkopie. Dezelfde controle draait bij <code>npm test</code>.</p>
    ${res.length ? `<div class="tabel-scroll"><table class="stack"><thead><tr><th>Niveau</th><th>Object</th><th>Melding</th></tr></thead><tbody>${res.map(r => `<tr><td class="${r.niveau === 'fout' ? 'fout' : ''}">${esc(r.niveau)}</td><td>${esc(r.object)}</td><td>${esc(r.melding)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="leeg">Geen meldingen.</p>'}`;
}
function logboek() {
  inhoud.innerHTML = `<h1>Wijzigingslogboek</h1><p class="lead">Elke opslag in de beheeromgeving voegt een regel toe. Het logboek wordt mee geëxporteerd als <code>wijzigingen.json</code>.</p>
    <div class="tabel-scroll"><table class="stack"><thead><tr><th>Datum</th><th>Door</th><th>Object</th><th>Actie</th><th>Toelichting</th></tr></thead><tbody>
    ${R.wijzigingen.slice().reverse().map(w => `<tr><td>${esc(w.datum)}</td><td>${esc(w.door)}</td><td>${esc(w.object)}</td><td>${esc(w.actie)}</td><td>${esc(w.toelichting)}</td></tr>`).join('')}</tbody></table></div>`;
}
}
