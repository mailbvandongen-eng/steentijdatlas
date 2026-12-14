// Kaartlagen "Suppleties" en "Zandwinvakken Noordzee" (1.28.0, fase 4 stap 3). Pas geladen als een laag aangaat (dynamic import vanuit app.js).
// Gegevens: data/suppleties.json en data/zandwinvakken.json (gemaakt door scripts/fase4/kust.py).
//  - Suppleties: Rijkswaterstaat-suppletiedatabase (537 suppleties 1952-2025; ligging = rijksstrandpalen van het raaibereik) en 22 geprogrammeerde
//    suppleties uit het suppletieprogramma 2026, die als enige in een open bron een zandwinvak noemen.
//  - Zandwinvakken: Rijkswaterstaat, Wingebieden op de Noordzee (CC0 1.0).
// Een winvak bij een suppletie staat er alleen als de bron het zegt. Niets is geraden.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TYPEN = { 1: 'Strandsuppletie', 2: 'Vooroeversuppletie (onder water)', 3: 'Duinsuppletie', 4: 'Geulwandsuppletie', 5: 'Andere suppletie' };
const nl = n => Math.round(n).toLocaleString('nl-NL');
const MND = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
const datum = s => { const [j, m] = String(s).split('-'); return `${MND[+m - 1]} ${j}`; };

export async function laad(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`Kon ${url} niet laden (${r.status})`);
  return r.json();
}

function periodeTekst(it) {
  if (it.gepland) return `Geprogrammeerd voor ${it.gepland} (nog niet gemeten)`;
  const [a, b] = it.d;
  if (!a) return 'Periode niet bekend';
  const ja = a.slice(0, 4), jb = (b || a).slice(0, 4);
  return ja === jb ? `${a.slice(5, 7) === b?.slice(5, 7) ? datum(a) : datum(a) + ' tot ' + datum(b)}` : `${datum(a)} tot ${datum(b)}`;
}
const jaarTekst = it => it.gepland ? it.gepland : (it.d[0] ? (it.d[0].slice(0, 4) === (it.d[1] || it.d[0]).slice(0, 4) ? it.d[0].slice(0, 4) : `${it.d[0].slice(0, 4)}-${it.d[1].slice(0, 4)}`) : '');

// Kaartje van een suppletie. wv = de winvakken (voor de naam van het vlak), gebied = functie id -> gebiedsnaam
export function suppletieHtml(it, d, wv, gebied) {
  const bron = d.bron;
  const winvak = it.w?.length
    ? `<small class="kust-winvak">Zand uit zandwinvak <b>${it.w.map(w => esc(w.n)).join(', ')}</b> <span class="bronkort">(volgens het suppletieprogramma 2026${it.w.some(w => w.i != null && wv[w.i]?.dp) ? '; winningsdiepte tot ' + it.w.filter(w => w.i != null && wv[w.i]?.dp).map(w => wv[w.i].dp + ' m').join(', ') + ' volgens de bron' : ''})</span></small>`
    : `<small class="kust-winvak">Zandwinvak: niet genoemd in de open bron.</small>`;
  const steen = [];
  if (it.m.length) steen.push(`${it.m.length} ARCHIS-${it.m.length > 1 ? 'meldingen' : 'melding'} met steentijdvondsten binnen ${d.afstand_m} m (${it.m.slice(0, 4).join(', ')}${it.m.length > 4 ? ', …' : ''})`);
  if (it.a.length) steen.push(`AMK-steentijdterrein ${it.a.slice(0, 4).join(', ')}${it.a.length > 4 ? ', …' : ''} binnen ${d.afstand_m} m`);
  const dg = (it.dg || []).map(id => { const n = gebied(id); return n ? `<a class="kaartje-meer" href="#gebied-${esc(id)}">${esc(n)} (Doggerland) →</a>` : ''; }).join('');
  return `<div class="kaartje-link vp-kaartje kust-kaartje" style="--c:var(--suppletie)">
    <span class="kaartje-kop"><b>${esc(it.l.replace(/_S?\d{4}$/, '').replace(/([a-z])([A-Z])/g, '$1 $2'))}</b><span class="badge st-O">${it.gepland ? 'Gepland' : 'Suppletie'}</span></span>
    <small>${esc(TYPEN[it.t] || TYPEN[5])} · ${esc(it.k)} · ${esc(periodeTekst(it))}</small>
    <small><b>${nl(it.v)} m³ zand</b>${it.vm ? ` (${nl(it.vm)} m³ per meter kust)` : ''}</small>
    ${winvak}
    <small class="kust-steen">${steen.length ? steen.map(esc).join('<br>') : 'Geen ARCHIS-melding of AMK-terrein met steentijd binnen ' + d.afstand_m + ' m van dit stuk kust.'}</small>
    <small class="vp-ligging">Ligging naar de rijksstrandpalen van het raaibereik (ca. 100 m). Bron: <a href="${esc(bron.url)}" target="_blank" rel="noopener">Rijkswaterstaat, suppletiedatabase</a>${it.gepland ? `, <a href="${esc(bron.programma.url)}" target="_blank" rel="noopener">suppletieprogramma 2026</a>` : ''}. Vrij te gebruiken met bronvermelding.</small>
    ${dg}</div>`;
}

