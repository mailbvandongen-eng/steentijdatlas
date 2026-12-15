// Kaartlaag "Museumvondsten" (1.33.0). Pas geladen als de laag aangaat of een museumpagina opent (dynamic import vanuit app.js).
// Gegevens: data/musea.json (scripts/musea/bouw.py): steentijdvoorwerpen uit Nederlandse museumcollecties via Europeana / Collectie Nederland
// (metadata CC0 1.0). De ligging is alleen de plaats- of gemeentenaam uit het museumrecord (middelpunt van woonplaats of gemeente): nooit de vindplek.
// Foto's staan niet in de repo: de kaart toont de Europeana-miniatuur (alleen bij CC0, Public Domain Mark, CC BY of CC BY-SA); zonder foto of zonder
// verbinding blijft een nette lege plek staan.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const KLEUR = '#2c7d82';
export const PER_PAGINA = 40;
export const FOTO_BLOK = 8;
export async function laad(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`Kon ${url} niet laden (${r.status})`);
  return r.json();
}
const soortTekst = g => g.k === 'p' ? '± woonplaats' : '± gemeente';
const noem = (n, een, meer) => `${n.toLocaleString('nl-NL')} ${n === 1 ? een : meer}`;

export function maakLaag(L, d, { bij, pane }) {
  const groep = L.featureGroup([], { attribution: 'Museumvondsten: <a href="https://www.europeana.eu/" target="_blank" rel="noopener">Europeana / Collectie Nederland (CC0)</a>' });
  d.groepen.forEach((g, i) => {
    const straal = Math.min(13, 5.5 + 2.1 * Math.log10(g.o.length + 1));
    const stijl = g.k === 'p' ? { fillColor: KLEUR, fillOpacity: .78 } : { fillColor: '#fff', fillOpacity: .55, dashArray: '3 3' };
    const m = L.circleMarker([g.y, g.x], { pane, radius: straal, color: KLEUR, weight: 2, opacity: 1, className: 'mus-punt mus-' + g.k, ...stijl });
    const tik = L.circleMarker([g.y, g.x], { pane, radius: Math.max(22, straal + 8), stroke: false, fillOpacity: 0, className: 'mus-tik' });
    tik.on('click', e => { L.DomEvent.stopPropagation(e); bij(i, e.latlng); });
    m.on('click', e => { L.DomEvent.stopPropagation(e); bij(i, e.latlng); });
    groep.addLayer(m); groep.addLayer(tik);
  });
  return groep;
}

const thumb = (d, h) => d.bron.thumb + h;
function fotoHtml(d, o, groot = false) {
  if (!o[6] || o[7] < 0) return `<span class="mus-foto leeg" aria-hidden="true"></span>`;
  return `<span class="mus-foto"><img src="${esc(thumb(d, o[6]))}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add('leeg');this.remove()"></span>`;
}
function bronvermelding(d, o) {
  if (!o[6] || o[7] < 0) return o[3] != null && /Museon/.test(d.musea[o[3]]) ? 'Geen foto: het museum geeft de afbeelding niet vrij.' : 'Geen foto.';
  const l = d.licenties[o[7]];
  return `Foto: ${esc(d.musea[o[3]])}, <a href="${esc(l.u)}" target="_blank" rel="noopener">${esc(l.n)}</a>, via Europeana (maker niet vermeld in de bron).`;
}

// Een voorwerp in de lijst
export function voorwerpHtml(d, o, idx = -1) {
  const [titel, typ, per, mus, inv, url, , , lok, mat] = o;
  return `<li class="mus-item"${idx >= 0 ? ` id="mus-o${idx}"` : ''}>${fotoHtml(d, o)}<div class="mus-tekst"><b>${esc(titel)}</b>${typ ? ` <span class="mus-type">(${esc(typ)})</span>` : ''}
    ${per ? `<small>Periode volgens het museum: ${esc(per)}</small>` : ''}${mat ? `<small>Materiaal: ${esc(mat)}</small>` : ''}${lok ? `<small>Plaatsnaam in het record: ${esc(lok)}</small>` : ''}
    <small>${esc(d.musea[mus])}${inv ? ', inventarisnummer ' + esc(inv) : ''}</small>
    <small class="mus-bv">${bronvermelding(d, o)}</small>
    <a class="mus-link" href="${esc(url)}" target="_blank" rel="noopener">Bij het museum →</a></div></li>`;
}

// 1.37.0: rij kleine foto's (vaste maat, lui geladen, alleen voorwerpen met een vrije foto; een foto die niet laadt verdwijnt met zijn vak)
export function fotoRij(d, i, max = 6, klas = '') {
  const g = d.groepen[i], uit = [];
  for (let n = 0; n < g.o.length && uit.length < max; n++) { const o = g.o[n]; if (o[6] && o[7] >= 0) uit.push([n, o]); }
  if (!uit.length) return '';
  return `<span class="mus-rij ${klas}">${uit.map(([n, o]) => `<a class="mus-thumb" href="#museum-${i}-${n}" aria-label="${esc(o[0])}" title="${esc(o[0])}"><img src="${esc(thumb(d, o[6]))}" alt="" width="72" height="72" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode.remove()"></a>`).join('')}</span>`;
}

const museumTelling = (d, g) => {
  const t = new Map(); g.o.forEach(o => t.set(o[3], (t.get(o[3]) || 0) + 1));
  return [...t].sort((a, b) => b[1] - a[1]).map(([m, n]) => `${n.toLocaleString('nl-NL')} ${esc(d.musea[m].split(',')[0])}`).join(', ');
};

