// Bewaking van externe bronnen: controleert alle bron-URL's (data/bronnen.json)
// en de kaartlagen (data/lagen.json) en schrijft een rapport in JSON.
//
//   node scripts/bewaak.mjs [--uit rapport.json] [--bronnen pad] [--lagen pad] [--alleen-lagen] [--meld]
//
// Exitcode 0 = alles in orde, 1 = minstens één bron of laag werkt niet.
// --meld (thuisserver, systemd-timer): bij een fout na 10 minuten opnieuw controleren; blijft het
// mis, dan een GitHub-issue met label "storing" (zelfde meldroute als de bobvindt-controle).
// Werkt alles weer, dan gaat het issue dicht. Draait bewust vanaf de server in Nederland:
// sommige Nederlandse kaartdiensten zijn vanaf buitenlandse servers (GitHub Actions) niet bereikbaar.
// Een bron die al als kapot gemarkeerd is (linkStatus.werkt === false) telt
// alleen als "bekend kapot" en laat de controle niet falen, tenzij hij weer werkt
// (dan staat hij als "hersteld" in het rapport).
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UA = 'Mozilla/5.0 (compatible; Steentijdatlas-bronnencontrole/1.0)';
const TIMEOUT = Number(process.env.BEWAAK_TIMEOUT_MS || 25000);
const POGINGEN = 2;

function arg(naam, standaard) {
  const i = process.argv.indexOf(naam);
  return i > -1 ? process.argv[i + 1] : standaard;
}

// Sommige sites weigeren robots of HEAD; daarom altijd GET, maar de body niet helemaal lezen.
async function haal(url) {
  let laatste;
  for (let poging = 1; poging <= POGINGEN; poging++) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), TIMEOUT);
    try {
      const r = await fetch(url, {
        redirect: 'follow',
        signal: ctrl.signal,
        headers: { 'User-Agent': UA, Accept: '*/*', 'Accept-Language': 'nl,en;q=0.8' },
      });
      const type = r.headers.get('content-type') || '';
      // Lees een klein stuk om te zien of het echt inhoud is.
      let voorbeeld = '';
      try {
        const reader = r.body?.getReader();
        if (reader) {
          const { value } = await reader.read();
          if (value) voorbeeld = new TextDecoder().decode(value.slice(0, 2048));
          await reader.cancel().catch(() => {});
        }
      } catch { /* body niet leesbaar: status telt */ }
      clearTimeout(t);
      laatste = { status: r.status, eindUrl: r.url, type, voorbeeld };
      if (r.status < 500 && r.status !== 429) return laatste;
    } catch (e) {
      clearTimeout(t);
      laatste = { status: 0, fout: e.name === 'AbortError' ? 'time-out' : (e.cause?.code || e.message) };
    }
    if (poging < POGINGEN) await new Promise(r => setTimeout(r, 1500));
  }
  return laatste;
}

// Sites die geautomatiseerde verzoeken blokkeren (403 bij bots) maar voor mensen werken.
// Een 403 telt daarom als "onzeker", niet als kapot.
function beoordeelBron(res) {
  if (res.status >= 200 && res.status < 400) return 'werkt';
  if (res.status === 401 || res.status === 403 || res.status === 429) return 'onzeker';
  return 'kapot';
}

function tegelUrl(sjabloon) {
  // Tegel boven Midden-Nederland, zoom 8 (bestaat in elke laag).
  return sjabloon.replace('{z}', '8').replace('{x}', '131').replace('{y}', '84').replace('{s}', 'a');
}

function wmsUrl(def) {
  const u = new URL(def.url);
  u.searchParams.set('SERVICE', 'WMS');
  u.searchParams.set('VERSION', '1.3.0');
  u.searchParams.set('REQUEST', 'GetMap');
  u.searchParams.set('LAYERS', def.layers);
  u.searchParams.set('STYLES', '');
  u.searchParams.set('CRS', 'EPSG:3857');
  // Rond de Veluwe
  u.searchParams.set('BBOX', '626172,6800125,665307,6839261');
  u.searchParams.set('WIDTH', '256');
  u.searchParams.set('HEIGHT', '256');
  u.searchParams.set('FORMAT', 'image/png');
  u.searchParams.set('TRANSPARENT', 'true');
  return u.toString();
}

function beoordeelLaag(res) {
  if (res.status !== 200) return 'kapot';
  if (!/^image\//.test(res.type)) return 'kapot'; // WMS geeft bij een fout XML terug
  return 'werkt';
}

async function inPartijen(items, n, fn) {
  const uit = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < items.length) { const k = i++; uit[k] = await fn(items[k]); }
  }));
  return uit;
}