export function winvakHtml(w, d, sup) {
  const genoemd = w.s.map(j => sup[j]).filter(Boolean);
  return `<div class="kaartje-link vp-kaartje kust-kaartje" style="--c:var(--winvak)">
    <span class="kaartje-kop"><b>Zandwinvak ${esc(w.n)}</b><span class="badge st-O">${esc(w.st)}</span></span>
    <small>Blok ${esc(w.blok)}${w.b ? ' · bestemming: ' + esc(w.b) : ''}${w.ha ? ' · ' + nl(w.ha) + ' ha' : ''}</small>
    <small>${w.u && w.u !== 'nvt' ? (w.u === 'Nee' ? 'Nog niet uitgeput' : 'Uitgeput: ' + esc(w.u)) : ''}${w.dp ? (w.u && w.u !== 'nvt' ? ' · ' : '') + 'Winningsdiepte tot ' + w.dp + ' m (volgens de bron)' : ''}</small>
    ${w.o ? `<small>${esc(w.o)}</small>` : ''}
    <small class="kust-winvak">${genoemd.length ? 'Genoemd in het suppletieprogramma 2026 bij: ' + genoemd.map(s => `${esc(s.l.replace(/_S?\d{4}$/, '').replace(/([a-z])([A-Z])/g, '$1 $2'))} (${esc((TYPEN[s.t] || '').toLowerCase())}, ${nl(s.v)} m³, ${esc(s.gepland)})`).join('; ') : 'Geen suppletie noemt dit vak in de open bronnen die de atlas gebruikt.'}</small>
    <small class="vp-ligging">Bron: <a href="${esc(d.bron.url)}" target="_blank" rel="noopener">Rijkswaterstaat, Wingebieden op de Noordzee</a>, ${esc(d.bron.licentie)}. Randen vereenvoudigd tot ca. 20 m.</small></div>`;
}

// Suppleties: dikke lijn per vak (breed onzichtbaar vlak eromheen voor de tik), gepland gestippeld.
export function maakSuppletieLaag(L, d, { bij }) {
  const groep = L.featureGroup([], { attribution: 'Suppleties: <a href="' + d.bron.url + '" target="_blank" rel="noopener">Rijkswaterstaat</a>' });
  d.items.forEach((it, i) => {
    const ll = it.g.map(([x, y]) => [y, x]);
    const stijl = it.gepland ? { color: '#c2772b', weight: 4, opacity: .95, dashArray: '2 7', lineCap: 'round' } : { color: '#c2772b', weight: 5, opacity: .9, lineCap: 'round' };
    const toon = ll.length > 1 ? L.polyline(ll, { ...stijl, interactive: false }) : L.circleMarker(ll[0], { ...stijl, radius: 5, fillOpacity: .8, interactive: false });
    const tik = ll.length > 1 ? L.polyline(ll, { color: '#000', weight: 34, opacity: 0, interactive: true, className: 'kust-s' }) : L.circleMarker(ll[0], { radius: 20, opacity: 0, fillOpacity: 0, interactive: true, className: 'kust-s' });
    tik.on('click', e => { L.DomEvent.stopPropagation(e); bij(i, e.latlng); });
    groep.addLayer(toon); groep.addLayer(tik);
  });
  return groep;
}

export function maakWinvakLaag(L, d, { bij }) {
  const groep = L.featureGroup([], { attribution: 'Zandwinvakken: <a href="' + d.bron.url + '" target="_blank" rel="noopener">Rijkswaterstaat (CC0)</a>' });
  d.items.forEach((w, i) => {
    const g = L.geoJSON({ type: 'Feature', geometry: w.geo }, { style: { className: 'kust-w', color: '#2f8f8a', weight: 1.5, opacity: .9, fillColor: '#2f8f8a', fillOpacity: w.st === 'Vergund' ? .16 : .06, dashArray: w.st === 'Vergund' ? null : '4 4' } });
    g.on('click', e => { L.DomEvent.stopPropagation(e); bij(i, e.latlng); });
    groep.addLayer(g);
  });
  return groep;
}
