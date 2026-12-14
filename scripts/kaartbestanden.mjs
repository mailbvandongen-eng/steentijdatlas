// Maakt uit data/gebieden.geojson (de enige bron) twee bestanden voor de publiekssite:
//   data/gebieden-kern.geojson   alle gebieden met eigenschappen; de ~1.300 afgeleide stuifzandvlakken zonder begrenzing,
//                                wel met een omhullend vak (bbox) en hun stip (punt). Klein: de kaart staat er snel mee.
//   data/gebieden-vlakken.json   de begrenzingen van die afgeleide vlakken, per gebied-id, ongewijzigd (geen scherpte ingeleverd).
//   data/gebieden-details.json   per gebied-id de zware teksten (beweringen, tijdlijn, open vragen, toestand, volledige ligging met bronnen, ...).
//                                Pas nodig bij het openen van een gebied of een bron; de site laadt ze na het eerste scherm op de achtergrond (1.17.0).
//                                De kern houdt `status_hoofd` (hoogste bewijsniveau), de nauwkeurigheid van de ligging en per periode alleen periode, cultuur en status
//                                (volledige perioden met opmerking en bronnen in de details). Sinds 1.19.0 staat ook de samenvatting in de details (ca. 20 KB gzip minder in de kern).
// De site laadt eerst de kern en daarna op de achtergrond de vlakken en de details. De beheeromgeving werkt met gebieden.geojson.
// Gebruik na elke wijziging van gebieden.geojson:  npm run kaartbestanden   (npm run validate controleert dat ze kloppen)
import { readFile, writeFile } from 'node:fs/promises';
import { hoofdstatus } from '../js/data.js';

export const DETAIL_SLEUTELS = ['beweringen', 'tijdlijn', 'open_vragen', 'toestand', 'toegankelijkheid', 'import', 'naam_bron', 'verdieping', 'top10_naam', 'samenvatting', 'onderzoek'];
const LOCATIE_KERN = ['nauwkeurigheid', 'gevoelig'];

function metDetails(f, details) {
  const p = {}, d = {};
  for (const [k, v] of Object.entries(f.properties)) {
    if (DETAIL_SLEUTELS.includes(k)) d[k] = v;
    else if (k === 'perioden' && v) { d[k] = v; p[k] = v.map(x => ({ periode: x.periode, cultuur: x.cultuur, status: x.status })); } // kern: alleen wat het periodefilter nodig heeft
    else if (k === 'locatie' && v) { d[k] = v; p[k] = Object.fromEntries(LOCATIE_KERN.filter(x => x in v).map(x => [x, v[x]])); }
    else p[k] = v;
  }
  p.status_hoofd = hoofdstatus(f.properties);
  details[f.properties.id] = d;
  return { ...f, properties: p };
}

export function splits(geo) {
  const kern = [], vlakken = {}, details = {};
  for (const f0 of geo.features) {
    const f = metDetails(f0, details);
    const g = f.geometry;
    if ((f.properties.registratie === 'afgeleid' || ['fase4-vondstrijk', 'fase4-donken', 'fase4-donken-amk', 'fase4-waterranden'].includes(f0.properties.import)) && g && g.type !== 'Point') {   // sinds 1.26.0 ook de vondstrijke zandgebieden (categorie 4): hun vlakken komen na het eerste beeld
      vlakken[f.properties.id] = g;
      kern.push({ ...f, geometry: null, bbox: omhullende(g) });
    } else kern.push(f);
  }
  return { kern: { ...geo, features: kern }, vlakken, details };
}

// Zet kern, vlakken en details weer samen tot gebieden.geojson (de validatie controleert dat er niets verloren gaat).
export function voegSamen(kern, vlakken, details = {}) {
  return { ...kern, features: kern.features.map(f => {
    const { status_hoofd, ...eigen } = f.properties, d = details[eigen.id] || {};
    const properties = {};
    // oorspronkelijke volgorde van de eigenschappen is niet vastgelegd; vergelijk dus op inhoud (zie validate.mjs)
    for (const k of Object.keys({ ...eigen, ...d })) properties[k] = k in d ? d[k] : eigen[k];
    let uit = { ...f, properties };
    if (f.properties.id in vlakken) { const { bbox, ...rest } = uit; uit = { ...rest, geometry: vlakken[f.properties.id] }; }
    return uit;
  }) };
}

function omhullende(g) {
  let w = Infinity, s = Infinity, o = -Infinity, n = -Infinity;
  const loop = c => { if (typeof c[0] === 'number') { w = Math.min(w, c[0]); o = Math.max(o, c[0]); s = Math.min(s, c[1]); n = Math.max(n, c[1]); } else c.forEach(loop); };
  loop(g.coordinates);
  return [w, s, o, n];
}

// regels zoals gebieden.geojson: één gebied per regel (leesbare git-diffs)
const perRegel = fc => '{"type":"FeatureCollection","features":[\n' + fc.features.map(f => JSON.stringify(f)).join(',\n') + '\n]}\n';
const vlakkenTekst = v => '{\n' + Object.entries(v).map(([k, g]) => JSON.stringify(k) + ':' + JSON.stringify(g)).join(',\n') + '\n}\n';
export const teksten = geo => { const { kern, vlakken, details } = splits(geo); return { kern: perRegel(kern), vlakken: vlakkenTekst(vlakken), details: vlakkenTekst(details) }; };

if (import.meta.url === `file://${process.argv[1]}`) {
  const geo = JSON.parse(await readFile(new URL('../data/gebieden.geojson', import.meta.url)));
  const t = teksten(geo);
  await writeFile(new URL('../data/gebieden-kern.geojson', import.meta.url), t.kern);
  await writeFile(new URL('../data/gebieden-vlakken.json', import.meta.url), t.vlakken);
  await writeFile(new URL('../data/gebieden-details.json', import.meta.url), t.details);
  console.log(`details ${Math.round(t.details.length / 1024)} KB, kern ${Math.round(t.kern.length / 1024)} KB, vlakken ${Math.round(t.vlakken.length / 1024)} KB`);
}