// Kleine kaart na een tik op een groep (telefoon: vast kaartje, desktop: popup)
export function kaartjeHtml(d, i) {
  const g = d.groepen[i], n = g.o.length;
  return `<div class="kaartje-link vp-kaartje mus-kaartje" style="--c:${KLEUR}">
    <span class="kaartje-kop"><b>Museumvondsten: ${esc(g.n)}</b><span class="badge mus-badge">${soortTekst(g)}</span></span>
    <small class="mus-wat">${noem(n, 'voorwerp', 'voorwerpen')} in museumcollecties met ${esc(g.k === 'p' ? 'woonplaats' : 'gemeente')} ${esc(g.n)} als vindplaats (${museumTelling(d, g)}).</small>
    ${fotoRij(d, i, 4, 'klein')}
    <small class="vp-ligging">De punt op de kaart is het middelpunt van de ${g.k === 'p' ? 'woonplaats' : 'gemeente'}, niet de vindplek: die is bij deze voorwerpen niet bekend. Bron: <a href="${esc(d.bron.url)}" target="_blank" rel="noopener">Europeana / Collectie Nederland</a>, metadata ${esc(d.bron.licentie)}, stand ${esc(d.bron.stand.split('-').reverse().join('-'))}.</small>
    <a class="kaartje-meer" href="#museum-${i}">Bekijk de ${noem(n, 'voorwerp', 'voorwerpen')} →</a></div>`;
}

// Volledige pagina met de lijst van één groep (met "toon meer")
export function paginaHtml(d, i, tot = PER_PAGINA) {
  const g = d.groepen[i], n = g.o.length;
  const metFoto = g.o.filter(o => o[6] && o[7] >= 0).length;
  return `<h1 class="paginatitel">Museumvondsten: ${esc(g.n)}</h1>
    <p class="lead">${noem(n, 'voorwerp', 'voorwerpen')} uit museumcollecties met als vindplaats <b>${esc(g.n)}</b> <span class="badge mus-badge">${soortTekst(g)}</span></p>
    <div class="kader mus-uitleg">De ligging is alleen de ${g.k === 'p' ? 'woonplaats' : 'gemeente'}naam uit het museumrecord, op de kaart het middelpunt van die ${g.k === 'p' ? 'woonplaats' : 'gemeente'}. De precieze vindplek is onbekend. ${g.gm && g.k === 'p' && g.gm !== g.n ? `Gemeente: ${esc(g.gm)}. ` : ''}${g.pv ? `Provincie: ${esc(g.pv)}. ` : ''}De periode is zoals het museum die noemt. Per museum: ${museumTelling(d, g)}.${metFoto < n ? ` ${noem(n - metFoto, 'voorwerp heeft', 'voorwerpen hebben')} geen vrije foto.` : ''}</div>
    <ul class="mus-lijst">${g.o.slice(0, tot).map((o, n) => voorwerpHtml(d, o, n)).join('')}</ul>
    ${tot < n ? `<p><button type="button" class="knop" id="mus-meer">Toon meer (${(n - tot).toLocaleString('nl-NL')} over)</button></p>` : ''}
    <p class="ontbreekt">Bron: <a href="${esc(d.bron.url)}" target="_blank" rel="noopener">${esc(d.bron.naam)}</a>, metadata ${esc(d.bron.licentie)}. Foto's blijven bij het museum en worden via Europeana getoond met hun eigen licentie.</p>`;
}

// 1.37.0: foto's in het gebiedsblok (na het laden van data/musea.json, pas als het blok in beeld komt); "meer" gaat naar de lijst van de plaats
export function vulFotos(d, blok) {
  blok.querySelectorAll('.mus-rijvak').forEach(v => {
    const i = +v.dataset.groep, g = d.groepen[i]; if (!g) return;
    const n = g.o.filter(o => o[6] && o[7] >= 0).length;
    v.innerHTML = fotoRij(d, i, FOTO_BLOK) + (n > FOTO_BLOK ? `<a class="mus-meer" href="#museum-${i}">+${(n - FOTO_BLOK).toLocaleString('nl-NL')} meer</a>` : '');
  });
  if (!blok.querySelector('.mus-thumb')) return;
  const l = blok.querySelector('.mus-fotonoot'); if (l) l.hidden = false;
}

// Blok op de gebiedspagina (gegevens uit data/musea-gebieden.json)
export function gebiedBlok(k, lijst) {
  const rij = lijst.map(([i, afstand]) => { const g = k.groepen[i];
    return `<li><a href="#museum-${i}"><b>${esc(g[0])}</b>: ${noem(g[2], 'voorwerp', 'voorwerpen')}</a> <small>(${g[1] === 'p' ? '± woonplaats' : '± gemeente'}; het middelpunt ligt ${afstand < 100 ? 'in of vlak bij' : 'ca. ' + afstand + ' m van'} dit gebied)</small>${g[3] ? `<span class="mus-rijvak" data-groep="${i}" data-n="${Math.min(g[3], FOTO_BLOK)}"></span>` : ''}</li>`; }).join('');
  return `<h2 id="sec-musea">Museumvondsten uit de omgeving</h2>
    <p>Voorwerpen in museumcollecties waarvan de vindplaats een woonplaats is die in of hoogstens 1 km van dit gebied ligt. <b>De precieze vindplek is onbekend</b>: dit betekent niet dat ze uit dit gebied komen.</p>
    <ul class="mus-gebied">${rij}</ul>
    <p class="ontbreekt">Bron: <a href="${esc(k.bron.url)}" target="_blank" rel="noopener">Europeana / Collectie Nederland</a>, metadata ${esc(k.bron.licentie)}.<span class="mus-fotonoot" hidden> Foto's: Europeana, met de licentie van het museum (zie bij het voorwerp).</span></p>`;
}
