// Laadt alle atlasgegevens en legt de onderlinge koppelingen.
// Werkt in de browser (fetch) en wordt door de beheeromgeving hergebruikt.

export const BESTANDEN = {
  classificatie: 'data/classificatie.json',
  bronnen: 'data/bronnen.json',
  gebieden: 'data/gebieden.geojson',
  vindplaatsen: 'data/vindplaatsen.geojson',
  vondsten: 'data/vondsten.json',
  lagen: 'data/lagen.json',
  provincies: 'data/provincies.geojson',
  wijzigingen: 'data/wijzigingen.json',
  afbeeldingen: 'data/afbeeldingen.json'
};

// snel = true (publiekssite): gebieden uit het kleine kernbestand; de begrenzingen van de afgeleide
// stuifzandvlakken komen daarna met laadVlakken(). Zie scripts/kaartbestanden.mjs.
export const KERN = 'data/gebieden-kern.geojson', VLAKKEN = 'data/gebieden-vlakken.json', DETAILS = 'data/gebieden-details.json';

// Wat de eerste kaart nodig heeft; de rest (vindplaatsen, vondsten, bronnen, wijzigingen, foto's) komt daarna met laadBijlagen() (1.19.1).
export const BIJLAGEN = ['vindplaatsen', 'vondsten', 'bronnen', 'wijzigingen', 'afbeeldingen'];
const LEEG = { vindplaatsen: () => ({ type: 'FeatureCollection', features: [] }), vondsten: () => [], bronnen: () => [], wijzigingen: () => [], afbeeldingen: () => [] };

export async function laadRuweData(basis = '', voortgang = () => {}, { snel = false } = {}) {
  const sleutels = Object.keys(BESTANDEN).filter(k => !(snel && BIJLAGEN.includes(k)));
  let klaar = 0;
  const uit = {};
  const haal = async pad => {
    const r = await fetch(basis + pad, { cache: 'no-cache' });
    if (!r.ok) throw new Error(`Kon ${pad} niet laden (${r.status})`);
    return r.json();
  };
  await Promise.all(sleutels.map(async k => {
    if (snel && k === 'gebieden') {
      try { uit[k] = await haal(KERN); } catch { uit[k] = await haal(BESTANDEN[k]); } // vangnet: het volledige bestand
    } else if (k === 'afbeeldingen') {
      try { uit[k] = await haal(BESTANDEN[k]); } catch { uit[k] = []; } // foto's zijn een extra: zonder foto's werkt de atlas ook
    } else uit[k] = await haal(BESTANDEN[k]);
    voortgang(++klaar, sleutels.length);
  }));
  if (snel) for (const k of BIJLAGEN) uit[k] = LEEG[k]();
  return uit;
}

// Laadt de bijlagen van een snel gestarte atlas en legt de koppelingen (vindplaatsen, vondsten, bronnen, foto's). Idempotent.
export async function laadBijlagen(idx, basis = '') {
  const haal = async (pad, vangnet) => {
    const r = await fetch(basis + pad, { cache: 'no-cache' });
    if (!r.ok) { if (vangnet) return vangnet(); throw new Error(`Kon ${pad} niet laden (${r.status})`); }
    return r.json();
  };
  const [vp, vo, br, wi, af] = await Promise.all([haal(BESTANDEN.vindplaatsen), haal(BESTANDEN.vondsten), haal(BESTANDEN.bronnen), haal(BESTANDEN.wijzigingen),
    haal(BESTANDEN.afbeeldingen, () => []).catch(() => [])]);
  Object.assign(idx.ruw, { vindplaatsen: vp, vondsten: vo, bronnen: br, wijzigingen: wi, afbeeldingen: af });
  vulBijlagen(idx);
}

// Zet de begrenzingen terug in de gebieden uit het kernbestand. Geeft het aantal aangevulde gebieden.
export async function laadVlakken(gebieden, basis = '') {
  const r = await fetch(basis + VLAKKEN, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`Kon ${VLAKKEN} niet laden (${r.status})`);
  const v = await r.json();
  let n = 0;
  for (const f of gebieden.features) {
    const g = v[f.properties.id];
    if (g && !f.geometry) { f.geometry = g; delete f.bbox; n++; }
  }
  return n;
}

// Zet de zware teksten (beweringen, tijdlijn, ligging met bronnen, ...) terug in de gebieden uit het kernbestand
// en vult de bron-gebruikstabel aan. Idempotent. Zie scripts/kaartbestanden.mjs.
export async function laadDetails(idx, basis = '') {
  const r = await fetch(basis + DETAILS, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`Kon ${DETAILS} niet laden (${r.status})`);
  const d = await r.json();
  for (const f of idx.gebieden) {
    const x = d[f.properties.id];
    if (!x) continue;
    Object.assign(f.properties, x);
    gebruikBronnen(idx, f.properties);
  }
  return Object.keys(d).length;
}

function gebruikBronnen(idx, p) {
  const gebruik = (bronnen, objId) => (bronnen || []).forEach(b => {
    if (!idx.bronGebruik.has(b.id)) idx.bronGebruik.set(b.id, new Set());
    idx.bronGebruik.get(b.id).add(objId);
  });
  gebruik(p.locatie?.bronnen, p.id);
  (p.beweringen || []).forEach(b => gebruik(b.bronnen, p.id));
  (p.perioden || []).forEach(b => gebruik(b.bronnen, p.id));
  (p.tijdlijn || []).forEach(b => gebruik(b.bronnen, p.id));
}

