// npm test: controleert alle data in data/ op volledigheid en bronvermelding.
import { readFile } from 'node:fs/promises';
import { BESTANDEN } from '../js/data.js';
import { valideer, maakProvincieZoeker } from '../js/validatie.js';
import { teksten, splits, voegSamen } from './kaartbestanden.mjs';

const ruw = {};
for (const [k, pad] of Object.entries(BESTANDEN)) ruw[k] = JSON.parse(await readFile(new URL('../' + pad, import.meta.url)));
const res = valideer(ruw, { provincieVan: maakProvincieZoeker(ruw.provincies) });
// de snelle kaartbestanden van de site moeten precies uit gebieden.geojson volgen
{
  const t = teksten(ruw.gebieden);
  for (const [k, pad] of [['kern', 'data/gebieden-kern.geojson'], ['vlakken', 'data/gebieden-vlakken.json'], ['details', 'data/gebieden-details.json']]) {
    const nu = await readFile(new URL('../' + pad, import.meta.url), 'utf8').catch(() => '');
    if (nu !== t[k]) res.push({ niveau: 'fout', object: pad, melding: 'loopt niet gelijk met data/gebieden.geojson: draai npm run kaartbestanden' });
  }
  // kern + vlakken + details moeten samen weer precies de gebieden zijn (niets verloren, alleen volgorde van eigenschappen mag verschillen)
  const { kern, vlakken, details } = splits(ruw.gebieden), terug = voegSamen(kern, vlakken, details);
  const norm = f => JSON.stringify(f, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v);
  ruw.gebieden.features.forEach((f, i) => { if (norm(f) !== norm(terug.features[i])) res.push({ niveau: 'fout', object: f.properties.id, melding: 'kern + vlakken + details geven niet het oorspronkelijke gebied terug' }); });
}
// elke foto moet echt in img/ staan, in alle formaten
{
  const { access } = await import('node:fs/promises');
  for (const a of ruw.afbeeldingen || []) for (const pad of new Set([a.bestand, ...Object.values(a.varianten || {})])) {
    try { await access(new URL('../' + pad, import.meta.url)); } catch { res.push({ niveau: 'fout', object: a.id, melding: `bestand ${pad} ontbreekt` }); }
  }
}
const fouten = res.filter(r => r.niveau === 'fout');
for (const r of res) console.log(`${r.niveau === 'fout' ? '✗' : '!'} ${r.object}: ${r.melding}`);
console.log(`\n${ruw.gebieden.features.length} gebieden, ${ruw.vindplaatsen.features.length} vindplaatsen, ${ruw.vondsten.length} vondsten, ${ruw.bronnen.length} bronnen, ${(ruw.afbeeldingen || []).length} foto's`);
console.log(`${fouten.length} fouten, ${res.length - fouten.length} waarschuwingen`);
process.exit(fouten.length ? 1 : 0);
