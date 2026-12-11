// Maakt uit data/gebieden.geojson (de enige bron) twee bestanden voor de publiekssite:
//   data/gebieden-kern.geojson   alle gebieden met eigenschappen; de ~1.300 afgeleide stuifzandvlakken zonder begrenzing,
//                                wel met een omhullend vak (bbox) en hun stip (punt). Klein: de kaart staat er snel mee.
//   data/gebieden-vlakken.json   de begrenzingen van die afgeleide vlakken, per gebied-id, ongewijzigd (geen scherpte ingeleverd).
// De site laadt eerst de kern en daarna op de achtergrond de vlakken. De beheeromgeving werkt met gebieden.geojson.
// Gebruik na elke wijziging van gebieden.geojson:  npm run kaartbestanden   (npm run validate controleert dat ze kloppen)
import { readFile, writeFile } from 'node:fs/promises';

export function splits(geo) {
  const kern = [], vlakken = {};
  for (const f of geo.features) {
    const g = f.geometry;
    if (f.properties.registratie === 'afgeleid' && g && g.type !== 'Point') {
      vlakken[f.properties.id] = g;
      kern.push({ ...f, geometry: null, bbox: omhullende(g) });
    } else kern.push(f);
  }
  return { kern: { ...geo, features: kern }, vlakken };
}

export function voegSamen(kern, vlakken) {
  return { ...kern, features: kern.features.map(f => {
    if (!(f.properties.id in vlakken)) return f;
    const { bbox, ...rest } = f;
    return { ...rest, geometry: vlakken[f.properties.id] };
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
export const teksten = geo => { const { kern, vlakken } = splits(geo); return { kern: perRegel(kern), vlakken: vlakkenTekst(vlakken) }; };

if (import.meta.url === `file://${process.argv[1]}`) {
  const geo = JSON.parse(await readFile(new URL('../data/gebieden.geojson', import.meta.url)));
  const t = teksten(geo);
  await writeFile(new URL('../data/gebieden-kern.geojson', import.meta.url), t.kern);
  await writeFile(new URL('../data/gebieden-vlakken.json', import.meta.url), t.vlakken);
  console.log(`kern ${Math.round(t.kern.length / 1024)} KB, vlakken ${Math.round(t.vlakken.length / 1024)} KB`);
}
