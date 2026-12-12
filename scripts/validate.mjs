// npm test: controleert alle data in data/ op volledigheid en bronvermelding.
import { readFile } from 'node:fs/promises';
import { BESTANDEN } from '../js/data.js';
import { valideer, maakProvincieZoeker } from '../js/validatie.js';
import { teksten } from './kaartbestanden.mjs';

const ruw = {};
for (const [k, pad] of Object.entries(BESTANDEN)) ruw[k] = JSON.parse(await readFile(new URL('../' + pad, import.meta.url)));
const res = valideer(ruw, { provincieVan: maakProvincieZoeker(ruw.provincies) });
// de snelle kaartbestanden van de site moeten precies uit gebieden.geojson volgen
{
  const t = teksten(ruw.gebieden);
  for (const [k, pad] of [['kern', 'data/gebieden-kern.geojson'], ['vlakken', 'data/gebieden-vlakken.json']]) {
    const nu = await readFile(new URL('../' + pad, import.meta.url), 'utf8').catch(() => '');
    if (nu !== t[k]) res.push({ niveau: 'fout', object: pad, melding: 'loopt niet gelijk met data/gebieden.geojson: draai npm run kaartbestanden' });
  }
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