export async function bewaak({ bronnenPad, lagenPad, alleenLagen = false } = {}) {
  const bronnen = JSON.parse(await readFile(bronnenPad, 'utf8'));
  const lagen = JSON.parse(await readFile(lagenPad, 'utf8'));
  const rapport = { gecontroleerd: new Date().toISOString(), bronnen: [], lagen: [] };

  if (!alleenLagen) {
    const metUrl = bronnen.filter(b => b.url);
    rapport.bronnen = await inPartijen(metUrl, 6, async b => {
      const res = await haal(b.url);
      const oordeel = beoordeelBron(res);
      const bekendKapot = b.linkStatus?.werkt === false;
      return {
        id: b.id, url: b.url, status: res.status, eindUrl: res.eindUrl, fout: res.fout,
        oordeel, bekendKapot, hersteld: bekendKapot && oordeel === 'werkt',
      };
    });
  }

  // lagen uit een eigen bestand (type geojson) staan in de repo zelf: die bewaken we niet als externe bron
  const alleLagen = [...(lagen.achtergronden || []), ...(lagen.themalagen || [])].filter(l => l.type !== 'geojson')
    // Esri: ook de labellaag en de donkere variant bewaken
    .flatMap(l => [l, ...['labelUrl', 'donkerUrl', 'donkerLabelUrl'].filter(k => l[k]).map(k => ({ ...l, id: `${l.id}:${k}`, naam: `${l.naam} (${k})`, url: l[k] }))]);
  rapport.lagen = await inPartijen(alleLagen, 4, async def => {
    const url = def.type === 'wms' ? wmsUrl(def) : tegelUrl(def.url);
    const res = await haal(url);
    return { id: def.id, naam: def.naam, url, status: res.status, type: res.type, fout: res.fout, oordeel: beoordeelLaag(res) };
  });

  const nieuwKapot = rapport.bronnen.filter(b => b.oordeel === 'kapot' && !b.bekendKapot);
  const lagenKapot = rapport.lagen.filter(l => l.oordeel === 'kapot');
  rapport.samenvatting = {
    bronnen: rapport.bronnen.length,
    bronnenWerken: rapport.bronnen.filter(b => b.oordeel === 'werkt').length,
    bronnenOnzeker: rapport.bronnen.filter(b => b.oordeel === 'onzeker').map(b => b.id),
    bronnenNieuwKapot: nieuwKapot.map(b => b.id),
    bronnenBekendKapot: rapport.bronnen.filter(b => b.bekendKapot && b.oordeel !== 'werkt').map(b => b.id),
    bronnenHersteld: rapport.bronnen.filter(b => b.hersteld).map(b => b.id),
    lagen: rapport.lagen.length,
    lagenKapot: lagenKapot.map(l => l.id),
  };
  rapport.inOrde = nieuwKapot.length === 0 && lagenKapot.length === 0;
  return rapport;
}

export function tekstRapport(r) {
  const s = r.samenvatting;
  const regels = [
    `Steentijdatlas bronnencontrole ${r.gecontroleerd}`,
    `Bronnen: ${s.bronnenWerken}/${s.bronnen} werken` + (s.bronnenOnzeker.length ? `, onzeker (site weigert robots): ${s.bronnenOnzeker.join(', ')}` : ''),
    `Kaartlagen: ${s.lagen - s.lagenKapot.length}/${s.lagen} werken`,
  ];
  for (const b of r.bronnen.filter(b => b.oordeel === 'kapot' && !b.bekendKapot)) regels.push(`KAPOT bron ${b.id}: ${b.status || b.fout} ${b.url}`);
  for (const l of r.lagen.filter(l => l.oordeel === 'kapot')) regels.push(`KAPOT laag ${l.id} (${l.naam}): ${l.status || l.fout} ${l.type || ''}`);
  if (s.bronnenBekendKapot.length) regels.push(`Al bekend kapot: ${s.bronnenBekendKapot.join(', ')}`);
  if (s.bronnenHersteld.length) regels.push(`Weer bereikbaar (markering weghalen): ${s.bronnenHersteld.join(', ')}`);
  return regels.join('\n');
}

const REPO = 'mailbvandongen-eng/steentijdatlas';
const TITEL = 'Steentijdatlas: bron of kaartlaag werkt niet';
function meld(r) {
  const gh = a => execFileSync('gh', a, { encoding: 'utf8' }).trim();
  const nr = gh(['issue', 'list', '-R', REPO, '--label', 'storing', '--state', 'open', '--json', 'number,title', '--jq', `.[] | select(.title == ${JSON.stringify(TITEL)}) | .number`]);
  const tekst = '```\n' + tekstRapport(r) + '\n```\n\nOpnieuw controleren: `npm run bewaak` in /root/apps/steentijdatlas.';
  if (!r.inOrde) {
    try { gh(['label', 'create', 'storing', '--color', 'd93f0b', '--description', 'Automatische melding: iets werkt niet', '-R', REPO]); } catch { /* bestaat al */ }
    if (nr) gh(['issue', 'comment', nr, '-R', REPO, '--body', tekst]);
    else gh(['issue', 'create', '-R', REPO, '--label', 'storing', '--title', TITEL, '--body', tekst]);
  } else if (nr) gh(['issue', 'close', nr, '-R', REPO, '--comment', 'Alles werkt weer.']);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const opties = {
    bronnenPad: arg('--bronnen', path.join(ROOT, 'data/bronnen.json')),
    lagenPad: arg('--lagen', path.join(ROOT, 'data/lagen.json')),
    alleenLagen: process.argv.includes('--alleen-lagen'),
  };
  let r = await bewaak(opties);
  if (!r.inOrde && process.argv.includes('--meld')) {
    // één tijdelijke storing is nog geen melding waard
    await new Promise(ok => setTimeout(ok, Number(process.env.BEWAAK_HERHAAL_MIN ?? 10) * 60000));
    r = await bewaak(opties);
  }
  const uit = arg('--uit');
  if (uit) await writeFile(uit, JSON.stringify(r, null, 2) + '\n');
  console.log(tekstRapport(r));
  if (process.argv.includes('--meld')) meld(r);
  process.exit(r.inOrde ? 0 : 1);
}
