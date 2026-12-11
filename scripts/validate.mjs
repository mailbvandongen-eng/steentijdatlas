// npm test: controleert alle data in data/ op volledigheid en bronvermelding.
import { readFile } from 'node:fs/promises';
import { BESTANDEN } from '../js/data.js';
import { valideer, maakProvincieZoeker } from '../js/validatie.js';

const ruw = {};
for (const [k, pad] of Object.entries(BESTANDEN)) ruw[k] = JSON.parse(await readFile(new URL('../' + pad, import.meta.url)));
const res = valideer(ruw, { provincieVan: maakProvincieZoeker(ruw.provincies) });
const fouten = res.filter(r => r.niveau === 'fout');
for (const r of res) console.log(`${r.niveau === 'fout' ? '✗' : '!'} ${r.object}: ${r.melding}`);
console.log(`\n${ruw.gebieden.features.length} gebieden, ${ruw.vindplaatsen.features.length} vindplaatsen, ${ruw.vondsten.length} vondsten, ${ruw.bronnen.length} bronnen`);
console.log(`${fouten.length} fouten, ${res.length - fouten.length} waarschuwingen`);
process.exit(fouten.length ? 1 : 0);
