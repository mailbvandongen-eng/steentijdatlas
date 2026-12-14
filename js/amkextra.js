// Kaartlaag "AMK-extra's (nieuw of gewijzigd sinds 2014)" (1.31.0). Pas geladen als de laag aangaat (dynamic import vanuit app.js).
// Gegevens: data/amk-extra.json (scripts/fase3/rijksmonumenten.py): archeologische rijksmonumenten uit het register van de RCE (CC BY 4.0), vergeleken
// met de Archeologische Monumentenkaart van 2014. Vier groepen: nieuw na 2014, bescherming gewijzigd, begrenzing gewijzigd, vervallen.
// Vergelijkingsregels: docs/MELDINGEN.md. Niets is geraden: wat de bron niet zegt (bijvoorbeeld waarom een nummer verviel), staat er niet.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const KLEUR = { nieuw: '#7b3fa0', bescherming: '#b8407a', begrenzing: '#5d4fa8', vervallen: '#8b8394' };
const NAAM = { nieuw: 'Nieuw na 2014', bescherming: 'Bescherming gewijzigd', begrenzing: 'Begrenzing gewijzigd', vervallen: 'Vervallen' };
const dat = s => String(s).split('-').reverse().join('-');

export async function laad(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`Kon ${url} niet laden (${r.status})`);
  return r.json();
}

function stijl(c) {
  const k = KLEUR[c];
  if (c === 'vervallen') return { color: k, weight: 2, opacity: .95, dashArray: '2 5', fillColor: k, fillOpacity: .06, lineCap: 'round' };
  if (c === 'begrenzing') return { color: k, weight: 2, opacity: .95, dashArray: '7 4', fillColor: k, fillOpacity: .1 };
  return { color: k, weight: 2, opacity: .95, fillColor: k, fillOpacity: c === 'nieuw' ? .26 : .2 };
}

function inkort(t, max = 240) {
  if (t.length <= max) return t;
  const stuk = t.slice(0, max), punt = stuk.lastIndexOf('. ');
  return (punt > 120 ? stuk.slice(0, punt + 1) : stuk.replace(/\s+\S*$/, '')) + ' …';
}

// Kaartje van één monument
export function kaartjeHtml(it, d) {
  const b = d.bron, c = it.c, k = KLEUR[c];
  const kop = it.c === 'vervallen' ? `Rijksmonument ${it.n} (vervallen)` : `Rijksmonument ${it.n}`;
  const om = it.o ? `<small class="amkx-om"><b>${c === 'vervallen' ? 'Omschrijving in de AMK 2014' : 'Omschrijving in het register'}:</b> „${esc(inkort(it.o))}”</small>` : '';
  const link = c === 'vervallen'
    ? `<a class="kaartje-meer" href="${esc(b.amk)}" target="_blank" rel="noopener">AMK 2014 (RCE) →</a><small class="vp-ligging">Het register kent dit nummer niet meer; er is geen registerpagina.</small>`
    : `<a class="kaartje-meer" href="${esc(b.register)}${it.n}" target="_blank" rel="noopener">Rijksmonumentenregister, monument ${it.n} →</a>`;
  return `<div class="kaartje-link vp-kaartje amkx-kaartje" style="--c:${k}">
    <span class="kaartje-kop"><b>${esc(kop)}${it.t ? ' · ' + esc(it.t) : ''}</b><span class="badge amkx-badge" style="--c:${k}">${esc(NAAM[c])}</span></span>
    <small class="amkx-wat">${esc(it.w)}</small>
    ${it.st === 'voorbeschermd' ? '<small>Status: voorbeschermd (de aanwijzing loopt).</small>' : ''}
    ${om}
    <small class="vp-ligging">${it.a.length ? 'AMK-terrein' + (it.a.length > 1 ? 'en' : '') + ' van 2014: ' + it.a.slice(0, 6).join(', ') + (it.a.length > 6 ? ', …' : '') + '. ' : ''}Bron: <a href="${esc(b.url)}" target="_blank" rel="noopener">Rijksmonumentenregister (RCE)</a>, ${esc(b.licentie)}, stand ${esc(dat(b.stand))}, vergeleken met de AMK 2014.</small>
    ${link}</div>`;
}

// Vlakken per groep. Een breed onzichtbaar randje maakt kleine vlakken tikbaar. Onder zoom 14 zijn veel monumenten (grafheuvels, hunebedden) kleiner dan
// een pixel: daar staat een klein ringetje in dezelfde kleur op het middelpunt (zelfde tik), dat vanaf zoom 14 weer wegvalt.
const PUNT_ZOOM = 14;
export function maakLaag(L, d, { bij, pane }) {
  const groep = L.featureGroup([], { attribution: 'AMK-extra\'s: <a href="' + d.bron.url + '" target="_blank" rel="noopener">RCE, Rijksmonumentenregister (CC BY 4.0)</a>' });
  const ringen = L.featureGroup([]);
  d.items.forEach((it, i) => {
    const geo = { type: 'Feature', geometry: it.g };
    const vorm = L.geoJSON(geo, { pane, interactive: false, style: { className: 'amkx amkx-' + it.c, ...stijl(it.c) } });
    const tik = L.geoJSON(geo, { pane, style: { className: 'amkx-t', color: '#000', weight: 22, opacity: 0, fill: true, fillOpacity: 0 } });
    tik.on('click', e => { L.DomEvent.stopPropagation(e); bij(i, e.latlng); });
    groep.addLayer(vorm); groep.addLayer(tik);
    const k = KLEUR[it.c];
    const ring = L.circleMarker(vorm.getBounds().getCenter(), { pane, radius: 6, color: k, weight: 2.5, opacity: 1, fillColor: '#fff', fillOpacity: .55, className: 'amkx-ring', dashArray: it.c === 'vervallen' ? '2 3' : null });
    ring.on('click', e => { L.DomEvent.stopPropagation(e); bij(i, e.latlng); });
    ringen.addLayer(ring);
  });
  const zet = () => { const kaart = groep._map; if (!kaart) return; const wil = kaart.getZoom() < PUNT_ZOOM; if (wil && !kaart.hasLayer(ringen)) ringen.addTo(kaart); else if (!wil && kaart.hasLayer(ringen)) kaart.removeLayer(ringen); };
  groep.on('add', () => { groep._map.on('zoomend', zet); zet(); });
  groep.on('remove', () => { const kaart = groep._map || ringen._map; if (kaart) { kaart.off('zoomend', zet); kaart.removeLayer(ringen); } });
  return groep;
}