// Bouwt opzoektabellen en afgeleide velden. Muteert de ruwe data niet.
export function indexeer(ruw) {
  const c = ruw.classificatie;
  const idx = {
    ruw,
    categorie: new Map(c.categorieen.map(x => [x.id, x])),
    subtype: new Map((c.subtypes || []).map(x => [x.id, x])),
    status: new Map(c.statussen.map(x => [x.id, x])),
    periode: new Map(c.perioden.map(x => [x.id, x])),
    cultuur: new Map(c.culturen.map(x => [x.id, x])),
    determinatie: new Map(c.determinatieniveaus.map(x => [x.id, x])),
    context: new Map(c.contexten.map(x => [x.id, x])),
    vondsttype: new Map(),
    bron: new Map(),
    gebieden: ruw.gebieden.features,
    gebied: new Map(),
    vindplaats: new Map(),
    vindplaatsenPerGebied: new Map(),
    vondstenPerVindplaats: new Map(),
    bronGebruik: new Map(), // bron-id -> Set van object-id's
    foto: new Map(),        // gebied-id -> foto (data/afbeeldingen.json)
    typeFoto: new Map()     // vondsttype-id -> voorbeeldfoto van dat type
  };
  for (const dom of ['archeologie', 'paleontologie'])
    for (const t of c.vondsttypen[dom]) idx.vondsttype.set(t.id, { ...t, domein: dom });

  for (const f of ruw.gebieden.features) {
    idx.gebied.set(f.properties.id, f);
    gebruikBronnen(idx, f.properties);
  }
  vulBijlagen(idx);
  return idx;
}

// Bouwt de koppelingen die van de bijlagen komen (vindplaatsen, vondsten, bronnen, foto's). Mag opnieuw: begint steeds leeg.
function vulBijlagen(idx) {
  const ruw = idx.ruw;
  idx.bron = new Map(ruw.bronnen.map(b => [b.id, b]));
  idx.vindplaats = new Map(); idx.vindplaatsenPerGebied = new Map(); idx.vondstenPerVindplaats = new Map();
  idx.foto = new Map(); idx.typeFoto = new Map();
  idx.vp = idx.vindplaats;
  const gebruik = (bronnen, objId) => (bronnen || []).forEach(b => {
    if (!idx.bronGebruik.has(b.id)) idx.bronGebruik.set(b.id, new Set());
    idx.bronGebruik.get(b.id).add(objId);
  });
  for (const a of ruw.afbeeldingen || []) {
    if (a.soort === 'gebied') { if (!idx.foto.has(a.onderwerp)) idx.foto.set(a.onderwerp, a); }
    else if (a.soort === 'vondsttype') for (const t of [a.onderwerp, ...(a.ookVoor || [])]) if (!idx.typeFoto.has(t)) idx.typeFoto.set(t, a);
  }
  for (const f of ruw.vindplaatsen.features) {
    idx.vindplaats.set(f.properties.id, f);
    const g = f.properties.gebied_id;
    if (!idx.vindplaatsenPerGebied.has(g)) idx.vindplaatsenPerGebied.set(g, []);
    idx.vindplaatsenPerGebied.get(g).push(f);
  }
  for (const v of ruw.vondsten) {
    if (!idx.vondstenPerVindplaats.has(v.vindplaats_id)) idx.vondstenPerVindplaats.set(v.vindplaats_id, []);
    idx.vondstenPerVindplaats.get(v.vindplaats_id).push(v);
    gebruik(v.bronnen, v.id);
  }
}

export function vondstenVanGebied(idx, gebiedId) {
  return (idx.vindplaatsenPerGebied.get(gebiedId) || [])
    .flatMap(vp => idx.vondstenPerVindplaats.get(vp.properties.id) || []);
}

// Hoogste bewijsniveau van een gebied: A > B > C > O
export function hoofdstatus(p) {
  if (p.status_hoofd) return p.status_hoofd; // het kernbestand levert dit zonder de beweringen
  const s = new Set((p.beweringen || []).map(b => b.status));
  for (const k of ['A', 'B', 'C', 'O']) if (s.has(k)) return k;
  return 'O';
}

export function periodenVanGebied(idx, f) {
  const s = new Set((f.properties.perioden || []).map(x => x.periode));
  vondstenVanGebied(idx, f.properties.id).forEach(v => v.periode && s.add(v.periode));
  return s;
}

export function esc(t) {
  return String(t ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

export function bronKort(b) {
  if (!b) return 'onbekende bron';
  const a = (b.auteurs || '').split(/[,&]/)[0].trim();
  return `${a}${b.jaar ? ' ' + b.jaar : ''}`;
}

// Geeft gestapelde tabelcellen (.stack) hun kolomnaam als label voor smalle schermen.
export function labelTabellen(root = document) {
  for (const c of root.querySelectorAll('table.stack td:not([data-l])')) {
    let i = 0, p = c;
    while ((p = p.previousElementSibling)) i += p.colSpan;
    c.dataset.l = c.closest('table').rows[0].cells[i]?.textContent || '';
  }
}
