// End-to-end-test van de atlas en de beheeromgeving op telefoon-, tablet- en desktopformaat.
// Gebruik: npm run e2e   (vereist: npm i && npx playwright install chromium)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from 'playwright';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.geojson': 'application/geo+json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
  const pad = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  try { const body = await readFile(join(ROOT, pad || 'index.html')); res.writeHead(200, { 'content-type': TYPES[extname(pad)] || 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end('niet gevonden'); }
}).listen(0);
const BASIS = `http://localhost:${server.address().port}/`;

const gebieden = JSON.parse(await readFile(join(ROOT, 'data/gebieden.geojson'))).features;
const bronnen = JSON.parse(await readFile(join(ROOT, 'data/bronnen.json')));
const metLocatie = gebieden.filter(f => f.geometry).length;
const uitgewerkt = gebieden.filter(f => f.properties.registratie !== 'afgeleid');
const afbeeldingen = JSON.parse(await readFile(join(ROOT, 'data/afbeeldingen.json')));

let fouten = 0;
const ok = (cond, tekst) => { console.log(`${cond ? '✓' : '✗'} ${tekst}`); if (!cond) fouten++; };

{
  const namen = gebieden.filter(f => f.properties.import === 'hgn1900').map(f => f.properties.naam);
  ok(namen.length > 0 && !namen.some(n => / \d+$/.test(n)), '1.9.1: geen verdwenen stuifzand met een volgnummer in de naam');
  ok(new Set(namen).size === namen.length, '1.9.1: namen van verdwenen stuifzanden zijn uniek');
}
{
  const f2 = gebieden.filter(f => f.properties.import === 'fase2-stuifzand').map(f => f.properties.naam);
  const dubbelOp = f2.filter(n => { const m = n.match(/bij (.+?) \((.+)\)$/); return m && m[1] === m[2]; });
  ok(f2.length > 1000 && dubbelOp.length === 0, '1.9.2: geen naam als "Stuifzand bij Vught (Vught)"');
  ok(!f2.some(n => / \d+$/.test(n)), '1.9.2: geen stuifzand met een volgnummer in de naam');
  const alle = gebieden.map(f => f.properties.naam);
  ok(new Set(alle).size === alle.length, '1.9.2: alle gebiedsnamen zijn uniek');
}

{
  // 1.19.3: de zin over het aantal ARCHIS-waarnemingen klopt met de vindplaatsen (geen grens van 8 of 5 meer)
  const vp = JSON.parse(await readFile(join(ROOT, 'data/vindplaatsen.geojson'))).features;
  const per = new Map(); for (const f of vp) per.set(f.properties.gebied_id, (per.get(f.properties.gebied_id) || 0) + 1);
  let n = 0, fout = [];
  for (const g of gebieden) { const m = /staan (\d+) waarnemingen? met steentijdvondsten.*?(?:; (\d+) staa?[nt] hier uitgewerkt)?\. De vondsten zelf/.exec(g.properties.samenvatting || ''); if (!m) continue; n++; const T = +m[1], U = +(m[2] ?? m[1]); if (U > T || (U > 0 && !per.get(g.properties.id))) fout.push(g.properties.id); }
  ok(n > 100 && fout.length === 0, `1.19.3: samenvattingen met aantal ARCHIS-waarnemingen kloppen (U ≤ T, gebieden met vindplaatsen; ${n} gebieden, fouten: ${fout.join(',') || 'geen'})`);
  ok(vp.length >= 1100, `1.19.3: ${vp.length} vindplaatsen (zonder grens per gebied)`);
}

{
  // 1.26.0: vondstrijke zandgebieden (categorie 4, fase 4 stap 1)
  const c4 = gebieden.filter(f => f.properties.import === 'fase4-vondstrijk');
  const vp = JSON.parse(await readFile(join(ROOT, 'data/vindplaatsen.geojson'))).features;
  const bronGmk = bronnen.find(b => b.titel.startsWith('BRO Geomorfologische Kaart van Nederland 1:50.000'));
  const perGeb = new Map(); for (const f of vp) perGeb.set(f.properties.gebied_id, (perGeb.get(f.properties.gebied_id) || 0) + 1);
  ok(c4.length >= 300 && c4.every(f => f.properties.categorie === 'cat4' && f.properties.registratie === 'voorbeeld' && ['Polygon', 'MultiPolygon'].includes(f.geometry.type)), `1.26.0: ${c4.length} vondstrijke zandgebieden (cat4) met een vlak, registratie voorbeeld`);
  const dk = gebieden.filter(f => f.properties.import === 'fase4-donken');
  const dka = gebieden.filter(f => f.properties.import === 'fase4-donken-amk');
  const wr = gebieden.filter(f => f.properties.import === 'fase4-waterranden');
  const wrP = wr.filter(f => f.properties.subtype === 'pingoruine'), wrB = wr.filter(f => f.properties.subtype === 'beekdalrand');
  ok(gebieden.filter(f => f.properties.categorie === 'cat4').length === c4.length + dk.length + dka.length + wr.length + 3 + gebieden.filter(f => ['literatuur', 'kaarten-flevoland', 'kaarten-denhaag'].includes(f.properties.import)).length, '1.26.0-1.29.0 (+1.34.0 literatuur, 1.35.0 kaarten): categorie 4 telt de vondstrijke zandgebieden, de rivierduinen en donken (GMK en AMK-omschrijving), de pingoruïnes en beekdalranden en de drie oude puntgebieden (Den Hout e.a.)');
  ok(bronGmk && bronGmk.licentie === 'CC0 1.0' && /V2025-01/.test(bronGmk.titel), '1.26.0: GMK-bron met versie V2025-01 en licentie CC0 1.0');
  ok(c4.every(f => f.properties.locatie.bronnen.some(r => r.id === bronGmk.id) && f.properties.beweringen.some(b => b.onderwerp === 'geologie' && b.bronnen.some(r => r.id === bronGmk.id))), '1.26.0: elk cat4-gebied noemt de geomorfologische kaart als bron (ligging en landvorm)');
  ok(c4.every(f => (perGeb.get(f.properties.id) || 0) >= 2), '1.26.0: elk cat4-gebied heeft minstens twee uitgewerkte vindplaatsen (meldingen of AMK-terreinen)');
  const namen = c4.map(f => f.properties.naam);
  ok(!namen.some(n => / \d+$/.test(n) || /\((.+)\)$/.test(n) && n.match(/bij (.+?) \((.+)\)$/)?.[1] === n.match(/\((.+)\)$/)[1]), '1.26.0: geen volgnummers of "bij X (X)" in de namen van cat4');
  const vpTeksten = vp.filter(f => perGeb.has(f.properties.gebied_id)).map(f => [f.properties.naam, f.properties.opmerking, f.properties.ligging?.tekst].join(' | '));
  ok(!vpTeksten.some(t => /vinder|melder|opdrachtgever/i.test(t)), '1.26.0: geen namen van vinders of melders in de vindplaatsen (naam, opmerking, ligging)');
  // 1.27.0: rivierduinen en donken (cat4, subtype rivierduin)
  const sub = (JSON.parse(await readFile(join(ROOT, 'data/classificatie.json'))).subtypes || []).find(x => x.id === 'rivierduin');
  ok(sub && sub.van === 'cat4' && sub.kleur && sub.kort, '1.27.0: subtype rivierduin hoort bij cat4 met eigen kleur en korte naam');
  ok(dk.length === 86 && dk.every(f => f.properties.categorie === 'cat4' && f.properties.subtype === 'rivierduin' && f.properties.registratie === 'voorbeeld' && ['Polygon', 'MultiPolygon'].includes(f.geometry.type)), `1.27.0: ${dk.length} rivierduinen en donken (cat4, subtype) met een vlak, registratie voorbeeld`);
  ok(gebieden.filter(f => f.properties.subtype).length === dk.length + dka.length + wr.length, '1.27.0-1.29.0: alleen de rivierduinen, donken, stroomruggen, pingoruïnes en beekdalranden hebben een subtype');
  ok(dk.every(f => f.properties.locatie.bronnen.some(r => r.id === bronGmk.id) && f.properties.beweringen.some(b => b.onderwerp === 'geologie' && /rivierduin/.test(b.tekst) && b.bronnen.some(r => r.id === bronGmk.id))), '1.27.0: elk rivierduin of elke donk noemt de geomorfologische kaart (B57) als bron');
  ok(dk.every(f => (perGeb.get(f.properties.id) || 0) >= 1), '1.27.0: elk rivierduin of elke donk heeft minstens een uitgewerkte vindplaats (melding of AMK-terrein)');
  // 1.28.0 deel A: gebieden uit AMK-terreinen waarvan de omschrijving zelf een donk, rivierduin of stroomrug noemt
  const subS = (JSON.parse(await readFile(join(ROOT, 'data/classificatie.json'))).subtypes || []).find(x => x.id === 'stroomrug');
  ok(subS && subS.van === 'cat4' && subS.kleur && subS.kort && subS.kleur !== sub.kleur, '1.28.0: subtype stroomrug hoort bij cat4 met een eigen kleur');
  ok(dka.length >= 60 && dka.every(f => f.properties.categorie === 'cat4' && ['rivierduin', 'stroomrug'].includes(f.properties.subtype) && f.properties.registratie === 'voorbeeld' && ['Polygon', 'MultiPolygon'].includes(f.geometry.type)), `1.28.0: ${dka.length} gebieden uit AMK-omschrijvingen (cat4, subtype rivierduin of stroomrug) met het AMK-terrein als vlak`);
  const amkBron = bronnen.find(b => b.titel.startsWith('Archeologische Monumenten Kaart (AMK 2014)'));
  ok(dka.every(f => f.properties.locatie.bronnen.some(r => r.id === amkBron.id) && f.properties.beweringen.some(b => b.auto === 'amk-donken' && b.bronnen.some(r => r.id === amkBron.id && /^AMK-\d+$/.test(r.pagina) && r.citaat && b.tekst.includes(r.citaat)))), '1.28.0: elk AMK-gebied noemt het AMK-terrein met een letterlijk citaat uit de omschrijving (donk, rivierduin of stroomrug)');
  ok(dka.every(f => f.properties.beweringen.filter(b => b.auto === 'amk-donken').every(b => /\b(donk(en|je|jes)?|rivierduin\w*|stroomrug\w*|kreekrug\w*)\b/i.test(b.bronnen[0].citaat))), '1.28.0: elk citaat bevat zelf het woord donk, rivierduin of stroomrug');
  ok(dka.every(f => (perGeb.get(f.properties.id) || 0) >= 1 && f.properties.perioden.length >= 1), '1.28.0: elk AMK-gebied heeft minstens een vindplaats (het AMK-terrein) en een periode');
  const inGebied = nr => gebieden.some(f => ['fase4-donken', 'fase4-donken-amk'].includes(f.properties.import) && JSON.stringify(f.properties.beweringen).includes('AMK-terrein ' + nr + ' ')) || vp.some(v => dk.concat(dka).some(g => g.properties.id === v.properties.gebied_id) && v.properties.naam.includes('AMK-terrein ' + nr + ' '));
  for (const [nr, naam] of [[10506, 'Hardinxveld De Bruin'], [10505, 'Polderweg'], [10485, 'Brandwijk-Kerkhof'], [739, 'Donk van Pelicaan'], [1698, 'Klokbekertocht G76 (Swifterbant)'], [12499, 'Klokbekertocht G71 (Swifterbant)'], [12500, 'Rivierduinengebied Swifterbant'], [786, 'Hazendonk']]) ok(inGebied(nr), `1.28.0: ${naam} (AMK ${nr}) ligt nu in een donk- of rivierduingebied`);
  for (const nr of [1696, 1697, 1699]) ok(!dka.some(f => JSON.stringify(f.properties.beweringen).includes('AMK-terrein ' + nr + ' (RCE')), `1.28.0: Swifterbant AMK ${nr} (oeverwal; "rivierduingebied" is alleen de naam van het beschermingsgebied) is niet als rivierduin opgenomen`);
  ok(dka.every(f => !/vinder|melder|opdrachtgever/i.test(JSON.stringify(f.properties.beweringen) + f.properties.samenvatting)), '1.28.0: geen namen van vinders of melders in de AMK-gebieden');
  ok(!gebieden.some(f => f.properties.import === 'fase4-donken-amk' && gebieden.some(g => g !== f && g.properties.import !== 'fase4-donken-amk' && g.geometry && f.geometry && JSON.stringify(g.geometry) === JSON.stringify(f.geometry))), '1.28.0: geen AMK-gebied is een kopie van een bestaand gebied');
  const dkNamen = dk.map(f => f.properties.naam);
  ok(!dkNamen.some(n => / \d+$/.test(n)) && new Set(gebieden.map(f => f.properties.naam)).size === gebieden.length, '1.27.0: namen van rivierduinen en donken zonder volgnummer, alle namen in de atlas uniek');
  ok(dk.every(f => !/stuifzand/i.test(f.properties.open_vragen.join(' '))), '1.27.0: open vragen van rivierduinen en donken noemen geen stuifzand');
  const dkVp = vp.filter(f => dk.some(g => g.properties.id === f.properties.gebied_id)).map(f => [f.properties.naam, f.properties.opmerking, f.properties.ligging?.tekst].join(' | '));
  ok(dkVp.length > 100 && !dkVp.some(t => /vinder|melder|opdrachtgever/i.test(t)), `1.27.0: ${dkVp.length} vindplaatsen in rivierduinen en donken, zonder namen van vinders of melders`);
  ok(dk.some(f => f.properties.beweringen.some(b => /AMK-terrein 786 /.test(b.tekst))), '1.27.0: Hazendonk (AMK 786) ligt in een donk');
  // 1.29.0: pingoruïnes en beekdalranden (cat4, subtypes pingoruine en beekdalrand)
  const subsW = JSON.parse(await readFile(join(ROOT, 'data/classificatie.json'))).subtypes;
  const sP = subsW.find(x => x.id === 'pingoruine'), sB = subsW.find(x => x.id === 'beekdalrand');
  ok(sP && sB && sP.van === 'cat4' && sB.van === 'cat4' && sP.kleur && sB.kleur && new Set(subsW.map(x => x.kleur)).size === subsW.length, '1.29.0: subtypes pingoruine en beekdalrand horen bij cat4, elk met een eigen kleur');
  ok(wrP.length === 33 && wrB.length === 53, `1.29.0: ${wrP.length} pingoruïnes (verwacht 33) en ${wrB.length} beekdalranden (verwacht 53)`);
  ok(wr.every(f => f.properties.categorie === 'cat4' && f.properties.registratie === 'voorbeeld' && ['Polygon', 'MultiPolygon'].includes(f.geometry.type) && f.properties.locatie.bronnen.some(r => r.id === bronGmk.id)
    && f.properties.beweringen.some(b => b.auto === 'gmk-waterranden' && b.onderwerp === 'geologie' && b.bronnen.some(r => r.id === bronGmk.id))), '1.29.0: elk waterrand-gebied heeft een vlak, de GMK als bron voor ligging en landvorm, registratie voorbeeld');
  ok(wr.every(f => (perGeb.get(f.properties.id) || 0) >= 1 && f.properties.perioden.length >= 1), '1.29.0: elk waterrand-gebied heeft minstens een uitgewerkte vindplaats en een periode');
  ok(wrP.every(f => (perGeb.get(f.properties.id) || 0) >= 2 || f.properties.beweringen.some(b => /AMK-terrein \d+/.test(b.tekst))), '1.29.0: elke pingoruïne heeft steentijdbewijs: minstens 2 meldingen of een AMK-terrein');
  ok(wrB.every(f => (perGeb.get(f.properties.id) || 0) >= 2), '1.29.0: elke beekdalrand heeft minstens twee uitgewerkte vindplaatsen');
  ok(!wr.some(f => / \d+$/.test(f.properties.naam)) && new Set(gebieden.map(f => f.properties.naam)).size === gebieden.length, '1.29.0: namen zonder volgnummer, alle namen in de atlas uniek');
  ok(wr.every(f => !/stuifzand/i.test(f.properties.open_vragen.join(' ')) && !/vinder|melder|opdrachtgever/i.test(JSON.stringify(f.properties.beweringen) + f.properties.samenvatting)), '1.29.0: waterrand-gebieden noemen geen stuifzand in de open vragen en geen namen van vinders of melders');
  // geen overlap met bestaande gebieden (cat1-4, ook subtypes): vlakken delen hooguit een rand
  {
    const vl = JSON.parse(await readFile(join(ROOT, 'data/gebieden-vlakken.json')));
    const ring = g => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).map(p => p[0]);
    const bb = g => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const r of ring(g)) for (const [x, y] of r) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return [a, b, c, d]; };
    const inPoly = (pt, g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).some(p => { const r = p[0]; let bin = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (((r[i][1] > pt[1]) !== (r[j][1] > pt[1])) && (pt[0] < (r[j][0] - r[i][0]) * (pt[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0])) bin = !bin; return bin && !p.slice(1).some(h => { let hb = false; for (let i = 0, j = h.length - 1; i < h.length; j = i++) if (((h[i][1] > pt[1]) !== (h[j][1] > pt[1])) && (pt[0] < (h[j][0] - h[i][0]) * (pt[1] - h[i][1]) / (h[j][1] - h[i][1]) + h[i][0])) hb = !hb; return hb; }); });
    const ander = gebieden.filter(f => f.properties.import !== 'fase4-waterranden' && vl[f.properties.id]).map(f => ({ id: f.properties.id, g: vl[f.properties.id], b: bb(vl[f.properties.id]) }));
    const raak = [];
    for (const f of wr) {
      const g = vl[f.properties.id]; const [a, b, c, d] = bb(g);
      for (const o of ander) {
        if (o.b[0] > c || o.b[2] < a || o.b[1] > d || o.b[3] < b) continue;
        // hoekpunten van het ene gebied strikt in het andere (de gebieden zijn van elkaar afgetrokken, dus geen enkel hoekpunt hoort ver binnen het andere)
        const pts = ring(g).flat(); const n = pts.filter(p => inPoly(p, o.g) && !ring(o.g).flat().some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-4)).length;
        const m = ring(o.g).flat().filter(p => inPoly(p, g) && !pts.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-4)).length;
        if (n + m > 0) raak.push(f.properties.id + '/' + o.id);
      }
    }
    ok(raak.length === 0, `1.29.0: geen waterrand-gebied overlapt een bestaand gebied (cat1-4)${raak.length ? ': ' + raak.slice(0, 6).join(', ') : ''}`);
  }
  // Gertenkamp (bronnen verschillen over ARCHIS 28462): beide bronnen genoteerd, status O
  const gk = gebieden.find(f => f.properties.id === 'GB-0113').properties;
  const verschil = gk.beweringen.find(b => /28462/.test(b.tekst) && /Hallstatt/.test(b.tekst) && /Grafheuvel/i.test(b.tekst));
  ok(verschil && verschil.status === 'O' && verschil.bronnen.length === 2 && /geen fout in de atlas/.test(verschil.onzekerheid), '1.26.0: Gertenkamp: ARCHIS 28462 (grafheuvel, klokbeker) en RAAP 1706 (Hallstatt-C-urnenveld) beide genoteerd, status O');
  ok(/RAAP-notitie 1706/.test(vp.find(f => f.properties.id === 'VP-0129').properties.opmerking), '1.26.0: de vindplaats bij ARCHIS 28462 verwijst naar het verschil met RAAP 1706');
}

{
  // 1.20.0: gegevensbestand van de ARCHIS-laag
  const A = JSON.parse(await readFile(join(ROOT, 'data/archis-steentijd.json')));
  const ids = new Set(gebieden.map(f => +f.properties.id.slice(3)));
  const lens = ['lat', 'lon', 'nr', 'p', 'c', 's', 'g'].map(k => A[k].length);
  ok(A.n >= 28000 && lens.every(l => l === A.n) && A.b.length === A.n, `1.20.0: archis-steentijd.json: ${A.n} meldingen, alle kolommen even lang`);
  ok(A.g.every(g => g === -1 || ids.has(g)) && A.g.filter(g => g >= 0).length > 1000, '1.20.0: elk gebied waarin een melding ligt bestaat in de atlas');
  ok(!/(naam|vinder|melder|toponiem|beschrijving)/i.test(JSON.stringify(Object.keys(A))) && A.bron.A1.licentie === 'CC BY-SA 4.0' && A.bron.A2.licentie === 'CC0 1.0', '1.20.0: geen namen in het bestand; bronnen met licentie (CC BY-SA 4.0, CC0 1.0)');
}

const PROFIELEN = [
  ['iPhone 13', devices['iPhone 13']],
  ['Pixel 7 (Android)', devices['Pixel 7']],
  ['iPad (gen 7)', devices['iPad (gen 7)']],
  ['Desktop 1366', { viewport: { width: 1366, height: 850 } }]
];

const browser = await chromium.launch(process.env.CHROMIUM_PAD ? { executablePath: process.env.CHROMIUM_PAD, args: ['--no-sandbox'] } : {});
for (const [naam, profiel] of PROFIELEN) {
  console.log(`\n— ${naam}`);
  // service worker hier uit: de tests onderscheppen verzoeken (pg.route); de service worker heeft een eigen test
  const ctx = await browser.newContext({ ...profiel, defaultBrowserType: undefined, serviceWorkers: 'block' });
  // externe kaarttegels blokkeren: test moet ook zonder netwerk werken
  await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  const pg = await ctx.newPage();
  const paginaFouten = [];
  pg.on('pageerror', e => paginaFouten.push(e.message));

  const tel = profiel.viewport?.width ?? 1000;
  const isTel = tel <= 800;
  const getekend = async () => Number(await pg.getAttribute('#kaartvlak', 'data-getekend'));
  const scherm = () => pg.getAttribute('.werk', 'data-scherm');
  const actieveTab = () => pg.evaluate(() => [...document.querySelectorAll(getComputedStyle(document.querySelector('.tabbalk')).display !== 'none' ? '.tabbalk a' : '.tabs a')].filter(a => a.getAttribute('aria-current') === 'page').map(a => a.dataset.tab).join(','));
  // 1.19.2: heel Nederland toont groepen; tik zo nodig op groepen tot er losse spelden zijn
  const losseSpelden = async (min = 2) => { for (let i = 0; i < 8 && await pg.locator('#kaartvlak .speld').count() < min; i++) { await pg.locator('#kaartvlak .kgroep-ico').first().evaluate(e => e.click()); await pg.waitForTimeout(900); } };
  const naarHash = async h => { await pg.evaluate(x => { location.hash = x; }, h); await pg.waitForTimeout(150); };

  await pg.goto(BASIS + 'index.html');
  await pg.waitForFunction(() => Number(document.querySelector('#kaartvlak')?.dataset.getekend) > 0, null, { timeout: 10000 });
  const markers = await getekend();
  ok(markers === metLocatie, `kaart toont ${markers} van ${metLocatie} gebieden met locatie`);
  ok(await pg.getAttribute('#kaartvlak', 'data-weergave') === 'stippen', 'uitgezoomd: een stip per gebied');
  ok(await pg.locator('.leaflet-overlay-pane canvas').count() >= 1, 'gebieden getekend op canvas');
  await pg.waitForTimeout(400);
  ok(await pg.locator('#melding').isVisible(), 'melding bij onbereikbare achtergrondkaart');
  const metSpeld = uitgewerkt.filter(f => f.geometry).length;
  {
    // 1.19.2: spelden die elkaar raken zijn één groep met een getal; niets gaat verloren, niets ligt over elkaar
    await pg.waitForFunction(() => document.querySelector('#kaartvlak')?.dataset.vlakken === 'geladen', null, { timeout: 15000 }); // 1.26.0: de vondstrijke zandgebieden (cat4) krijgen hun speld pas als hun vlak binnen is
    await pg.waitForTimeout(400);
    const los = await pg.locator('#kaartvlak .speld').count();
    const groepTotaal = await pg.evaluate(() => [...document.querySelectorAll('#kaartvlak .kgroep')].reduce((s, e) => s + Number(e.textContent), 0));
    ok(await pg.getAttribute('#kaartvlak', 'data-spelden') == metSpeld && los + groepTotaal === metSpeld, `1.19.2: ${los} losse spelden + ${groepTotaal} in groepen = ${metSpeld}`);
    const doosjes = await pg.evaluate(() => [...document.querySelectorAll('#kaartvlak .speld, #kaartvlak .kgroep')].map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom, e.className]; }));
    let over = 0; for (let i = 0; i < doosjes.length; i++) for (let j = i + 1; j < doosjes.length; j++) { const a = doosjes[i], b = doosjes[j]; if (a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]) over++; }
    ok(over === 0, `1.19.2: uitgezoomd liggen ${doosjes.length} spelden en groepen niet over elkaar (${over} overlappingen)`);
    if (await pg.locator('#kaartvlak .kgroep').count() > 0) {
      const g = pg.locator('#kaartvlak .kgroep-ico').first();
      const bx = await g.boundingBox();
      ok(bx.width >= 44 && bx.height >= 44, '1.19.2: groepsspeld is minstens 44 px');
      const n0 = await pg.locator('#kaartvlak .speld').count();
      await g.evaluate(e => e.click());
      await pg.waitForTimeout(1200);
      ok(await pg.locator('#kaartvlak .speld').count() !== n0 || await pg.locator('#kaartvlak .kgroep').count() > 0, '1.19.2: tik op een groep zoomt in');
      await pg.goto(BASIS + 'index.html');
      await pg.waitForFunction(() => Number(document.querySelector('#kaartvlak')?.dataset.getekend) > 0, null, { timeout: 10000 });
    }
    if (isTel) {
      // een gebied dat in een groep zit: kiezen (deeplink) haalt het uit de groep; het blijft los staan
      const uitG = uitgewerkt.filter(f => f.geometry && f.properties.locatie?.gevoelig !== true);
      const zichtbaarNamen = await pg.evaluate(() => [...document.querySelectorAll('#kaartvlak .speld-ico')].map(e => e.title));
      const kandidaat = uitG.find(f => !zichtbaarNamen.includes(f.properties.naam));
      ok(!!kandidaat, '1.19.2: er is een gebied dat in een groep zit');
      if (kandidaat) {
        await pg.evaluate(h => { location.hash = h; }, 'kaart-' + kandidaat.properties.id);
        await pg.waitForTimeout(1500);
        ok(await pg.locator('#kaartvlak .speld.actief').count() === 1, '1.19.2: gekozen gebied staat los en is gemarkeerd');
        ok(await pg.locator('.kaartje').count() > 0 || await pg.locator('[class*=kaartje]').count() > 0, '1.19.2: deeplink toont het kaartje');
        await pg.evaluate(() => { location.hash = 'kaart'; }); await pg.waitForTimeout(300);
        await pg.goto(BASIS + 'index.html');
        await pg.waitForFunction(() => Number(document.querySelector('#kaartvlak')?.dataset.getekend) > 0, null, { timeout: 10000 });
      }
    }
  }
  // 1.21.0: startweergave zoals Detect (centrum [5.1214, 52.0907], zoom 8); een deeplink gaat voor
  {
    await pg.goto(BASIS + 'index.html');
    await pg.waitForFunction(() => Number(document.querySelector('#kaartvlak')?.dataset.getekend) > 0, null, { timeout: 10000 });
    await pg.waitForTimeout(500);
    ok(await pg.getAttribute('#kaartvlak', 'data-zoom') === '8' && await pg.getAttribute('#kaartvlak', 'data-centrum') === '52.0907,5.1214', `1.21.0: start op zoom 8, centrum Utrecht (${await pg.getAttribute('#kaartvlak', 'data-zoom')}; ${await pg.getAttribute('#kaartvlak', 'data-centrum')})`);
    await pg.goto(BASIS + 'index.html#kaart-GB-0100');
    await pg.waitForFunction(() => Number(document.querySelector('#kaartvlak')?.dataset.getekend) > 0, null, { timeout: 10000 });
    await pg.waitForTimeout(2000);
    ok(Number(await pg.getAttribute('#kaartvlak', 'data-zoom')) > 9, `1.21.0: een deeplink wint van de startweergave (zoom ${await pg.getAttribute('#kaartvlak', 'data-zoom')})`);
    await pg.goto(BASIS + 'index.html');
    await pg.waitForFunction(() => Number(document.querySelector('#kaartvlak')?.dataset.getekend) > 0, null, { timeout: 10000 });
    await pg.locator('#heel-nl').evaluate(e => e.click()); await pg.waitForTimeout(1200);
    ok(Number(await pg.getAttribute('#kaartvlak', 'data-zoom')) < 8, `1.21.0: de knop Heel Nederland blijft werken (zoom ${await pg.getAttribute('#kaartvlak', 'data-zoom')})`);
    await pg.goto(BASIS + 'index.html');
    await pg.waitForFunction(() => Number(document.querySelector('#kaartvlak')?.dataset.getekend) > 0, null, { timeout: 10000 });
  }
  ok(await pg.getAttribute('#kaartvlak', 'data-labels') === 'uit', 'uitgezoomd: geen namen op de kaart');
  const zoomKnop = await pg.locator('.leaflet-control-zoom-in').evaluate(e => e.getBoundingClientRect().height);
  ok(zoomKnop >= 44, `kaartknoppen minstens 44 px (${zoomKnop})`);
  ok(await actieveTab() === 'kaart', 'tab Kaart is actief');

  // legenda: dicht, opent met de knop als compact blok, sluit weer
  ok(!(await pg.locator('#legenda').isVisible()), 'legenda staat standaard dicht');
  await pg.click('#legendaknop');
  ok(await pg.locator('#legenda').isVisible(), 'legendaknop opent de legenda');
  await pg.click('#legenda-sluit');
  ok(!(await pg.locator('#legenda').isVisible()), 'legenda sluit met het kruisje');

  if (isTel) {
    // 1.3.0: kaart over het hele scherm, geen onderblad
    ok(await scherm() === 'kaart', 'telefoon: kaart vult het scherm');
    ok(!(await pg.locator('#paneel').isVisible()), 'telefoon: geen paneel over de kaart');
    ok(await pg.locator('#greep').count() === 0, 'onderblad met greep bestaat niet meer');
    ok(!(await pg.locator('.balk').isVisible()) && await pg.locator('.tabbalk').isVisible(), 'telefoon: tabbalk onderin, geen bovenbalk');
    const tabHoogte = await pg.locator('.tabbalk a').first().evaluate(e => e.getBoundingClientRect().height);
    ok(tabHoogte >= 44, `tabbalk-knoppen minstens 44 px (${tabHoogte})`);
    const kaartRect = await pg.locator('#kaartvlak').evaluate(e => e.getBoundingClientRect());
    const tabRect = await pg.locator('.tabbalk').evaluate(e => e.getBoundingClientRect());
    ok(kaartRect.bottom <= tabRect.top + 1 && kaartRect.top <= 1, 'kaart loopt van boven tot de tabbalk, zonder overlap');
    ok(await pg.locator('#zoekbalk').isVisible() && await pg.locator('#kaartfilter').isVisible(), 'zoekbalk en filterknop op de kaart');

    // tik op speld -> vast kaartje -> gebiedspagina -> terug -> kaartje weer
    await losseSpelden();
    await pg.locator('#kaartvlak .speld').first().evaluate(e => e.closest('.leaflet-marker-icon').click()); // spelden kunnen elkaar raken
    await pg.waitForSelector('#kaartje:not([hidden])');
    ok(true, 'tik op speld toont het kaartje');
    ok(/^#kaart-GB-/.test(await pg.evaluate(() => location.hash)), 'kaartje heeft een eigen adres');
    ok(await pg.locator('#kaartvlak .speld.actief').count() === 1, 'gekozen gebied is gemarkeerd op de kaart');
    const kRect = await pg.locator('#kaartje').evaluate(e => e.getBoundingClientRect());
    ok(kRect.bottom <= tabRect.top && kRect.height < 160, `kaartje klein en boven de tabbalk (${Math.round(kRect.height)} px)`);
    const kNaam = (await pg.locator('#kaartje .kaartje-kop b').textContent()).trim();
    await pg.click('#kaartje .kaartje-link');
    await pg.waitForSelector(`#paneel-inhoud h1:has-text("${kNaam}")`);
    ok(await scherm() === 'pagina' && await pg.locator('#paneel').isVisible(), 'gebiedspagina vult het scherm');
    ok(!(await pg.locator('#kaartje').isVisible()), 'kaartje weg op de gebiedspagina');
    ok(await actieveTab() === 'kaart', 'gebied via de kaart: tab Kaart blijft actief');
    await pg.click('.paginakop .terugknop');
    await pg.waitForSelector('#kaartje:not([hidden])');
    ok(await scherm() === 'kaart', 'terugknop gaat terug naar de kaart met het kaartje');
    await pg.click('#kaartje-sluit');
    await pg.waitForTimeout(200);
    ok(!(await pg.locator('#kaartje').isVisible()) && await pg.evaluate(() => location.hash) === '#kaart', 'kruisje sluit het kaartje');
    await losseSpelden();
    await pg.locator('#kaartvlak .speld').nth(1).evaluate(e => e.closest('.leaflet-marker-icon').click()); // spelden kunnen elkaar raken
    await pg.waitForSelector('#kaartje:not([hidden])');
    ok(await pg.locator('#kaartvlak .speld.actief').count() === 1, 'ander gebied gekozen: één speld gemarkeerd');
    await pg.waitForTimeout(900); // de kaart schuift na een keuze nog even mee; pas daarna lege punten zoeken
    // punten op de kaart zelf (canvas of kaartvlak); ligt er toch een gebied onder (bij sterk inzoomen vult een vlak het beeld), dan kiest die tik dat gebied en proberen we het volgende punt
    const leeg = await pg.evaluate(() => { const r = []; for (let y = 200; y < 560; y += 10) for (let x = 20; x < 340; x += 10) { const e = document.elementFromPoint(x, y); if (e?.tagName === 'CANVAS' || e?.classList.contains('leaflet-container')) r.push([x, y]); } return r; });
    let dicht = false;
    for (let k = 0; k < Math.min(leeg.length, 30) && !dicht; k++) { await pg.mouse.click(...leeg[Math.floor(k * leeg.length / Math.min(leeg.length, 30))]); await pg.waitForTimeout(300); dicht = !(await pg.locator('#kaartje').isVisible()); }
    ok(dicht, 'tik op de kaart sluit het kaartje');

    // tabbalk wisselt schermen
    await pg.click('.tabbalk a[data-tab="gebieden"]');
    await pg.waitForSelector('#lijstpagina[data-modus="lijst"]');
    ok(await scherm() === 'pagina' && await actieveTab() === 'gebieden', 'tab Gebieden: volledige pagina');
    ok(await pg.locator('#lijstpagina .kaartje').count() === uitgewerkt.length, `gebiedenlijst toont ${uitgewerkt.length} uitgewerkte gebieden bovenaan`);
    ok(!/Steentijd, niet nader gedateerd/.test(await pg.locator('#lijstpagina .kaartjes').textContent()), 'korte periodenaam op de kaartjes');
    await pg.click('details.groep[data-groep="cat1"] summary');
    await pg.waitForTimeout(150);
    ok(await pg.locator('details.groep[data-groep="cat1"] .item').count() > 50, 'groep actieve stuifzanden klapt open met de lijst');
    const eerste = (await pg.locator('#lijstpagina .kaartje b').first().textContent()).trim();
    await pg.click('#lijstpagina .kaartje >> nth=0');
    await pg.waitForSelector(`#paneel-inhoud h1:has-text("${eerste}")`);
    ok(await actieveTab() === 'gebieden', 'gebied via de lijst: tab Gebieden blijft actief');
    ok((await pg.locator('.terugknop').textContent()).includes('Gebieden'), 'terugknop noemt Gebieden');
    await pg.goBack();
    await pg.waitForSelector('#lijstpagina[data-modus="lijst"]');
    ok(true, 'browser-terug gaat naar de gebiedenlijst');
    await pg.goForward();
    await pg.waitForSelector(`#paneel-inhoud h1:has-text("${eerste}")`);
    // Op de kaart -> kaart-tab, ingezoomd, kaartje
    await pg.click('#opkaart');
    await pg.waitForSelector('#kaartje:not([hidden])');
    ok(await scherm() === 'kaart' && await actieveTab() === 'kaart', '"Op de kaart" gaat naar de kaart');
    const labelsAan = await pg.waitForFunction(() => document.querySelector('#kaartvlak').dataset.labels === 'aan', null, { timeout: 6000 }).then(() => true, () => false);
    ok(labelsAan, '"Op de kaart" zoomt in op het gebied');
    for (const t of ['bronnen', 'over', 'kaart']) {
      await pg.click(`.tabbalk a[data-tab="${t}"]`); await pg.waitForTimeout(150);
      ok(await actieveTab() === t && await scherm() === (t === 'kaart' ? 'kaart' : 'pagina'), `tab ${t} wisselt het scherm`);
    }

    // zoeken: volledige lijstpagina
    await pg.click('#zoekbalk');
    await pg.waitForSelector('#lijstpagina[data-modus="zoek"]');
    ok(await scherm() === 'pagina', 'zoeken opent een volledige pagina');
    await pg.fill('#zoek', 'kwintel');
    await pg.waitForTimeout(400);
    ok(await pg.locator('#resultaat .lijst .item').count() === 1, 'zoeken op "kwintel" geeft 1 gebied');
    ok(await getekend() === metLocatie, 'zoeken filtert de kaart niet');
    await pg.click('.paginakop .terugknop');
    await pg.waitForTimeout(200);
    ok(await scherm() === 'kaart', 'terug uit zoeken: weer de kaart');

    // kaartlagen-pagina
    await pg.click('#lagenknop');
    await pg.waitForSelector('#lagenpagina');
    ok(await scherm() === 'pagina', 'kaartlagen: volledige pagina');
    await pg.click('#klaar'); await pg.waitForTimeout(200);
    ok(await scherm() === 'kaart', 'kaartlagen sluiten: terug naar de kaart');
  } else {
    // desktop/iPad: zijpaneel naast de kaart, geen tabbalk
    ok(!(await pg.locator('.tabbalk').isVisible()) && await pg.locator('.balk').isVisible(), 'desktop: bovenbalk, geen tabbalk');
    const pRect = await pg.locator('#paneel').evaluate(e => e.getBoundingClientRect());
    const kRect = await pg.locator('#kaartvlak').evaluate(e => e.getBoundingClientRect());
    ok(pRect.right <= kRect.left + 1, 'desktop: paneel naast de kaart, niet erover');
    ok(await pg.locator('#lijstpagina .kaartje').count() === uitgewerkt.length, `zijpaneel toont ${uitgewerkt.length} uitgewerkte gebieden`);
    const eerste = (await pg.locator('#lijstpagina .kaartje b').first().textContent()).trim();
    await pg.click('#lijstpagina .kaartje >> nth=0');
    await pg.waitForSelector(`#paneel-inhoud h1:has-text("${eerste}")`);
    const labelsAan = await pg.waitForFunction(() => document.querySelector('#kaartvlak').dataset.labels === 'aan', null, { timeout: 6000 }).then(() => true, () => false);
    ok(labelsAan, 'desktop: gebied openen zoomt de kaart in');
    await pg.click('.paginakop .terugknop');
    await pg.waitForSelector('#lijstpagina');
    ok(true, 'terugknop gaat naar het startpaneel');
    await losseSpelden();
    await pg.locator('#kaartvlak .speld').first().evaluate(e => e.closest('.leaflet-marker-icon').click()); // spelden kunnen elkaar raken
    await pg.waitForSelector('#paneel-inhoud .paginakop');
    ok(/^#gebied-/.test(await pg.evaluate(() => location.hash)), 'desktop: speld opent de gebiedspagina in het paneel');
    await naarHash('kaart');
  }

  // filterpagina (vanaf de kaart; op desktop vanuit het zijpaneel)
  await naarHash(isTel ? 'kaart' : 'gebieden');
  await pg.click(isTel ? '#kaartfilter' : '#filterknop');
  await pg.waitForSelector('#flt');
  if (isTel) ok(await scherm() === 'pagina', 'filters: volledige pagina');
  await pg.click('[data-cat="dogger"]');
  const naFilter = await getekend();
  const dogger = gebieden.filter(f => f.geometry && f.properties.categorie === 'dogger').length;
  ok(naFilter === metLocatie - dogger, `categorie Doggerland uitzetten verbergt ${dogger} gebieden`);
  ok(/Toon \d\.\d{3} gebieden/.test(await pg.locator('#klaar').textContent()), 'knop toont het aantal gebieden');
  if (isTel) {
    const klein2 = await pg.evaluate(() => [...document.querySelectorAll('#flt button, #flt select, #flt a.knop')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 40).length);
    ok(klein2 === 0, 'filterpagina: alle knoppen minstens 40 px');
    const overloop2 = await pg.evaluate(() => { const el = document.querySelector('#paneel-inhoud'); return el.scrollWidth - el.clientWidth; });
    ok(overloop2 <= 1, `filterpagina zonder horizontale overloop (${overloop2}px)`);
  }
  await pg.click('#klaar');
  await pg.waitForFunction(() => location.hash !== '#filters');
  await pg.waitForTimeout(150);
  if (isTel) ok(await scherm() === 'kaart', '"Toon … gebieden" gaat terug naar de kaart');
  const telTekst = await pg.locator('[data-filtertel]:visible').first().textContent();
  ok(telTekst === '1', 'filterknop telt 1 actief filter');
  await pg.reload(); await pg.waitForFunction(() => Number(document.querySelector('#kaartvlak')?.dataset.getekend) > 0);
  ok(await getekend() === metLocatie - dogger, 'filter blijft na herladen bewaard');
  await naarHash('gebieden');
  await pg.click('#wis');
  ok(await getekend() === metLocatie, '"Filters wissen" werkt');

  // 1.7.0: vindplaatsen als eigen punten (ligging uit de bron)
  {
    const vpAantal = async () => Number(await pg.getAttribute('#kaartvlak', 'data-vindplaatsen'));
    await pg.goto(BASIS + 'index.html');
    await pg.waitForFunction(() => Number(document.querySelector('#kaartvlak')?.dataset.getekend) > 0);
    ok(await vpAantal() === 0, 'uitgezoomd: geen losse vindplaatsen op de kaart');
    await naarHash('kaart-VP-0012');
    await pg.waitForTimeout(900);
    const n = await vpAantal();
    ok(n > 10, `vindplaats gekozen: punten in beeld (${n})`);
    ok(await pg.locator('.vp-sym.actief').count() === 1, 'gekozen vindplaats is gemarkeerd');
    ok(await pg.locator('path.vp-cirkel').count() === 1, 'onzekere ligging (ca. 100 m): één cirkel bij de gekozen vindplaats');
    if (isTel) {
      await pg.waitForSelector('#kaartje:not([hidden]) .vp-kaartje');
      const kt = await pg.locator('#kaartje').textContent();
      ok(/Kootwijk 2/.test(kt) && /ca\. 100 m/.test(kt) && /B-056/.test(kt), 'kaartje van een vindplaats: naam, nauwkeurigheid en bron');
      await pg.click('#kaartje .vp-ligging a.bref');
      await pg.waitForSelector('#paneel-inhoud .bronpagina');
      ok(/^#bron-B-056/.test(await pg.evaluate(() => location.hash)), 'bron in het kaartje opent de bronpagina');
      await pg.goBack(); await pg.waitForTimeout(300);
    } else {
      await pg.waitForSelector('#vp-VP-0012.focus');
      ok(true, 'desktop: vindplaats gemarkeerd op de gebiedspagina');
    }
    // tik op een punt op de kaart
    await pg.locator('.vp-ico').nth(2).evaluate(e => e.click());
    await pg.waitForTimeout(300);
    ok(/^#kaart-VP-/.test(await pg.evaluate(() => location.hash)), 'tik op een vindplaats op de kaart kiest die vindplaats');
    // 1.21.0: onzichtbare tikzone van minstens 44 px (de stip blijft klein); bij overlappende zones wint het dichtstbijzijnde punt
    {
      await naarHash('kaart-GB-0477'); await pg.waitForTimeout(3000);
      const kvb = await pg.locator('#kaartvlak').boundingBox();
      const ico = await pg.evaluate(() => [...document.querySelectorAll('.vp-ico')].map(e => { const r = e.getBoundingClientRect(), s = e.querySelector('.vp-sym').getBoundingClientRect(); return { id: e.querySelector('.vp-sym').dataset.vp, x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, sw: s.width }; }));
      ok(ico.length > 20 && ico.every(i => i.w >= 44 && i.h >= 44) && ico.every(i => i.sw <= 14), `1.21.0: vindplaats-tikzone ${ico[0]?.w} x ${ico[0]?.h} px, stip ${ico[0]?.sw} px`);
      const binnen = i => i.x > kvb.x + 90 && i.x < kvb.x + kvb.width - 90 && i.y > kvb.y + 130 && i.y < kvb.y + kvb.height - 170;
      let paar = null;
      for (const a of ico.filter(binnen)) { for (const b of ico.filter(binnen)) { const d = Math.hypot(a.x - b.x, a.y - b.y); if (a.id !== b.id && d > 8 && d < 30) { paar = [a, b]; break; } } if (paar) break; }
      ok(!!paar, '1.21.0: er zijn twee vindplaatsen waarvan de tikzones over elkaar liggen');
      if (paar) for (const [x, y] of [[paar[0], paar[1]], [paar[1], paar[0]]]) {
        await pg.mouse.click(x.x, x.y); await pg.waitForTimeout(400);
        const h = await pg.evaluate(() => location.hash);
        ok(h.startsWith('#kaart-' + x.id), `1.21.0: tik op ${x.id} kiest ${x.id}, ook als de zone van ${y.id} eroverheen ligt (${h})`);
        await naarHash('kaart-GB-0477'); await pg.waitForTimeout(1500);
      }
    }
    // knop "Op de kaart" bij een vindplaats op de gebiedspagina
    await pg.goto(BASIS + 'index.html#gebied-GB-0002');
    await pg.waitForSelector('#vp-VP-0014 .opkaart-vp');
    ok(await pg.locator('.vindplaats').count() >= 5 && await pg.locator('.vindplaats .badge.nauwk').count() >= 5, 'gebiedspagina: vindplaatsen met nauwkeurigheid');
    await pg.click('#vp-VP-0014 .opkaart-vp');
    await pg.waitForFunction(() => location.hash === '#kaart-VP-0014');
    await pg.waitForTimeout(1200);
    ok(await vpAantal() > 0 && (await pg.locator('.vp-sym.mee').count()) === 8 && (await pg.locator('path.vp-cirkel').count()) === 0, 'knop "Op de kaart" zoomt naar de punten van die vindplaats (8 ARCHIS-punten, nog geen cirkel)');
    // filter werkt op de punten: alleen Neolithicum -> minder punten
    const voor = await vpAantal();
    await naarHash('filters'); await pg.waitForSelector('#flt');
    await pg.click('[data-per="neo"]');
    await naarHash('kaart-VP-0014'); await pg.waitForTimeout(400);
    const neo = await vpAantal();
    ok(neo > 0 && neo < voor, `filter Neolithicum geldt ook voor de punten (${voor} → ${neo})`);
    await naarHash('gebieden'); await pg.click('#wis');
    // laag uit verbergt de punten, laag aan toont ze weer
    await naarHash('lagen'); await pg.waitForSelector('#vp');
    await pg.uncheck('#vp');
    ok(await vpAantal() === 0, 'laag Vindplaatsen uit verbergt de punten');
    await pg.check('#vp');
    ok(await vpAantal() > 0, 'laag Vindplaatsen aan toont ze weer');
    await naarHash('gebieden'); // de volgende test verwacht Gebieden als vorig scherm
    // 1.19.3: één cirkel, rustige symbolen, punt boven het kaartje
    {
      const vpAl = JSON.parse(await readFile(join(ROOT, 'data/vindplaatsen.geojson'))).features;
      const multi = vpAl.find(x => x.geometry?.type === 'MultiPoint' && x.geometry.coordinates.length >= 4 && x.properties.ligging?.bronnen?.length && !x.properties.gevoelig);
      const np = multi.geometry.coordinates.length;
      await pg.goto(BASIS + 'index.html#kaart-' + multi.properties.id);
      await pg.waitForFunction(() => Number(document.querySelector('#kaartvlak')?.dataset.vindplaatsen) > 0, null, { timeout: 10000 });
      await pg.waitForTimeout(900);
      ok(await pg.locator('path.vp-cirkel').count() === 0 && await pg.locator('.vp-sym.mee').count() === np, `1.19.3: MultiPoint zonder gekozen deelpunt: ${np} punten, geen cirkel`);
      await pg.locator('.vp-sym.mee').nth(1).evaluate(e => e.parentElement.click());
      await pg.waitForTimeout(800);
      ok(/^#kaart-VP-\d+_\d+$/.test(await pg.evaluate(() => location.hash)), '1.19.3: tik op een deelpunt kiest dat punt (adres met _n)');
      ok(await pg.locator('path.vp-cirkel').count() === 1 && await pg.locator('.vp-sym.actief').count() === 1 && await pg.locator('.vp-sym.mee').count() === np - 1, `1.19.3: één cirkel en één gekozen punt; de andere ${np - 1} lichten zacht mee`);
      await pg.locator('.vp-sym.mee').nth(2).evaluate(e => e.parentElement.click()); await pg.waitForTimeout(800);
      ok(await pg.locator('path.vp-cirkel').count() === 1, '1.19.3: na een ander deelpunt nog steeds één cirkel');
      const stijl = await pg.evaluate(() => { const g = el => { const c = getComputedStyle(el); return { w: parseFloat(c.width), b: parseFloat(c.borderTopWidth), bg: c.backgroundColor, r: c.borderTopLeftRadius, t: c.transform }; }; return { gewoon: g(document.querySelector('.vp-sym.mee')), actief: g(document.querySelector('.vp-sym.actief')), cirkel: (c => ({ dash: c.strokeDasharray, w: parseFloat(c.strokeWidth) }))(getComputedStyle(document.querySelector('path.vp-cirkel'))) }; });
      ok(stijl.gewoon.w <= 10 && stijl.gewoon.b <= 1.5 && stijl.actief.w <= 13 && stijl.gewoon.r === '50%' && stijl.actief.r === '50%' && stijl.gewoon.t === 'none', `1.19.3: kleine zachte symbolen (${stijl.gewoon.w}px, rand ${stijl.gewoon.b}px; gekozen ${stijl.actief.w}px)`);
      ok(stijl.cirkel.dash === 'none' && stijl.cirkel.w <= 1.2, '1.19.3: cirkel zonder gestippelde lijn en met dunne rand');
      if (isTel) {
        const bb = async sel => pg.locator(sel).first().boundingBox();
        await pg.waitForSelector('#kaartje:not([hidden]) .vp-kaartje');
        ok(/ARCHIS|\w/.test(await pg.locator('#kaartje .kaartje-kop').textContent()), '1.19.3: kaartje toont de naam van het aangetikte punt');
        const k = await bb('#kaartje'), p = await bb('.vp-sym.actief'), c = await bb('path.vp-cirkel'), zk = await bb('.kaartzoek');
        ok(p.y + p.height <= k.y - 4 && c.y + c.height <= k.y + 2, `1.19.3: aangetikt punt en cirkel staan boven het kaartje (punt ${Math.round(p.y + p.height)}, cirkel ${Math.round(c.y + c.height)}, kaartje ${Math.round(k.y)})`);
        ok(p.y >= zk.y + zk.height, '1.19.3: en niet onder de zoekbalk');
        // tik op een gebied (speld): ook die staat boven het kaartje
        await pg.goto(BASIS + 'index.html#kaart');
        await pg.waitForFunction(() => Number(document.querySelector('#kaartvlak')?.dataset.getekend) > 0);
        await naarHash('kaart-GB-0002'); await pg.waitForTimeout(1200);
        const k2 = await bb('#kaartje'), sp = await bb('.speld.actief');
        ok(!sp || sp.y + sp.height <= k2.y, '1.19.3: gekozen gebied staat boven het kaartje');
      }
      await pg.goto(BASIS + 'index.html'); await pg.waitForFunction(() => Number(document.querySelector('#kaartvlak')?.dataset.getekend) > 0); await naarHash('gebieden');
    }
  }


  // 1.20.0 / 1.23.0: kaartlaag ARCHIS steentijd (heel Nederland): sinds 1.23.0 standaard aan, maar pas na het eerste beeld; uitzetten wordt onthouden
  {
    const archisAanvragen = () => pg.evaluate(() => performance.getEntriesByType('resource').filter(r => /archis/.test(r.name)).length);
    const kv = n => pg.getAttribute('#kaartvlak', 'data-' + n);
    await pg.addInitScript(() => { const mo = new MutationObserver(() => { if (document.querySelector('#kaartvlak .speld, #kaartvlak .kgroep')) { window.__eersteSpeld = performance.now(); mo.disconnect(); } }); mo.observe(document, { childList: true, subtree: true }); });
    await pg.goto(BASIS + 'index.html');
    await pg.waitForFunction(() => Number(document.querySelector('#kaartvlak')?.dataset.getekend) > 0, null, { timeout: 10000 });
    await pg.waitForFunction(() => Number(document.querySelector('#kaartvlak')?.dataset.archis) > 0, null, { timeout: 20000 });
    const tijden = await pg.evaluate(() => ({ speld: window.__eersteSpeld, aanvraag: Math.min(...performance.getEntriesByType('resource').filter(r => /archis-steentijd/.test(r.name)).map(r => r.startTime)) }));
    ok(tijden.speld > 0 && tijden.aanvraag >= tijden.speld - 25, `1.24.0: de ARCHIS-laag wordt niet vóór de spelden opgehaald (spelden ${Math.round(tijden.speld)} ms, aanvraag ${Math.round(tijden.aanvraag)} ms)`);
    ok(tijden.aanvraag - tijden.speld < 1000, `1.24.0: en wel direct daarna (${Math.round(tijden.aanvraag - tijden.speld)} ms later)`);
    ok(await pg.locator('.archis-canvas').count() > 0, '1.23.0: daarna staat de ARCHIS-laag vanzelf aan (standaard aan, op de achtergrond geladen)');
    const cdp = (isTel && naam === 'iPhone 13') ? await ctx.newCDPSession(pg) : null;
    const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); return (await cdp.send('Runtime.getHeapUsage')).usedSize; };
    await naarHash('lagen'); await pg.waitForSelector('#archis');
    ok((await pg.locator('#archis').isChecked()) && /ARCHIS 1 .*ARCHIS 2|ARCHIS 1 \(2002\)/.test(await pg.locator('#lagenpagina').textContent()), '1.23.0: Kaartlagen toont de laag, aan, met uitleg over de bronnen');
    await pg.waitForFunction(() => Number(document.querySelector('#kaartvlak')?.dataset.archis) > 0, null, { timeout: 15000 });
    await naarHash('kaart'); await pg.waitForTimeout(500);
    ok(await archisAanvragen() === 2, `1.23.0: de laag haalt alleen code en gegevens op (${await archisAanvragen()} aanvragen)`);
    ok(await kv('archis-modus') === 'groepen' && Number(await kv('archis')) > 10 && Number(await kv('archis')) < 400, `1.20.0: heel Nederland: ${await kv('archis')} groepen met teller, geen losse punten`);
    // tik op een groep: de kaart zoomt in
    const [gx, gy] = (await kv('archis-voorbeeld')).split(',').map(Number);
    ok(!isNaN(gx), '1.20.0: er staat een groep in beeld');
    const wijzig = await pg.evaluate(() => document.querySelector('#kaartvlak .leaflet-tile-pane')?.style.transform);
    const kaartBox = await pg.locator('#kaartvlak').boundingBox();
    await pg.mouse.click(kaartBox.x + gx, kaartBox.y + gy);
    await pg.waitForTimeout(1200);
    ok(Number(await kv('archis')) > 0, '1.20.0: na tik op een groep opnieuw getekend');
    // losse punten bij Harskampsche Zand: tik op een punt -> kaartje (telefoon) of venster (desktop)
    await pg.goto(BASIS + 'index.html#kaart-GB-0100');
    await pg.waitForFunction(() => Number(document.querySelector('#kaartvlak')?.dataset.getekend) > 0, null, { timeout: 10000 });
    await naarHash('lagen'); await pg.waitForSelector('#archis'); await pg.check('#archis');
    await naarHash('kaart-GB-0100'); await pg.waitForTimeout(3000);
    const naarPunten = async () => { await pg.evaluate(() => { const k = window.__kaart; k.setZoom(Math.max(k.getZoom(), 12), { animate: false }); }); await pg.waitForTimeout(1500); }; // 1.29.1: losse punten vanaf zoom 12
    await naarPunten();
    ok(await kv('archis-modus') === 'punten' && Number(await kv('archis')) > 100, `1.20.0: ingezoomd: ${await kv('archis')} losse punten`);
    const voor = Number(await kv('archis'));
    const [px_, py_] = (await kv('archis-voorbeeld')).split(',').map(Number);
    const kb = await pg.locator('#kaartvlak').boundingBox();
    const opKaartje = () => isTel ? pg.locator('#kaartje[data-archis]').count() : pg.locator('.archis-popup').count();
    for (const [dx, dy] of [[0, 0], [9, 0], [-9, 0], [0, 9], [0, -9], [14, 14], [-14, -14]]) { await pg.mouse.click(kb.x + px_ + dx, kb.y + py_ + dy); await pg.waitForTimeout(500); if (await opKaartje()) break; } // een speld of vindplaats ernaast kan de tik opvangen
    const kaartje = isTel ? await pg.locator('#kaartje[data-archis]').textContent().catch(() => '') : await pg.locator('.archis-popup').textContent().catch(() => '');
    ok(/ARCHIS-melding \d+/.test(kaartje) && /ARCHIS [12]/.test(kaartje) && /CC0|CC BY-SA/.test(kaartje) && /Ligging ca\. 100 m/.test(kaartje), `1.20.0: tik op een punt: kaartje met meldingnummer, bron en licentie (${kaartje.replace(/\s+/g, ' ').slice(0, 90)})`);
    ok(!/(vinder|melder|toponiem)/i.test(kaartje), '1.20.0: geen namen van vinders of melders in het kaartje');
    if (isTel) {
      const kk = await pg.locator('#kaartje').boundingBox();
      ok(kk && kk.y + kk.height <= pg.viewportSize().height + 2, '1.20.0: kaartje past op het scherm');
    }
    // 1.21.0: tikzone 44 px: ook een tik op 21 px van het punt telt (de stip zelf blijft klein)
    {
      await naarHash('kaart-GB-0100'); await pg.waitForTimeout(1500); await naarPunten();
      const [qx, qy] = (await kv('archis-voorbeeld')).split(',').map(Number);
      let geraakt = false;
      for (const [dx, dy] of [[21, 0], [-21, 0], [0, 21], [0, -21]]) {
        await pg.mouse.click(kb.x + qx + dx, kb.y + qy + dy); await pg.waitForTimeout(500);
        if (await opKaartje()) { geraakt = true; break; }
      }
      ok(geraakt, '1.21.0: tik op ca. 21 px van een ARCHIS-punt kiest dat punt (tikzone 44 px)');
    }
    // filter periode: minder punten
    await naarHash('filters'); await pg.waitForSelector('#flt'); await pg.click('[data-per="meso"]');
    await naarHash('kaart-GB-0100'); await pg.waitForTimeout(800); await naarPunten();
    const meso = Number(await kv('archis'));
    ok(meso > 0 && meso < voor, `1.20.0: filter Mesolithicum geldt ook voor deze laag (${voor} → ${meso})`);
    await naarHash('gebieden'); await pg.click('#wis');
    // uit: alles weg en geheugen vrij
    await naarHash('lagen'); await pg.waitForSelector('#archis'); await pg.uncheck('#archis');
    await naarHash('kaart'); await pg.waitForTimeout(500);
    ok(await pg.locator('.archis-canvas').count() === 0 && Number(await kv('archis')) === 0 && await pg.locator('.archis-popup').count() === 0 && await pg.locator('#kaartje[data-archis]').count() === 0, '1.20.0: laag uit: canvas, punten en kaartje weg');
    if (cdp) { // gegevens zijn echt losgelaten: na een GC bestaat het object niet meer (ArrayBuffers tellen niet mee in de JS-heap, daarom een WeakRef)
      let weg = false; for (let i = 0; i < 4 && !weg; i++) { await heap(); weg = await pg.evaluate(() => window.__archisWeak.deref() === undefined); await pg.waitForTimeout(200); }
      ok(weg, '1.20.0: geheugen komt vrij bij uitzetten (gegevens na uitzetten door de GC opgeruimd)'); }
    // 1.23.0: een bewuste keuze (uitgezet) wordt onthouden: na herladen blijft de laag uit en komen er geen aanvragen
    ok(await pg.evaluate(() => JSON.parse(localStorage.getItem('steentijdatlas.filters.v1') || '{}').archis === false), '1.23.0: uitzetten wordt bewaard (F.archis = false)');
    await pg.goto(BASIS + 'index.html'); await pg.waitForFunction(() => Number(document.querySelector('#kaartvlak')?.dataset.getekend) > 0, null, { timeout: 10000 });
    await pg.waitForFunction(() => document.querySelector('#kaartvlak')?.dataset.details === 'geladen', null, { timeout: 15000 }); await pg.waitForTimeout(2500);
    ok(await archisAanvragen() === 0 && await pg.locator('.archis-canvas').count() === 0, '1.23.0: na herladen blijft de uitgezette ARCHIS-laag uit (0 aanvragen)');
    await naarHash('lagen'); await pg.waitForSelector('#archis');
    ok(!(await pg.locator('#archis').isChecked()), '1.23.0: Kaartlagen toont de laag uit na een bewuste keuze');
    await naarHash('gebieden'); // de volgende test verwacht Gebieden als vorig scherm
  }

  // 1.29.1: rustige, leesbare kaart: geen overlappende namen, niets buiten beeld, ARCHIS niet dubbel binnen een uitgewerkt gebied
  if (naam === 'iPhone 13') {
    await pg.goto(BASIS + 'index.html#lagen'); await pg.waitForSelector('#archis'); if (!(await pg.locator('#archis').isChecked())) await pg.check('#archis'); // de vorige test zette de laag uit
    await naarHash('kaart');
    await pg.waitForFunction(() => Number(document.querySelector('#kaartvlak')?.dataset.getekend) > 0 && Number(document.querySelector('#kaartvlak')?.dataset.archis) > 0, null, { timeout: 20000 });
    await pg.waitForFunction(() => document.querySelector('#kaartvlak')?.dataset.details === 'geladen', null, { timeout: 15000 });
    const meet = () => pg.evaluate(() => {
      const kv = document.getElementById('kaartvlak'), vak = kv.getBoundingClientRect();
      const zicht = e => getComputedStyle(e).display !== 'none';
      const lab = [...kv.querySelectorAll('.speld-naam')].filter(zicht).map(e => { const r = e.getBoundingClientRect(); return { t: e.textContent, l: r.left, r: r.right, t0: r.top, b: r.bottom }; })
        .filter(r => r.r > vak.left && r.l < vak.right && r.b > vak.top && r.t0 < vak.bottom);
      let overlap = 0; for (let i = 0; i < lab.length; i++) for (let j = i + 1; j < lab.length; j++) { const a = lab[i], c = lab[j]; if (a.l < c.r && c.l < a.r && a.t0 < c.b && c.t0 < a.b) overlap++; }
      const buiten = lab.filter(r => r.l < vak.left || r.r > vak.right || r.t0 < vak.top || r.b > vak.bottom).length;
      const knoppen = [...document.querySelectorAll('#kaartvlak .leaflet-control, .kaartzoek')].map(e => e.getBoundingClientRect()).filter(r => r.width);
      const opKnop = lab.filter(a => knoppen.some(c => a.l < c.right && c.left < a.r && a.t0 < c.bottom && c.top < a.b)).length;
      const kgroepen = [...kv.querySelectorAll('.kgroep')].map(e => e.getBoundingClientRect());
      const opGroep = lab.filter(a => kgroepen.some(c => a.l < c.right && c.left < a.r && a.t0 < c.bottom && c.top < a.b)).length;
      let hoogsteVulling = 0, laagsteVulling = 1;
      window.__kaart.eachLayer(l => { if (l instanceof L.Polygon && l.options.fillOpacity != null && l.options.weight < 3 && l.options.color !== '#8b928d') { hoogsteVulling = Math.max(hoogsteVulling, l.options.fillOpacity); laagsteVulling = Math.min(laagsteVulling, l.options.fillOpacity); } });
      return { n: lab.length, overlap, buiten, opKnop, opGroep, vp: +kv.dataset.vindplaatsen, archis: +kv.dataset.archis, dubbel: +kv.dataset.archisDubbel, modus: kv.dataset.archisModus, hoogsteVulling };
    });
    const zet = async (ll, z) => { await pg.evaluate(([ll, z]) => { window.__kaart.setView(ll, z, { animate: false }); }, [ll, z]); await pg.waitForTimeout(1800); };
    for (const [plek, ll] of [['Eext', [53.005, 6.69]], ['Kootwijk', [52.19, 5.78]]]) for (const z of [10, 12, 14]) {
      await zet(ll, z); const m = await meet();
      ok(m.overlap === 0 && m.buiten === 0 && m.opKnop === 0 && m.opGroep === 0, `1.29.1: ${plek} zoom ${z}: ${m.n} namen, geen overlap (${m.overlap}), niets buiten beeld (${m.buiten}), niet onder knoppen (${m.opKnop}) of groepen (${m.opGroep})`);
      if (z < 13) ok(m.vp === 0, `1.29.1: ${plek} zoom ${z}: nog geen vindplaats-stippen (${m.vp}) zonder gekozen gebied`);
      if (z === 14) ok(m.vp > 0 && m.dubbel > 0 && m.dubbel <= m.vp, `1.29.1: ${plek} zoom 14: ${m.vp} vindplaats-stippen en ${m.dubbel} ARCHIS-meldingen daarvan niet dubbel getekend`);
      if (z === 12) ok(m.modus === 'punten' && m.dubbel === 0, `1.29.1: ${plek} zoom 12: losse ARCHIS-punten (${m.archis}), niets dubbel zolang de vindplaats-stippen niet getekend zijn`);
      if (z === 10) ok(m.modus === 'groepen', `1.29.1: ${plek} zoom 10: ARCHIS in groepen, geen stippenwolk (${m.archis} groepen)`);
      if (z === 12) { const r12 = m.hoogsteVulling; await zet(ll, 14); ok(r12 < (await meet()).hoogsteVulling, `1.29.1: ${plek}: gebiedsvlakken zijn bij zoom 12 lichter dan bij zoom 14 (${r12})`); }
    }
    // het gekozen gebied heeft altijd zijn naam, ook een klein gebied (en elders in beeld blijft het rustig)
    const klein = gebieden.filter(f => f.properties.registratie !== 'afgeleid' && f.geometry && f.geometry.type !== 'Point').sort((a, b) => JSON.stringify(a.geometry).length - JSON.stringify(b.geometry).length)[0];
    await pg.goto(BASIS + 'index.html#kaart-' + klein.properties.id);
    await pg.waitForFunction(() => Number(document.querySelector('#kaartvlak')?.dataset.getekend) > 0, null, { timeout: 15000 }); await pg.waitForTimeout(3000);
    const gekozen = await pg.evaluate(() => { const e = document.querySelector('#kaartvlak .speld.actief')?.parentElement; const n = e?.querySelector('.speld-naam'); return e && n ? { zicht: getComputedStyle(n).display !== 'none', tekst: n.textContent } : null; });
    ok(gekozen && gekozen.zicht, `1.29.1: het gekozen gebied (${klein.properties.naam}) heeft altijd zijn naam (${gekozen?.tekst})`);
    const m2 = await meet(); ok(m2.overlap === 0 && m2.buiten === 0, `1.29.1: ook met een gekozen gebied geen overlappende namen (${m2.overlap}) of namen buiten beeld (${m2.buiten})`);
    ok(m2.vp > 0, `1.29.1: het gekozen gebied toont zijn vindplaatsen meteen (${m2.vp})`);
    await naarHash('gebieden'); // de volgende test verwacht Gebieden als vorig scherm
  }

  // fase 2: afgeleid stuifzandgebied met echte begrenzing (deeplink)
  await pg.goto(BASIS + 'index.html#gebied-GB-0158');
  await pg.waitForSelector('#paneel-inhoud h1');
  ok(await pg.locator('.badge:has-text("Afgeleid uit landelijke kaarten")').count() === 1, 'afgeleid gebied gemarkeerd');
  ok(/ha stuifzand/.test(await pg.locator('.feiten').textContent()), 'oppervlakte getoond');
  const vlakOk = await pg.waitForFunction(() => document.querySelector('#kaartvlak').dataset.selectie === 'vlak', null, { timeout: 8000 }).then(() => true, () => false);
  ok(vlakOk, 'geopend gebied toont zijn echte begrenzing (ook als de vlakken pas later binnenkomen)');
  ok(await actieveTab() === 'gebieden', 'deeplink naar gebied: tab Gebieden actief');
  await pg.click('.paginakop .terugknop');
  await pg.waitForTimeout(200);
  ok(await pg.evaluate(() => location.hash) === '#gebieden', 'terug zonder geschiedenis gaat naar Gebieden');
  await naarHash('kaart');
  ok(await pg.getAttribute('#kaartvlak', 'data-selectie') === '', 'terug naar de kaart: selectie weg');

  // fase 3: uitgewerkt stuifzand
  await pg.goto(BASIS + 'index.html#gebied-GB-0002');
  await pg.waitForSelector('h1:has-text("Kootwijkerzand")');
  const kw = await pg.locator('#paneel-inhoud').textContent();
  ok(/Vlaardingen/.test(kw) && /Mesolithicum/.test(kw), 'Kootwijkerzand toont steentijdvondsten');
  ok(!/nog niet geïnventariseerd/.test(kw), 'verouderde samenvatting is vervangen');
  ok(await pg.locator('table.stack tbody tr').count() >= 5, 'vondstentabel gevuld');
  for (const naam of ['Wekeromse Zand', 'Drouwenerzand', 'Aekingerzand (Kale Duinen)']) {
    const g = gebieden.find(f => f.properties.naam === naam);
    ok(!!g && g.geometry.type !== 'Point', `${naam} bestaat met begrenzing`);
  }

  await pg.goto(BASIS + 'index.html#gebied-GB-0009');
  await pg.waitForSelector('h1:has-text("Zandmotor")');
  ok(await pg.locator('#b-B-001').count() === 1, 'gebiedspagina toont bron B-001');
  ok(await pg.locator('.badge.voorbeeld').count() === 1, 'voorbeeldregistratie is gemarkeerd');
  ok(await pg.locator('.tijdlijn li').count() >= 4, 'tijdlijn aanwezig');
  const overloop = await pg.evaluate(() => { const el = document.querySelector('#paneel-inhoud'); return el.scrollWidth - el.clientWidth; });
  ok(overloop <= 1, `geen horizontale overloop in gebiedspagina (${overloop}px)`);
  if (isTel) {
    const pagOverloop = await pg.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(pagOverloop <= 0, `pagina zelf zonder horizontale overloop (${pagOverloop}px)`);
    await pg.evaluate(() => { document.querySelector('#paneel-inhoud').scrollTop = 600; });
    const kopTop = await pg.locator('.paginakop').evaluate(e => e.getBoundingClientRect().top);
    ok(kopTop >= 0 && kopTop < 60, 'terugknop blijft bovenaan staan bij scrollen');
  }

  // 1.5.0: foto bovenaan de gebiedspagina, met naamsvermelding; niets verspringt; tik = volledig scherm
  {
    // foto's bewust traag laden: de tekst eronder mag dan niet verschuiven
    await ctx.route('**/img/**', async r => { await new Promise(t => setTimeout(t, 900)); await r.continue(); });
    await pg.goto(BASIS + 'index.html#gebied-GB-0001');
    await pg.waitForSelector('h1:has-text("Hulshorsterzand")');
    const yVoor = await pg.locator('#paneel-inhoud h1').evaluate(e => e.getBoundingClientRect().top);
    await pg.waitForFunction(() => { const i = document.querySelector('.foto-hoofd img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 8000 });
    const yNa = await pg.locator('#paneel-inhoud h1').evaluate(e => e.getBoundingClientRect().top);
    ok(Math.abs(yNa - yVoor) < 1, `foto laden laat de pagina niet verspringen (${yVoor} → ${yNa})`);
    await ctx.unroute('**/img/**');
    const a = afbeeldingen.find(x => x.onderwerp === 'GB-0001');
    const verm = await pg.locator('.foto-hoofd figcaption a').first();
    ok(new RegExp(`Foto: ${a.maker}.*${a.licentie}`).test(await verm.textContent()) && (await verm.getAttribute('href')) === a.bron, 'foto met naamsvermelding (maker · licentie) die naar de bron linkt');
    const fotoB = await pg.locator('.foto-hoofd').evaluate(e => e.getBoundingClientRect().width);
    const vlakB = await pg.locator('#paneel-inhoud').evaluate(e => e.clientWidth);
    ok(fotoB >= vlakB - 1, `foto loopt van rand tot rand (${fotoB}/${vlakB})`);
    ok(await pg.locator('table.stack .foto-type').count() > 0, 'vondstentabel toont voorbeeldfoto’s van vondsttypen');
    await pg.click('.foto-knop');
    ok(await pg.locator('#fotogroot[open] img').isVisible(), 'tik op de foto: volledig scherm');
    const dlg = await pg.locator('#fotogroot').evaluate(e => { const r = e.getBoundingClientRect(); return [r.width, r.height]; });
    ok(dlg[0] >= (profiel.viewport?.width ?? 0) - 1, `volledig-schermfoto vult de breedte (${dlg[0]})`);
    await pg.click('.fotogroot-sluit');
    ok(!(await pg.locator('#fotogroot').evaluate(e => e.open)), 'kruisje sluit de foto');
    await pg.click('table.stack .foto-type >> nth=0');
    ok(/Voorbeeld van dit type/.test(await pg.locator('#fotogroot figcaption').textContent()), 'vondsttype-foto staat er als voorbeeld van het type');
    await pg.keyboard.press('Escape');
    ok(!(await pg.locator('#fotogroot').evaluate(e => e.open)), 'Escape sluit de foto');
    ok(await pg.evaluate(() => location.hash) === '#gebied-GB-0001', 'na sluiten nog op dezelfde gebiedspagina');
    await naarHash('gebieden'); await pg.waitForSelector('#lijstpagina .kaartjes');
    const nFoto = afbeeldingen.filter(x => x.soort === 'gebied').length;
    ok(await pg.locator('#lijstpagina .kaartje .foto-klein').count() === nFoto, `kaartjes in de lijst tonen ${nFoto} kleine foto's`);
    await naarHash('over');
    ok(await pg.locator('.fotolijst li').count() === afbeeldingen.length, `Over noemt de herkomst van alle ${afbeeldingen.length} foto's`);
  }

  // 1.7.0: alleen een ligging die de bron zelf afschermt blijft gegeneraliseerd (Assen); Esbeek staat open in RAM 243
  await pg.goto(BASIS + 'index.html#gebied-GB-0006');
  await pg.waitForSelector('h1:has-text("Assen")');
  ok(await pg.locator('.foto-hoofd').count() === 0, 'afgeschermde vindplaats krijgt geen foto');
  const tekst = await pg.locator('#paneel-inhoud').textContent();
  ok(!/52\.99470/.test(tekst), 'afgeschermde vindplaats toont geen coördinaat');
  ok(await pg.locator('.badge.gev').count() === 1, 'afgeschermde vindplaats gemarkeerd');
  ok(await pg.locator('.vindplaats .opkaart-vp').count() === 0, 'afgeschermde vindplaats heeft geen knop "Op de kaart"');
  await pg.goto(BASIS + 'index.html#gebied-GB-0005');
  await pg.waitForSelector('h1:has-text("Esbeek")');
  ok(await pg.locator('.badge.gev').count() === 0 && /138\.450\/385\.450|onderzoeksgebied/i.test(await pg.locator('#paneel-inhoud').textContent()), 'Esbeek: ligging uit RAM 243, niet meer gegeneraliseerd');

  await pg.goto(BASIS + 'index.html#bronnen');
  await pg.waitForSelector('#blijst .bron');
  ok(await pg.locator('#blijst .bron').count() === bronnen.length, `bronnenregister toont ${bronnen.length} bronnen`);
  ok(await actieveTab() === 'bronnen', 'tab Bronnen actief');

  // versie, wijzigingen en update-bolletje (op de pagina Over)
  await pg.goto(BASIS + 'index.html#over');
  await pg.waitForSelector('#paneel-inhoud .versie');
  ok(await pg.locator('#paneel-inhoud .versie').isVisible(), 'versienummer zichtbaar op Over');
  await pg.click('#paneel-inhoud .versie');
  ok(await pg.locator('dialog.versievenster[open]').count() === 1, 'tik op versie opent de wijzigingen');
  await pg.click('dialog.versievenster [data-sluit]');
  ok(!(await pg.locator('dialog.versievenster').isVisible()), 'wijzigingen-venster sluit helemaal');
  ok(await pg.locator('.update-knop').count() === 0, 'geen update-knop zonder nieuwe versie');
  if (naam === 'iPhone 13') {
    // oude versie gezien -> wijzigingen één keer vanzelf; filters blijven bewaard (ook een oude zoekterm uit 1.2.0)
    await pg.evaluate(() => { localStorage.setItem('steentijdatlas.versie.gezien', '1.0.0'); localStorage.setItem('steentijdatlas.filters.v1', JSON.stringify({ cats: ['cat1'], zoek: 'kwintel' })); });
    await pg.goto(BASIS + 'index.html#kaart'); await pg.reload(); await pg.waitForFunction(() => Number(document.querySelector('#kaartvlak')?.dataset.getekend) > 0); await pg.waitForTimeout(900);
    ok(await pg.locator('dialog.versievenster[open]').count() === 1, 'na update: wijzigingen verschijnen vanzelf');
    const vRect = await pg.locator('dialog.versievenster').evaluate(e => e.getBoundingClientRect());
    ok(vRect.width >= 380 && vRect.height >= 600, 'wijzigingen op de telefoon als volledig scherm');
    await pg.click('dialog.versievenster [data-stil]');
    const alleenCat1 = gebieden.filter(f => f.geometry && f.properties.categorie === 'cat1').length;
    ok(await getekend() === alleenCat1, 'bijwerken bewaart de filters (oude opslag), oude zoekterm filtert niet meer');
    ok((await pg.locator('#kaartfilter [data-filtertel]').textContent()) === '1', 'oude opgeslagen filters tellen mee op de filterknop');
    await pg.evaluate(() => localStorage.setItem('steentijdatlas.versie.gezien', '1.0.0'));
    await pg.reload(); await pg.waitForFunction(() => Number(document.querySelector('#kaartvlak')?.dataset.getekend) > 0); await pg.waitForTimeout(900);
    ok(await pg.locator('dialog.versievenster[open]').count() === 0, '"Niet meer tonen" werkt');
    await pg.evaluate(() => localStorage.clear());
    // nieuwere versie online -> bolletje op Over en knop bovenaan de pagina's, maar niet vanzelf herladen
    await pg.route('**/js/release-notes.js?t=*', r => r.fulfill({ contentType: 'text/javascript', body: "const RELEASES = [ { version: '9.9.9' } ];" }));
    await pg.reload(); await pg.waitForFunction(() => Number(document.querySelector('#kaartvlak')?.dataset.getekend) > 0);
    await pg.waitForSelector('.tabbalk a.heeft-update', { timeout: 5000 }).catch(() => {});
    ok(await pg.locator('.tabbalk a[data-tab="over"].heeft-update').count() === 1, 'nieuwe versie: oranje bolletje op Over in de tabbalk');
    ok(await pg.evaluate(() => location.hash) === '#kaart', 'nieuwe versie: niet vanzelf herladen of weggestuurd');
    await pg.click('.tabbalk a[data-tab="over"]');
    ok(await pg.locator('.update-knop').waitFor({ state: 'visible', timeout: 3000 }).then(() => true, () => false), 'nieuwe versie: knop "Nieuwe versie · bijwerken" bovenaan');
    const hoogte = await pg.locator('.update-knop').evaluate(e => e.getBoundingClientRect().height);
    ok(hoogte >= 44, `update-knop minstens 44 px (${hoogte})`);
    await pg.unroute('**/js/release-notes.js?t=*');
  }
  ok(paginaFouten.length === 0, `geen scriptfouten${paginaFouten.length ? ': ' + paginaFouten.join(' | ') : ''}`);
  await ctx.close();
}

// 1.4.0: beginscherm-app, snel laden, namen binnen beeld, kaartje en schaalbalk, bronpagina's, kaartlagen-teller
{
  console.log('\n— 1.4.0 (iPhone 13)');
  const html = await readFile(join(ROOT, 'index.html'), 'utf8');
  ok(/<link rel="manifest" href="manifest\.webmanifest">/.test(html) && /rel="apple-touch-icon" href="icons\/apple-touch-icon\.png"/.test(html), 'index.html verwijst naar manifest en beginscherm-icoon');
  ok(/apple-mobile-web-app-capable" content="yes"/.test(html) && /viewport-fit=cover/.test(html), 'beginscherm-app: volledig scherm en safe areas');
  const man = JSON.parse(await readFile(join(ROOT, 'manifest.webmanifest'), 'utf8'));
  ok(man.name === 'Steentijdatlas' && man.display === 'standalone' && man.start_url === './' && man.scope === './', 'manifest: naam, standalone en relatieve start (werkt ook onder bobvindt.nl/steentijdatlas)');
  for (const i of man.icons.concat({ src: 'icons/apple-touch-icon.png', sizes: '180x180' })) {
    const b = await readFile(join(ROOT, i.src)).catch(() => null);
    const [w, h] = b ? [b.readUInt32BE(16), b.readUInt32BE(20)] : [0, 0];
    ok(b && `${w}x${h}` === i.sizes, `icoon ${i.src} bestaat (${w}x${h})`);
  }
  ok(man.icons.some(i => i.purpose === 'maskable'), 'manifest heeft een maskable icoon');

  const ctx = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
  await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  const pg = await ctx.newPage();
  const fout = []; pg.on('pageerror', e => fout.push(e.message));
  const getAttr = (p, a) => p.getAttribute('#kaartvlak', a);
  const actieveTab = () => pg.evaluate(() => [...document.querySelectorAll('.tabbalk a')].filter(a => a.getAttribute('aria-current') === 'page').map(a => a.dataset.tab).join(','));
  const geladen = [];
  pg.on('request', r => geladen.push(new URL(r.url()).pathname));
  await pg.goto(BASIS + 'index.html');
  await pg.waitForFunction(() => Number(document.querySelector('#kaartvlak')?.dataset.getekend) > 0);
  ok(geladen.includes('/data/gebieden-kern.geojson') && !geladen.includes('/data/gebieden.geojson'), 'snel laden: eerst het kleine kernbestand');
  ok(await getAttr(pg, 'data-getekend') == metLocatie, 'alle gebieden staan meteen als stip op de kaart');
  await pg.waitForFunction(() => document.querySelector('#kaartvlak').dataset.vlakken === 'geladen', null, { timeout: 10000 });
  ok(geladen.includes('/data/gebieden-vlakken.json'), 'begrenzingen komen op de achtergrond binnen');
  ok(await getAttr(pg, 'data-getekend') == metLocatie, 'na de vlakken nog steeds alle gebieden op de kaart');
  // 1.17.0: zware teksten (beweringen, tijdlijn) staan niet in het kernbestand maar komen op de achtergrond
  await pg.waitForFunction(() => document.querySelector('#kaartvlak').dataset.details === 'geladen', null, { timeout: 10000 });
  ok(geladen.includes('/data/gebieden-details.json'), 'details (beweringen, tijdlijn, ligging met bronnen) komen op de achtergrond binnen');
  {
    const kernTekst = await readFile(join(ROOT, 'data/gebieden-kern.geojson'), 'utf8');
    ok(!/"beweringen"|"tijdlijn"/.test(kernTekst) && kernTekst.length < 2.2e6, `kernbestand klein en zonder beweringen (${Math.round(kernTekst.length / 1024)} KB)`);
  }
  // een gebied direct openen voordat de details binnen zijn: de pagina wacht en toont daarna alles
  {
    const pg2 = await ctx.newPage();
    await pg2.route('**/data/gebieden-details.json', async r => { await new Promise(x => setTimeout(x, 1500)); r.continue(); });
    await pg2.goto(BASIS + 'index.html#gebied-GB-0002');
    await pg2.waitForSelector('.bewering', { timeout: 15000 });
    ok(await pg2.locator('.bewering').count() > 0, 'gebied direct geopend: beweringen verschijnen zodra de details binnen zijn');
    await pg2.close();
  }

  // 1.19.1: de spelden staan er vóór de vindplaatsen en vondsten binnen zijn; daarna komen de punten, filters en deeplinks kloppen
  {
    const vertraag = async p => { for (const f of ['vindplaatsen.geojson', 'vondsten.json']) await p.route('**/data/' + f, async r => { await new Promise(x => setTimeout(x, 2500)); r.continue(); }); };
    const pg3 = await ctx.newPage();
    await vertraag(pg3);
    await pg3.goto(BASIS + 'index.html');
    await pg3.waitForFunction(() => Number(document.querySelector('#kaartvlak')?.dataset.getekend) > 0);
    ok(await pg3.getAttribute('#kaartvlak', 'data-bijlagen') === null, '1.19.1: spelden zichtbaar vóórdat vindplaatsen en vondsten geladen zijn');
    ok(Number(await pg3.getAttribute('#kaartvlak', 'data-spelden')) > 0, '1.19.1: uitgewerkte gebieden staan als speld op de kaart zonder de vindplaatsen');
    await pg3.waitForFunction(() => document.querySelector('#kaartvlak').dataset.bijlagen === 'geladen', null, { timeout: 15000 });
    ok(await pg3.evaluate(() => document.querySelector('#kaartvlak').dataset.getekend) == metLocatie, '1.19.1: na het laden van de bijlagen staan nog alle gebieden op de kaart');
    await pg3.close();

    // filter op periode (bewaard in de opslag) werkt na laden en flikkert niet: eerst niets, dan precies de juiste gebieden
    const vondstenAlle = JSON.parse(await readFile(join(ROOT, 'data/vondsten.json')));
    const vpAlle = JSON.parse(await readFile(join(ROOT, 'data/vindplaatsen.geojson'))).features;
    const gebiedVanVp = new Map(vpAlle.map(f => [f.properties.id, f.properties.gebied_id]));
    const mesoGebieden = new Set(vondstenAlle.filter(v => v.periode === 'meso').map(v => gebiedVanVp.get(v.vindplaats_id)));
    const verwacht = gebieden.filter(f => f.geometry && ((f.properties.perioden || []).some(x => x.periode === 'meso') || mesoGebieden.has(f.properties.id))).length;
    const pg4 = await ctx.newPage();
    await pg4.addInitScript(() => localStorage.setItem('steentijdatlas.filters.v1', JSON.stringify({ perioden: ['meso'] })));
    await pg4.addInitScript(() => { window.__getekend = []; new MutationObserver(() => { const k = document.querySelector('#kaartvlak'); if (k) window.__getekend.push(k.dataset.getekend); }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-getekend'] }); });
    await vertraag(pg4);
    await pg4.goto(BASIS + 'index.html');
    await pg4.waitForSelector('#kaartvlak');
    await pg4.waitForTimeout(800);
    ok(await pg4.evaluate(() => Number(document.querySelector('#kaartvlak').dataset.getekend || 0)) === 0, '1.19.1: periodefilter wacht op de vondsten: eerst geen te veel of te weinig gebieden');
    await pg4.waitForFunction(() => document.querySelector('#kaartvlak').dataset.bijlagen === 'geladen', null, { timeout: 15000 });
    await pg4.waitForFunction(v => Number(document.querySelector('#kaartvlak').dataset.getekend) === v, verwacht, { timeout: 5000 });
    ok(verwacht > 20, `1.19.1: filter op Mesolithicum na het laden: ${verwacht} gebieden op de kaart`);
    ok(!(await pg4.evaluate(() => window.__getekend)).some(x => Number(x) > 0 && Number(x) !== verwacht), '1.19.1: periodefilter flikkert niet (nooit een tussenstand)');
    await pg4.close();

    // deeplink naar een vindplaats bij koude start (vóór de bijlagen er zijn): opent alsnog
    const pg5 = await ctx.newPage();
    const fouten5 = []; pg5.on('pageerror', e => fouten5.push(e.message));
    await vertraag(pg5);
    await pg5.goto(BASIS + 'index.html#kaart-VP-0012');
    await pg5.waitForFunction(() => document.querySelector('#kaartvlak').dataset.bijlagen === 'geladen', null, { timeout: 15000 });
    await pg5.waitForSelector('.vp-kaartje, .vindplaats', { timeout: 8000 });
    ok(/^#kaart-VP-0012$/.test(await pg5.evaluate(() => location.hash)) && Number(await pg5.getAttribute('#kaartvlak', 'data-vindplaatsen')) > 0, '1.19.1: deeplink naar een vindplaats werkt bij koude start');
    ok(fouten5.length === 0, `1.19.1: geen scriptfouten bij de deeplink${fouten5.length ? ': ' + fouten5.join(' | ') : ''}`);
    await pg5.close();
  }

  // kaartje open: schaalbalk weg, geen overlap
  await pg.evaluate(() => { location.hash = 'kaart-GB-0002'; });
  await pg.waitForSelector('#kaartje:not([hidden])'); await pg.waitForTimeout(900);
  const kaartjeRect = await pg.locator('#kaartje').evaluate(e => e.getBoundingClientRect());
  const schaal = await pg.locator('.leaflet-control-scale').evaluate(e => ({ r: e.getBoundingClientRect(), zicht: getComputedStyle(e).visibility }));
  const raakt = !(schaal.r.bottom <= kaartjeRect.top || schaal.r.top >= kaartjeRect.bottom || schaal.r.right <= kaartjeRect.left || schaal.r.left >= kaartjeRect.right);
  ok(schaal.zicht === 'hidden' || !raakt, 'kaartje en schaalbalk overlappen niet');
  ok(await pg.getAttribute('#kaartvlak', 'data-weergave') === 'vlakken', 'ingezoomd: echte begrenzingen');
  await pg.evaluate(() => { location.hash = 'kaart'; }); await pg.waitForTimeout(200);
  ok(await pg.locator('.leaflet-control-scale').evaluate(e => getComputedStyle(e).visibility) === 'visible', 'kaartje dicht: schaalbalk weer zichtbaar');

  // 1.9.1: bronvermelding compact achter een ©-knopje, nooit onder het kaartje
  {
    const attr = () => pg.locator('.leaflet-control-attribution').evaluate(e => ({ zicht: getComputedStyle(e).display !== 'none', r: e.getBoundingClientRect() }));
    const knop = await pg.locator('#bronknop').evaluate(e => ({ zicht: getComputedStyle(e).display !== 'none', r: e.getBoundingClientRect() }));
    ok(knop.zicht && knop.r.width >= 44 && knop.r.height >= 44, '1.9.1: ©-knopje voor de bronvermelding (≥ 44 px)');
    ok(!(await attr()).zicht, '1.9.1: volledige bronvermelding standaard verborgen op de telefoon');
    await pg.click('#bronknop'); await pg.waitForTimeout(100);
    const a = await attr();
    const tab = await pg.locator('.tabbalk').evaluate(e => e.getBoundingClientRect());
    ok(a.zicht && a.r.bottom <= tab.top && a.r.height < 120, '1.9.1: tik op © toont de bronvermelding boven de tabbalk');
    ok((await pg.locator('.leaflet-control-attribution').textContent()).includes('Esri, HERE, Garmin'), '1.9.1/1.10.0: bronvermelding noemt de achtergrondkaart (Esri)');
    await pg.click('#bronknop'); await pg.waitForTimeout(100);
    ok(!(await attr()).zicht, '1.9.1: nog eens tikken sluit de bronvermelding');
    await pg.click('#bronknop');
    await pg.evaluate(() => { location.hash = 'kaart-GB-0002'; });
    await pg.waitForSelector('#kaartje:not([hidden])'); await pg.waitForTimeout(400);
    const k = await pg.locator('#kaartje').evaluate(e => e.getBoundingClientRect());
    const onder = await pg.evaluate(k => [...document.querySelectorAll('.leaflet-control-attribution, #bronknop')].filter(e => getComputedStyle(e).display !== 'none' && e.offsetParent !== null).some(e => { const r = e.getBoundingClientRect(); return r.width > 0 && !(r.bottom <= k.top || r.top >= k.bottom || r.right <= k.left || r.left >= k.right); }), k);
    ok(!onder, '1.9.1: met het kaartje open ligt er geen bronvermelding onder het kaartje');
    await pg.evaluate(() => { location.hash = 'kaart'; }); await pg.waitForTimeout(200);
    ok(await pg.locator('#bronknop').isVisible(), '1.9.1: kaartje dicht: ©-knopje weer zichtbaar');
  }

  // 1.30.0: resetknop linksonder (zoals Detect): alles terug naar de begintoestand, een paar seconden ongedaan te maken
  {
    const bewaard = await pg.evaluate(() => localStorage.getItem('steentijdatlas.filters.v1'));
    const pr = await ctx.newPage(); await pr.goto(BASIS + 'index.html#kaart'); await pr.waitForSelector('#kaartvlak .speld, #kaartvlak .kgroep'); await pr.waitForTimeout(800);
    await pr.evaluate(() => { location.hash = 'lagen'; }); await pr.waitForTimeout(300);
    await pr.check('input[name=thema][value=geomorfologie]'); await pr.waitForTimeout(200);
    await pr.evaluate(() => { location.hash = 'kaart'; }); await pr.waitForTimeout(300);
    await pr.evaluate(() => { const f = JSON.parse(localStorage.getItem('steentijdatlas.filters.v1')); f.perioden = ['meso']; localStorage.setItem('steentijdatlas.filters.v1', JSON.stringify(f)); window.__kaart.setView([52.3, 6.6], 12, { animate: false }); });
    await pr.waitForTimeout(300);
    const r = await pr.locator('#resetknop').boundingBox();
    ok(r && r.width >= 44 && r.height >= 44, '1.30.0: resetknop zichtbaar en ≥ 44 px');
    await pr.click('#resetknop'); await pr.waitForTimeout(400);
    const na = await pr.evaluate(() => ({ f: JSON.parse(localStorage.getItem('steentijdatlas.filters.v1')), kv: { ...document.getElementById('kaartvlak').dataset }, h: location.hash, thema: document.documentElement.dataset.theme }));
    ok(na.kv.zoom === '8' && na.kv.centrum === '52.0907,5.1214', '1.30.0: reset zet de kaart terug op heel Nederland (Utrecht, zoom 8)');
    ok(na.f.thema.length === 0 && na.f.perioden.length === 0, '1.30.0: reset zet kaartlagen en filters terug');
    ok(na.h === '#kaart', '1.30.0: reset sluit een geopend gebied of kaartje');
    ok(await pr.locator('#reset-terug').isVisible(), '1.30.0: na reset staat er Ongedaan maken');
    await pr.click('#reset-terug'); await pr.waitForTimeout(400);
    const terug = await pr.evaluate(() => ({ f: JSON.parse(localStorage.getItem('steentijdatlas.filters.v1')), kv: { ...document.getElementById('kaartvlak').dataset } }));
    ok(terug.kv.zoom === '12' && terug.f.thema.includes('geomorfologie'), '1.30.0: Ongedaan maken zet kaart en lagen terug');
    await pr.click('#resetknop'); await pr.waitForTimeout(6500);
    ok(!(await pr.locator('#reset-terug').isVisible()), '1.30.0: Ongedaan maken verdwijnt na een paar seconden');
    await pr.close();
    await pg.evaluate(v => { if (v === null) localStorage.removeItem('steentijdatlas.filters.v1'); else localStorage.setItem('steentijdatlas.filters.v1', v); }, bewaard);
  }

  // naam van een speld vlak bij de rechterrand: niet achter de kaartknoppen
  const vak = await pg.locator('#kaartvlak').evaluate(e => e.getBoundingClientRect().width);
  // pak de speld die het dichtst bij het midden staat en sleep de kaart tot hij onder de kaartknoppen rechts staat
  for (let i = 0; i < 8 && await pg.locator('#kaartvlak .speld').count() < 3; i++) { await pg.locator('#kaartvlak .kgroep-ico').first().evaluate(e => e.click()); await pg.waitForTimeout(900); }
  const speldX = await pg.evaluate(() => { const W = document.querySelector('#kaartvlak').getBoundingClientRect(); const m = [W.width / 2, W.height / 2]; return [...document.querySelectorAll('#kaartvlak .speld-ico')].map(e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }).sort((a, b) => Math.hypot(a[0] - m[0], a[1] - m[1]) - Math.hypot(b[0] - m[0], b[1] - m[1]))[0][0]; });
  const y0 = 420, doelX = (await pg.locator('.leaflet-top.leaflet-right').evaluate(e => e.getBoundingClientRect().left)) + 2;
  await pg.mouse.move(150, y0); await pg.mouse.down(); await pg.mouse.move(170, y0, { steps: 3 }); await pg.mouse.move(150 + (doelX - speldX), y0, { steps: 10 }); await pg.mouse.up();
  await pg.waitForTimeout(500);
  const knopLinks = await pg.locator('.leaflet-top.leaflet-right').evaluate(e => e.getBoundingClientRect().left);
  const labels = await pg.evaluate(() => { const W = document.querySelector('#kaartvlak').getBoundingClientRect(); return [...document.querySelectorAll('#kaartvlak .speld-ico')].filter(e => { const s = e.getBoundingClientRect(); const K = document.querySelector('.leaflet-top.leaflet-right').getBoundingClientRect(); return s.left >= W.left && s.right <= K.left && s.top >= W.top && s.bottom <= W.bottom; }).map(e => { const n = e.querySelector('.speld-naam'); const r = n.getBoundingClientRect(); return { l: r.left, r: r.right, w: r.width, links: e.classList.contains('naam-links') }; }).filter(x => x.w > 0); });
  const teVer = labels.filter(x => x.r > knopLinks + 1 || x.l < 0);
  const omgedraaid = await pg.locator('#kaartvlak .speld-ico.naam-links').count();
  ok(await pg.getAttribute('#kaartvlak', 'data-labels') === 'aan' && omgedraaid > 0, `naam bij de rechterrand staat links van de speld (${omgedraaid} omgedraaid)`);
  ok(teVer.length === 0, `geen namen achter de kaartknoppen of buiten beeld${teVer.length ? ' ' + JSON.stringify(teVer) + ' knoppen ' + knopLinks : ''}`);

  // gebiedspagina: korte bronverwijzingen en snel naar een onderdeel
  await pg.evaluate(() => { location.hash = 'gebied-GB-0002'; });
  await pg.waitForSelector('h1:has-text("Kootwijkerzand")');
  ok(await pg.locator('.feiten .refs .bref.kort').count() >= 1 && !/\[B-0\d\d\]/.test(await pg.locator('.feiten dd .refs').first().textContent()), 'ligging: bronnen als korte verwijzingen');
  ok(await pg.locator('.springrij .chip').count() === 3, 'snel naar Tijdlijn, Vondsten en Bronnen');
  await pg.click('.springrij [data-naar="sec-vondsten"]'); await pg.waitForTimeout(700);
  const vTop = await pg.locator('#sec-vondsten').evaluate(e => e.getBoundingClientRect().top);
  ok(vTop >= 40 && vTop < 160, `knop Vondsten springt naar de vondsten (${Math.round(vTop)} px van boven)`);
  const bid = await pg.locator('.feiten .refs .bref.kort').first().textContent();
  await pg.evaluate(() => { document.querySelector('#paneel-inhoud').scrollTop = 0; });
  await pg.click('.feiten .refs .bref.kort >> nth=0');
  await pg.waitForSelector('.bronpagina h1');
  ok(await pg.evaluate(() => location.hash) === '#bron-' + bid, `tik op ${bid} opent die bron als eigen pagina`);
  ok(await pg.locator('.bronpagina .kaartje:has-text("Kootwijkerzand")').count() === 1, 'bronpagina toont de gebieden die hem gebruiken');
  ok((await pg.locator('.terugknop').textContent()).includes('Terug'), 'terugknop op de bronpagina');
  await pg.click('.terugknop');
  await pg.waitForSelector('h1:has-text("Kootwijkerzand")');
  ok(true, 'terug van de bron komt weer op de gebiedspagina');

  // bronnenlijst: zoeken, tik, terug
  await pg.click('.tabbalk a[data-tab="bronnen"]');
  await pg.waitForSelector('#blijst .bron');
  await pg.fill('#bzoek', 'Zandmotor'); await pg.waitForTimeout(300);
  const nZoek = await pg.locator('#blijst .bron').count();
  ok(nZoek > 0 && nZoek < bronnen.length && /van \d+ bronnen/.test(await pg.locator('#bteller').textContent()), `zoeken in bronnen werkt (${nZoek})`);
  await pg.click('#blijst .bron >> nth=0'); await pg.waitForSelector('.bronpagina h1');
  ok(await actieveTab() === 'bronnen', 'bron geopend vanuit de lijst: tab Bronnen blijft actief');
  await pg.goBack(); await pg.waitForSelector('#blijst');
  ok(true, 'browser-terug gaat naar de bronnenlijst');
  const kleinB = await pg.evaluate(() => [...document.querySelectorAll('#blijst a, #bzoek, #btype')].filter(e => e.getBoundingClientRect().height < 44).length);
  ok(kleinB === 0, 'bronnenlijst: alles minstens 44 px hoog');

  // kaartlagen: teller op de knop
  await pg.click('.tabbalk a[data-tab="kaart"]'); await pg.waitForTimeout(200);
  ok(await pg.locator('#lagenknop .tel').isHidden(), 'geen laag aan: geen teller op Kaartlagen');
  await pg.click('#lagenknop'); await pg.waitForSelector('#lagenpagina');
  await pg.click('input[name=thema] >> nth=0');
  ok(await pg.locator('#lagenpagina label:has(input:checked)').count() >= 2, 'kaartlagen: gekozen lagen gemarkeerd');
  await pg.click('#klaar'); await pg.waitForTimeout(250);
  ok(await pg.locator('#lagenknop .tel').textContent() === '1', 'laag aan: teller 1 op de knop Kaartlagen');
  ok(await pg.locator('.leaflet-thema-pane .leaflet-layer').count() === 1 && await pg.evaluate(() => JSON.parse(localStorage.getItem('steentijdatlas.filters.v1')).thema.length) === 1, 'gekozen laag staat op de kaart en blijft bewaard');
  await pg.click('#lagenknop'); await pg.click('input[name=thema] >> nth=0'); await pg.click('#klaar'); await pg.waitForTimeout(200);
  ok(await pg.locator('#lagenknop .tel').isHidden(), 'laag uit: teller weg');

  // kaartlaag stuifzand rond 1900 (eigen bestand, HGN 1900)
  await pg.click('#lagenknop'); await pg.waitForSelector('#lagenpagina');
  await pg.check('input[name=thema][value="stuifzand-1900"]'); await pg.click('#klaar');
  await pg.waitForFunction(() => document.querySelectorAll('.leaflet-thema-pane path').length > 100, null, { timeout: 8000 });
  ok(true, `laag stuifzand rond 1900 tekent vlakken (${await pg.locator('.leaflet-thema-pane path').count()})`);
  ok((await pg.locator('#legenda-inhoud').textContent()).includes('Stuifzand rond 1900'), 'legenda noemt de laag stuifzand rond 1900');
  ok((await pg.locator('.leaflet-control-attribution').textContent()).includes('HGN 1900'), 'naamsvermelding HGN 1900 bij de kaart');
  await pg.click('#lagenknop'); await pg.uncheck('input[name=thema][value="stuifzand-1900"]'); await pg.click('#klaar'); await pg.waitForTimeout(200);
  ok(await pg.locator('.leaflet-thema-pane path').count() === 0, 'laag stuifzand rond 1900 uit: vlakken weg');

  // verdwenen stuifzand (categorie 3 uit HGN 1900): gebiedspagina met bron
  {
    const hgnBron = bronnen.find(b => b.titel.startsWith('Historisch Grondgebruik Nederland 1900'));
    const v = gebieden.find(f => f.properties.import === 'hgn1900');
    await pg.evaluate(h => { location.hash = h; }, 'gebied-' + v.properties.id); await pg.waitForSelector(`#paneel-inhoud h1:has-text("${v.properties.naam}")`);
    const tekst = await pg.locator('#paneel-inhoud').textContent();
    ok(tekst.includes(v.properties.naam) && tekst.includes('Rond 1900') && tekst.includes(hgnBron.id), `verdwenen stuifzand ${v.properties.id} opent met "Rond 1900" en bron ${hgnBron.id}`);
    await pg.click('.tabbalk a[data-tab="kaart"]'); await pg.waitForTimeout(200);
  }
  ok(fout.length === 0, `geen scriptfouten${fout.length ? ': ' + fout.join(' | ') : ''}`);
  await ctx.close();
}

// service worker: offline openen, nieuwe versie wel melden maar nooit vanzelf herladen, oude cache weg, gegevens blijven
{
  console.log('\n— Service worker (iPhone 13)');
  // aparte server als eigen proces, zoals GitHub Pages (zie tests/pages-server.mjs)
  const { spawn } = await import('node:child_process');
  const proc = spawn(process.execPath, [join(ROOT, 'tests/pages-server.mjs'), ROOT], { stdio: ['ignore', 'pipe', 'inherit'] });
  const SWBASIS = await new Promise(ja => proc.stdout.on('data', d => { const m = /poort (\d+)/.exec(String(d)); if (m) ja(`http://localhost:${m[1]}/`); }));
  const BASIS = SWBASIS;
  const ctx = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'allow' });
  await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  const pg = await ctx.newPage();
  const fout = []; pg.on('pageerror', e => fout.push(e.message));
  await pg.goto(BASIS + 'index.html');
  await pg.waitForFunction(() => Number(document.querySelector('#kaartvlak')?.dataset.getekend) > 0);
  const actief = await pg.evaluate(async () => { const r = await navigator.serviceWorker.ready; return r.active?.scriptURL || ''; });
  const versie = /version:\s*'([\d.]+)'/.exec(await readFile(join(ROOT, 'js/release-notes.js'), 'utf8'))[1];
  ok(actief.endsWith('sw.js?v=' + versie), `service worker actief met de versie uit release-notes.js (${actief.split('/').pop()})`);
  await pg.waitForFunction(async v => { const c = await caches.open('steentijdatlas-' + v); return !!(await c.match('data/gebieden-vlakken.json')) && !!(await c.match('data/gebieden-kern.geojson')); }, versie, { timeout: 15000 });
  ok(true, 'app en gegevens staan in de cache van deze versie');
  await pg.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 10000 });
  await pg.evaluate(() => localStorage.setItem('steentijdatlas.filters.v1', JSON.stringify({ cats: ['cat1', 'cat2', 'cat3', 'cat4', 'cat5'] })));
  // foto van het Kootwijkerzand één keer online bekijken: daarna ook offline
  await pg.evaluate(() => { location.hash = 'gebied-GB-0002'; });
  await pg.waitForFunction(() => { const i = document.querySelector('.foto-hoofd img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 10000 });
  ok(await pg.waitForFunction(async () => !!(await caches.match(document.querySelector('.foto-hoofd img').currentSrc)), null, { timeout: 8000 }).then(() => true, () => false), 'bekeken foto staat in de cache');
  await pg.evaluate(() => { location.hash = 'kaart'; });
  await ctx.setOffline(true);
  const cdp = await ctx.newCDPSession(pg);
  await cdp.send('Network.clearBrowserCache'); // gewone browsercache leeg: wat nu nog laadt, komt uit de service worker
  await pg.reload();
  const offlineOk = await pg.waitForFunction(() => Number(document.querySelector('#kaartvlak')?.dataset.getekend) > 0, null, { timeout: 15000 }).then(() => true, () => false);
  ok(offlineOk, 'zonder internet: de atlas opent met alle gebieden (na het eerste bezoek)');
  ok(offlineOk && Number(await pg.getAttribute('#kaartvlak', 'data-spelden')) > 0, 'zonder internet: spelden op de kaart');
  await pg.evaluate(() => { location.hash = 'gebied-GB-0002'; });
  ok(await pg.waitForSelector('h1:has-text("Kootwijkerzand")', { timeout: 5000 }).then(() => true, () => false), 'zonder internet: gebiedspagina opent');
  ok(await pg.waitForFunction(() => { const i = document.querySelector('.foto-hoofd img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 8000 }).then(() => true, () => false), 'zonder internet: foto komt uit de cache');
  await ctx.setOffline(false);

  // nieuwere versie online: bolletje, niet vanzelf herladen (de versiecontrole gaat langs de service worker heen)
  await ctx.route('**/js/release-notes.js?t=*', r => r.fulfill({ contentType: 'text/javascript', body: "const RELEASES = [ { version: '9.9.9' } ];" }));
  await pg.goto(BASIS + 'index.html#kaart'); await pg.reload();
  await pg.waitForFunction(() => Number(document.querySelector('#kaartvlak')?.dataset.getekend) > 0);
  await pg.evaluate(() => { window.__nietHerladen = true; });
  const bol = await pg.waitForSelector('.tabbalk a[data-tab="over"].heeft-update', { timeout: 6000 }).then(() => true, () => false);
  ok(bol, 'met service worker: nieuwe versie geeft het oranje bolletje');

  // een nieuwe service worker (nieuwe versie) neemt over: oude cache weg, pagina niet herladen, gegevens blijven
  await pg.evaluate(() => navigator.serviceWorker.register('sw.js?v=9.9.9', { scope: './' }));
  const nieuw = await pg.waitForFunction(async () => (await caches.keys()).join() === 'steentijdatlas-9.9.9', null, { timeout: 15000 }).then(() => true, () => false);
  ok(nieuw, 'nieuwe versie: oude cache opgeruimd, alleen de nieuwe over');
  await pg.waitForTimeout(800);
  ok(await pg.evaluate(() => window.__nietHerladen === true), 'nieuwe service worker herlaadt de pagina niet vanzelf');
  ok(await pg.evaluate(() => JSON.parse(localStorage.getItem('steentijdatlas.filters.v1')).cats.length) === 5, 'bijwerken bewaart de opgeslagen filters');
  ok(fout.length === 0, `geen scriptfouten${fout.length ? ': ' + fout.join(' | ') : ''}`);
  await ctx.unroute('**/js/release-notes.js?t=*');
  await ctx.close();
  proc.kill();
}

// regressie: verdwenen stuifzanden uit HGN 1900
{
  const hgnBron = bronnen.find(b => b.titel.startsWith('Historisch Grondgebruik Nederland 1900'));
  const hgn = gebieden.filter(f => f.properties.import === 'hgn1900');
  ok(!!hgnBron && hgnBron.url.startsWith('https://'), `HGN 1900 staat als bron in het register (${hgnBron?.id})`);
  ok(hgn.length >= 50 && hgn.every(f => f.properties.categorie === 'cat3' && f.properties.locatie.bronnen.some(r => r.id === hgnBron.id)), `${hgn.length} verdwenen stuifzanden in categorie 3, elk met HGN 1900 als bron`);
  // sinds 1.19.0: een uitgewerkt gebied verliest zijn importmarkering (hgn1900); het aantal cat3-gebieden (84 verdwenen stuifzanden + 5 uit fase 2) blijft 89
  ok(gebieden.filter(f => f.properties.categorie === 'cat3').length === 89 && hgn.length + gebieden.filter(f => f.properties.categorie === 'cat3' && f.properties.import !== 'hgn1900').length === 89, 'de 89 cat3-gebieden (84 verdwenen stuifzanden en de vijf uit fase 2) blijven bestaan');
  const laag = JSON.parse(await readFile(join(ROOT, 'data/stuifzand1900.geojson')));
  const kust = laag.features.filter(f => { const c = JSON.stringify(f.geometry.coordinates).match(/-?\d+\.\d+/g).map(Number); return c[0] < 4.75 && c[1] > 51.8; });
  ok(laag.features.length > 300 && kust.length === 0, `laag stuifzand rond 1900: ${laag.features.length} vlakken, geen kustduinen in Holland`);
}

// regressie: kaartlagen en versienummers
{
  const lagen = JSON.parse(await readFile(join(ROOT, 'data/lagen.json')));
  const geo = lagen.themalagen.find(l => l.id === 'geomorfologie');
  ok(geo.layers === 'geomorphological_area', 'geomorfologische kaart gebruikt de bestaande WMS-laag');
  const rel = await readFile(join(ROOT, 'js/release-notes.js'), 'utf8');
  const versie = /version:\s*'([\d.]+)'/.exec(rel)[1];
  const html = await readFile(join(ROOT, 'index.html'), 'utf8') + await readFile(join(ROOT, 'beheer.html'), 'utf8') + await readFile(join(ROOT, 'js/app.js'), 'utf8') + await readFile(join(ROOT, 'js/beheer.js'), 'utf8');
  const pub = await readFile(join(ROOT, '.github/workflows/pages.yml'), 'utf8');
  ok(['manifest.webmanifest', 'sw.js', 'icons'].every(x => pub.includes(x)), 'publicatiestap neemt manifest, service worker en iconen mee');
  ok(/\bimg\b/.test(pub), "publicatiestap neemt de foto's (img/) mee");
  // regressie: de gegevenscontrole weigert foto's zonder vrije licentie of maker, en foto's van kwetsbare vindplaatsen
  {
    const { valideer } = await import(new URL('../js/validatie.js', import.meta.url));
    const ruw = {};
    for (const [k, pad] of Object.entries((await import(new URL('../js/data.js', import.meta.url))).BESTANDEN)) ruw[k] = JSON.parse(await readFile(join(ROOT, pad)));
    ok(valideer(ruw).filter(r => r.niveau === 'fout').length === 0, "foto's: gegevenscontrole zonder fouten");
    const kopie = structuredClone(ruw);
    kopie.afbeeldingen.push({ ...kopie.afbeeldingen[0], id: 'IMG-test-1', licentie: 'Alle rechten voorbehouden' });
    kopie.afbeeldingen.push({ ...kopie.afbeeldingen[0], id: 'IMG-test-2', maker: '' });
    kopie.afbeeldingen.push({ ...kopie.afbeeldingen[0], id: 'IMG-test-3', onderwerp: 'GB-0006' });
    const f = valideer(kopie).filter(r => r.niveau === 'fout').map(r => r.object + ': ' + r.melding).join(' | ');
    const k2 = structuredClone(ruw);
    const vp12 = k2.vindplaatsen.features.find(x => x.properties.id === 'VP-0012'); vp12.properties.ligging.bronnen = [];
    // 1.8.0: VP-0013 kreeg een ligging (figuur 13); VP-0015 (Schelmeer) heeft nog steeds alleen een gebied
    const vp15 = k2.vindplaatsen.features.find(x => x.properties.id === 'VP-0015'); vp15.geometry = { type: 'Point', coordinates: [5.79, 52.18] };
    const f2 = valideer(k2).filter(r => r.niveau === 'fout').map(r => r.object + ': ' + r.melding).join(' | ');
    ok(/VP-0012: ligging: geen bron/.test(f2) && /VP-0015: punt op de kaart terwijl/.test(f2), 'gegevenscontrole: geen punt zonder bron of bij ligging "alleen gebied"');
    // 1.8.0: liggingen aangevuld en zes gebieden extra uitgewerkt
    const k3 = JSON.parse(JSON.stringify(ruw));
    const vp = id => k3.vindplaatsen.features.find(x => x.properties.id === id);
    ok(vp('VP-0013').geometry?.type === 'MultiPoint' && vp('VP-0013').properties.ligging.labels.length === 2 && vp('VP-0009').geometry?.coordinates.length === 11,
      'liggingen 1.8.0: Kootwijk 3 en 4 (2 punten) en Hulshorst (11 waarnemingen) staan op de kaart');
    ok(k3.vindplaatsen.features.filter(f => f.geometry).every(f => (f.properties.ligging?.bronnen || []).length > 0), 'elk punt op de kaart heeft een bron bij de ligging');
    const nieuw6 = ['GB-0138', 'GB-0106', 'GB-0160', 'GB-0545', 'GB-0134', 'GB-0270'];
    ok(nieuw6.every(id => { const g = k3.gebieden.features.find(f => f.properties.id === id); return g && g.properties.registratie === 'voorbeeld' && (g.properties.verdieping || []).includes('fase3'); }),
      'zes gebieden uit 1.8.0 zijn uitgewerkt (registratie voorbeeld)');
    ok(k3.vindplaatsen.features.filter(f => f.properties.gebied_id === 'GB-0138')[0]?.geometry?.coordinates.length === 21, 'Strabrechtse Heide: 21 vindplaatsen uit RAAP-rapport 31 op de kaart');
    ok(/IMG-test-1: licentie/.test(f) && /IMG-test-2: foto zonder maker/.test(f) && /IMG-test-3: GB-0006 is een kwetsbare/.test(f), 'gegevenscontrole weigert foto zonder vrije licentie, zonder maker of van een kwetsbare vindplaats');
  }
  const fout = [...html.matchAll(/\.(?:js|css)\?v=([\d.]+)/g)].map(m => m[1]).filter(v => v !== versie && v !== '1.9.4');
  ok(fout.length === 0, `alle eigen bestanden hebben ?v=${versie}${fout.length ? ' (afwijkend: ' + fout.join(', ') + ')' : ''}`);
  const pkg = JSON.parse(await readFile(join(ROOT, 'package.json')));
  ok(pkg.version === versie, 'package.json heeft dezelfde versie');
}

// 1.10.0: Esri lichtgrijs als standaard met labellaag; donker = Esri donkergrijs; bewuste keuze blijft
{
  console.log('\n— 1.10.0 achtergrondkaart Esri');
  const tegels = pg => pg.evaluate(() => ({
    basis: [...document.querySelectorAll('.leaflet-tile-pane img.leaflet-tile')].map(i => i.src),
    label: [...document.querySelectorAll('.leaflet-basislabels-pane img.leaflet-tile')].map(i => i.src),
    labelZ: Number(getComputedStyle(document.querySelector('.leaflet-basislabels-pane')).zIndex),
    filter: getComputedStyle(document.querySelector('.leaflet-tile-pane')).filter,
  }));
  for (const schema of ['light', 'dark']) {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], colorScheme: schema, serviceWorkers: 'block' });
    if (schema === 'dark') await ctx.addInitScript(() => localStorage.setItem('steentijdatlas.thema', 'dark')); // sinds 1.19.1 alleen donker na een eigen keuze
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    const pg = await ctx.newPage();
    const fout = []; pg.on('pageerror', e => fout.push(e.message));
    await pg.goto(BASIS + 'index.html');
    // oude opslag van vóór 1.10.0: de standaardkaart van toen was zonder keuze bewaard
    await pg.evaluate(() => localStorage.setItem('steentijdatlas.filters.v1', JSON.stringify({ basis: 'brt-grijs', status: ['A', 'B', 'C', 'O'] })));
    await pg.reload();
    await pg.waitForFunction(() => Number(document.querySelector('#kaartvlak')?.dataset.getekend) > 0);
    await pg.waitForTimeout(300);
    const t = await tegels(pg);
    const naam = schema === 'light' ? 'Light' : 'Dark';
    ok(t.basis.length > 0 && t.basis.every(s => s.includes(`Canvas/World_${naam}_Gray_Base`)), `${schema}: achtergrond is Esri ${naam} Gray (ook na oude opslag met brt-grijs)`);
    ok(t.label.length > 0 && t.label.every(s => s.includes(`Canvas/World_${naam}_Gray_Reference`)), `${schema}: labellaag met plaatsnamen staat erboven`);
    ok(t.labelZ > 400 && t.labelZ < 600, `${schema}: labellaag boven de vlakken (400) en onder spelden/punten (600): ${t.labelZ}`);
    if (schema === 'dark') ok(t.filter === 'none', 'donker: Esri donkergrijs wordt niet nog eens omgekeerd');
    ok(await pg.evaluate(() => !JSON.parse(localStorage.getItem('steentijdatlas.filters.v1')).basis), `${schema}: standaardkaart wordt niet als keuze bewaard`);
    if (schema === 'light') {
      // bewuste keuze in Kaartlagen blijft na herladen
      await pg.evaluate(() => { location.hash = 'lagen'; }); await pg.waitForSelector('input[name=basis]');
      ok(await pg.isChecked('input[name=basis][value=esri-licht]'), 'Kaartlagen: Esri lichtgrijs staat aangevinkt als standaard');
      await pg.check('input[name=basis][value=osm]'); await pg.waitForTimeout(200);
      await pg.reload(); await pg.waitForFunction(() => Number(document.querySelector('#kaartvlak')?.dataset.getekend) > 0); await pg.waitForTimeout(300);
      const t2 = await tegels(pg);
      ok(t2.basis.length > 0 && t2.basis.every(s => s.includes('tile.openstreetmap.org')) && t2.label.length === 0, 'bewust gekozen OpenStreetMap blijft na herladen, zonder Esri-labels');
      // oude opslag met een bewuste andere keuze (pastel) blijft ook staan
      await pg.evaluate(() => localStorage.setItem('steentijdatlas.filters.v1', JSON.stringify({ basis: 'brt-pastel', status: ['A', 'B', 'C', 'O'] })));
      await pg.reload(); await pg.waitForFunction(() => Number(document.querySelector('#kaartvlak')?.dataset.getekend) > 0); await pg.waitForTimeout(300);
      ok((await tegels(pg)).basis.every(s => s.includes('/pastel/')), 'oude opslag met pastel (bewust gekozen) blijft pastel');
    }
    ok(fout.length === 0, `${schema}: geen scriptfouten${fout.length ? ': ' + fout.join(' | ') : ''}`);
    await ctx.close();
  }
}

// 1.19.1: standaard licht (ook als de telefoon donker is); knop licht/donker onthoudt de keuze; geen flits
{
  console.log('\n— 1.19.1 licht/donker (iPhone 13, telefoon op donker)');
  const ctx = await browser.newContext({ ...devices['iPhone 13'], colorScheme: 'dark', serviceWorkers: 'block' });
  await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  const pg = await ctx.newPage();
  const fout = []; pg.on('pageerror', e => fout.push(e.message));
  await pg.addInitScript(() => { window.__thema = []; new MutationObserver(() => window.__thema.push(document.documentElement.dataset.theme)).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-theme'] }); });
  await pg.goto(BASIS + 'index.html');
  await pg.waitForFunction(() => Number(document.querySelector('#kaartvlak')?.dataset.getekend) > 0);
  const kleur = () => pg.evaluate(() => getComputedStyle(document.body).backgroundColor);
  ok(await pg.evaluate(() => document.documentElement.dataset.theme) === 'light', 'standaard licht, ook als het systeem donker is');
  ok(await pg.evaluate(() => document.querySelector('meta[name=theme-color]').content) === '#ffffff', 'theme-color standaard licht');
  ok(await pg.evaluate(() => !localStorage.getItem('steentijdatlas.thema')), 'standaard licht wordt niet als keuze bewaard');
  await pg.waitForTimeout(400);
  ok(await pg.evaluate(() => [...document.querySelectorAll('.leaflet-tile-pane img.leaflet-tile')].every(i => i.src.includes('World_Light_Gray_Base'))), 'standaard Esri lichtgrijs');
  const licht = await kleur();
  const knop = pg.locator('#themaknop');
  const doos = await knop.boundingBox();
  ok(doos && doos.width >= 44 && doos.height >= 44, `lichtdonkerknop is minstens 44 px (${doos && Math.round(doos.width)}x${doos && Math.round(doos.height)})`);
  await pg.screenshot({ path: '/tmp/sta/v1191-licht.png' });
  await knop.click(); await pg.waitForTimeout(500);
  ok(await pg.evaluate(() => document.documentElement.dataset.theme) === 'dark' && await kleur() !== licht, 'knop: donker');
  ok(await pg.evaluate(() => localStorage.getItem('steentijdatlas.thema')) === 'dark' && await pg.evaluate(() => document.querySelector('meta[name=theme-color]').content) === '#151917', 'keuze bewaard en theme-color donker');
  ok(await pg.evaluate(() => [...document.querySelectorAll('.leaflet-tile-pane img.leaflet-tile')].every(i => i.src.includes('World_Dark_Gray_Base'))), 'donker: Esri donkergrijs');
  ok(await knop.getAttribute('aria-pressed') === 'true', 'knop meldt dat donker aan staat');
  await pg.screenshot({ path: '/tmp/sta/v1191-donker.png' });
  await pg.reload();
  await pg.waitForFunction(() => Number(document.querySelector('#kaartvlak')?.dataset.getekend) > 0);
  ok(await pg.evaluate(() => document.documentElement.dataset.theme) === 'dark', 'na herladen blijft donker');
  ok(!(await pg.evaluate(() => window.__thema)).includes('light'), 'geen flits: het thema staat vóór de eerste weergave goed');
  await pg.locator('#themaknop').click(); await pg.waitForTimeout(300);
  ok(await pg.evaluate(() => document.documentElement.dataset.theme) === 'light' && await pg.evaluate(() => localStorage.getItem('steentijdatlas.thema')) === 'light', 'knop: weer licht, bewaard');
  // oude opslag van voor 1.19.1 (alleen filters, nooit een themakeuze) = licht
  ok(fout.length === 0, `geen scriptfouten${fout.length ? ': ' + fout.join(' | ') : ''}`);
  await ctx.close();
}

// 1.8.1: alle perioden aan = geen periodefilter; gekozen chips duidelijk zichtbaar (ook donker); oude opslag genormaliseerd
{
  console.log('\n— 1.8.1 filters (iPhone 13, donker)');
  const ctx = await browser.newContext({ ...devices['iPhone 13'], colorScheme: 'dark', serviceWorkers: 'block' });
  await ctx.addInitScript(() => localStorage.setItem('steentijdatlas.thema', 'dark'));
  await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  const pg = await ctx.newPage();
  const fout = []; pg.on('pageerror', e => fout.push(e.message));
  const perioden = JSON.parse(await readFile(join(ROOT, 'data/classificatie.json'))).perioden.map(p => p.id);
  // oude opslag: alle perioden aangetikt
  await pg.goto(BASIS + 'index.html');
  await pg.evaluate(ps => localStorage.setItem('steentijdatlas.filters.v1', JSON.stringify({ perioden: ps, status: ['A', 'B', 'C', 'O'] })), perioden);
  await pg.reload();
  await pg.waitForFunction(() => Number(document.querySelector('#kaartvlak')?.dataset.getekend) > 0);
  ok(await pg.evaluate(() => JSON.parse(localStorage.getItem('steentijdatlas.filters.v1')).perioden.length) === 0, 'oude opslag met alle perioden aan wordt genormaliseerd tot geen periodefilter');
  ok(Number(await pg.getAttribute('#kaartvlak', 'data-getekend')) === metLocatie, `na laden met oude opslag: alle ${metLocatie} gebieden met locatie op de kaart`);
  await pg.evaluate(() => { location.hash = 'filters'; }); await pg.waitForSelector('#flt');
  const telTekst = async () => (await pg.locator('#teller b').textContent()).replace(/\D/g, '');
  ok(await telTekst() === String(gebieden.length), `filters: ${gebieden.length} van ${gebieden.length} zichtbaar`);
  ok(await pg.getAttribute('[data-per="alle"]', 'aria-pressed') === 'true', 'periode: chip "Alle" staat aan');
  // één periode kiezen, dan alle andere erbij
  for (const p of perioden) await pg.click(`[data-per="${p}"]`);
  ok(await telTekst() === String(gebieden.length) && await pg.getAttribute('[data-per="alle"]', 'aria-pressed') === 'true', 'alle perioden aangetikt: weer alle gebieden zichtbaar en "Alle" aan');
  await pg.click(`[data-per="${perioden[2]}"]`);
  const n1 = Number(await telTekst());
  ok(n1 > 0 && n1 < gebieden.length && /gekozen periode/.test(await pg.locator('#teller').textContent()), `één periode: ${n1} zichtbaar, teller zegt dat de periode filtert`);
  // gekozen en niet-gekozen chip zien er duidelijk anders uit (donker)
  const stijl = sel => pg.$eval(sel, e => { const c = getComputedStyle(e); return { bg: c.backgroundColor, kleur: c.color, voor: getComputedStyle(e, '::before').content }; });
  const aan = await stijl(`[data-per="${perioden[2]}"]`), uit = await stijl(`[data-per="${perioden[0]}"]`);
  const lum = s => { const [r, g, b] = s.match(/[\d.]+/g).map(Number).map(v => v / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
  const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
  ok(aan.bg !== uit.bg && contrast(aan.bg, uit.bg) >= 3, `gekozen chip heeft een duidelijk andere achtergrond in donker (contrast ${contrast(aan.bg, uit.bg).toFixed(1)})`);
  ok(contrast(aan.bg, aan.kleur) >= 4.5, `tekst op een gekozen chip is goed leesbaar (contrast ${contrast(aan.bg, aan.kleur).toFixed(1)})`);
  ok(aan.voor !== 'none' && uit.voor === 'none', 'gekozen chip heeft een vinkje');
  ok(await pg.getAttribute('[data-cat="cat1"]', 'aria-pressed') === 'true' && (await stijl('[data-cat="cat1"]')).bg === aan.bg, 'soort gebied: gekozen chip in dezelfde duidelijke stijl');
  await pg.click('[data-per="alle"]');
  ok(await telTekst() === String(gebieden.length), '"Alle" zet het periodefilter weer uit');
  ok(await pg.evaluate(() => [...document.querySelectorAll('#flt .chip')].every(e => e.getBoundingClientRect().height >= 44)), 'alle filterchips minstens 44 px hoog');
  ok(fout.length === 0, `geen scriptfouten${fout.length ? ': ' + fout.join(' | ') : ''}`);
  await ctx.close();
}

// bronnenbewaking: een bron met een kapotte link krijgt een rustig kenmerk
console.log('\n— Bronnen: kapotte link (iPhone 13)');
{
  const ruwB = JSON.parse(await readFile(join(ROOT, 'data/bronnen.json')));
  ok(/ram-276/.test(ruwB.find(b => b.id === 'B-002').url), 'B-002 linkt naar RAM 276 zelf (niet meer naar het PNAS-artikel)');
  ok(!ruwB.some(b => /archisarchief\.cultureelerfgoed\.nl/.test(b.url || '')), 'geen links meer naar archisarchief (certificaatfout)');
  const ctx = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
  await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  await ctx.route('**/data/bronnen.json*', async r => {
    const res = await r.fetch(); const lijst = await res.json();
    lijst.find(b => b.id === 'B-019').linkStatus = { werkt: false, gecontroleerd: '2026-12-12' };
    await r.fulfill({ response: res, json: lijst });
  });
  const pg = await ctx.newPage();
  const pf = []; pg.on('pageerror', e => pf.push(e.message));
  await pg.goto(BASIS + 'index.html#bron-B-019');
  await pg.waitForSelector('.bronpagina h1');
  ok(await pg.locator('.bronpagina .badge.link-kapot').count() === 1, 'bronpagina toont "link werkt niet"');
  await pg.goto(BASIS + 'index.html#bron-B-001');
  await pg.waitForSelector('.bronpagina h1');
  ok(await pg.locator('.bronpagina .badge.link-kapot').count() === 0, 'werkende bron zonder kenmerk');
  await pg.goto(BASIS + 'index.html#bronnen');
  await pg.waitForSelector('#blijst .bron');
  ok(await pg.locator('#blijst .badge.link-kapot').count() === 1, 'bronnenlijst toont het kenmerk één keer');
  ok(pf.length === 0, `geen scriptfouten${pf.length ? ': ' + pf.join(' | ') : ''}`);
  await ctx.close();
}

// 1.26.0: cat4 in de browser: filter op categorie, gebied opent met GMK-bron en meldingen
console.log('\n— Vondstrijke zandgebieden (iPhone 13)');
{
  const vp = JSON.parse(await readFile(join(ROOT, 'data/vindplaatsen.geojson'))).features;
  const c4 = gebieden.filter(f => f.properties.import === 'fase4-vondstrijk');
  const meld = new Map(); for (const f of vp) if (/ARCHIS-[12]-waarneming/.test(f.properties.naam)) meld.set(f.properties.gebied_id, (meld.get(f.properties.gebied_id) || 0) + 1);
  const kies = c4.map(f => f.properties.id).filter(i => meld.get(i) >= 3 && gebieden.find(g => g.properties.id === i).properties.beweringen.some(b => b.status === 'A')).sort()[0];
  const doel = gebieden.find(f => f.properties.id === kies).properties;
  const ctx = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
  await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  const pg = await ctx.newPage();
  const pf = []; pg.on('pageerror', e => pf.push(e.message));
  await pg.goto(BASIS + 'index.html#gebied-' + kies);
  await pg.waitForSelector('#paneel-inhoud h1');
  ok(await pg.locator('#paneel-inhoud h1').textContent().then(t => t.includes(doel.naam)), `cat4-gebied ${kies} opent met zijn naam`);
  await pg.waitForFunction(() => document.querySelector('#kaartvlak')?.dataset.details === 'geladen', null, { timeout: 15000 });
  await pg.waitForTimeout(500);
  ok(await pg.waitForFunction(() => document.querySelector('#kaartvlak').dataset.selectie === 'vlak', null, { timeout: 8000 }).then(() => true, () => false), 'cat4-gebied toont zijn begrenzing uit de geomorfologische kaart');
  const tekst = await pg.locator('#paneel-inhoud').textContent();
  ok(/geomorfologische kaart/.test(tekst) && /BRO Geomorfologische Kaart/.test(tekst + await pg.locator('#paneel-inhoud a.bref').evaluateAll(a => a.map(x => x.title).join(' '))), 'cat4-gebied noemt de geomorfologische kaart (bron GMK) bij de landvorm');
  ok(await pg.locator('.vp, .vindplaats, [data-vp]').count() + (tekst.match(/ARCHIS-[12]-waarneming/g) || []).length >= 3, 'cat4-gebied toont zijn ARCHIS-meldingen als vindplaatsen');
  // filter op categorie 4
  await pg.goto(BASIS + 'index.html#filters');
  await pg.waitForSelector('#flt');
  const voor = Number((/Toon (\d[\d.]*) gebieden/.exec(await pg.locator('#klaar').textContent()) || [])[1]?.replace('.', ''));
  await pg.click('[data-cat="cat4"]');
  const na = Number((/Toon (\d[\d.]*) gebieden/.exec(await pg.locator('#klaar').textContent()) || [])[1]?.replace('.', ''));
  const metLoc = gebieden.filter(f => f.properties.categorie === 'cat4' && (f.geometry || f.bbox)).length;
  ok(voor - na === metLoc && metLoc >= 300, `filter: categorie 4 uitzetten verbergt ${metLoc} gebieden (${voor} naar ${na})`);
  ok(pf.length === 0, `geen scriptfouten${pf.length ? ': ' + pf.join(' | ') : ''}`);
  await ctx.close();
}

// 1.27.0: rivierduinen en donken in de browser: opent met GMK-bron en meldingen, eigen filterknop, legenda
console.log('\n— Rivierduinen en donken (iPhone 13)');
{
  const dk = gebieden.filter(f => f.properties.import === 'fase4-donken');
  const dkSub = gebieden.filter(f => f.properties.subtype === 'rivierduin').length, srSub = gebieden.filter(f => f.properties.subtype === 'stroomrug').length;
  const vp = JSON.parse(await readFile(join(ROOT, 'data/vindplaatsen.geojson'))).features;
  const meld = new Map(); for (const f of vp) if (/ARCHIS-[12]-waarneming/.test(f.properties.naam)) meld.set(f.properties.gebied_id, (meld.get(f.properties.gebied_id) || 0) + 1);
  const kies = dk.map(f => f.properties.id).filter(i => meld.get(i) >= 3).sort()[0];
  const doel = gebieden.find(f => f.properties.id === kies).properties;
  const ctx = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
  await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  const pg = await ctx.newPage();
  const pf = []; pg.on('pageerror', e => pf.push(e.message));
  await pg.goto(BASIS + 'index.html#gebied-' + kies);
  await pg.waitForSelector('#paneel-inhoud h1');
  ok(await pg.locator('#paneel-inhoud h1').textContent().then(t => t.includes(doel.naam)), `rivierduin/donk ${kies} opent met zijn naam`);
  await pg.waitForFunction(() => document.querySelector('#kaartvlak')?.dataset.details === 'geladen', null, { timeout: 15000 });
  const tekst = await pg.locator('#paneel-inhoud').textContent();
  ok(/rivierduin/i.test(tekst) && /BRO Geomorfologische Kaart/.test(tekst + await pg.locator('#paneel-inhoud a.bref').evaluateAll(a => a.map(x => x.title).join(' '))), 'rivierduin/donk noemt de geomorfologische kaart (bron GMK) bij de landvorm');
  ok((tekst.match(/ARCHIS-[12]-waarneming/g) || []).length >= 3, 'rivierduin/donk toont zijn ARCHIS-meldingen als vindplaatsen');
  await pg.goto(BASIS + 'index.html#filters');
  await pg.waitForSelector('#flt');
  const tel = async () => Number((/Toon (\d[\d.]*) gebieden/.exec(await pg.locator('#klaar').textContent()) || [])[1]?.replace('.', ''));
  const voor = await tel();
  ok(await pg.locator('[data-sub="rivierduin"]').count() === 1 && await pg.getAttribute('[data-sub="rivierduin"]', 'aria-pressed') === 'true', 'filters: knop Rivierduin/donk staat standaard aan');
  await pg.click('[data-sub="rivierduin"]');
  ok(voor - await tel() === dkSub && await pg.getAttribute('[data-sub="rivierduin"]', 'aria-pressed') === 'false', `filter: Rivierduin/donk uitzetten verbergt ${dkSub} gebieden en laat de andere cat4-gebieden staan`);
  await pg.click('[data-sub="rivierduin"]');
  ok(await tel() === voor, 'filter: Rivierduin/donk weer aanzetten geeft alle gebieden terug');
  ok(await pg.locator('[data-sub="stroomrug"]').count() === 1 && await pg.getAttribute('[data-sub="stroomrug"]', 'aria-pressed') === 'true', 'filters: knop Stroomrug staat standaard aan');
  await pg.click('[data-sub="stroomrug"]');
  ok(voor - await tel() === srSub && srSub >= 10, `filter: Stroomrug uitzetten verbergt ${srSub} gebieden`);
  await pg.click('[data-sub="stroomrug"]');
  ok(await tel() === voor, 'filter: Stroomrug weer aanzetten geeft alle gebieden terug');
  await pg.goto(BASIS + 'index.html#kaart');
  await pg.waitForSelector('#legendaknop');
  await pg.click('#legendaknop');
  ok(/Rivierduin\/donk/.test(await pg.locator('#legenda-inhoud').textContent()), 'legenda heeft een regel Rivierduin/donk');
  ok(pf.length === 0, `geen scriptfouten${pf.length ? ': ' + pf.join(' | ') : ''}`);
  await ctx.close();
}

// 1.29.0: pingoruïnes en beekdalranden in de browser: een pingoruïne opent met GMK-bron en meldingen, filterknoppen, legenda
console.log('\n— Pingoruïnes en beekdalranden (iPhone 13)');
{
  const wr = gebieden.filter(f => f.properties.import === 'fase4-waterranden');
  const nP = wr.filter(f => f.properties.subtype === 'pingoruine').length, nB = wr.filter(f => f.properties.subtype === 'beekdalrand').length;
  const vp = JSON.parse(await readFile(join(ROOT, 'data/vindplaatsen.geojson'))).features;
  const meld = new Map(); for (const f of vp) if (/ARCHIS-[12]-waarneming/.test(f.properties.naam)) meld.set(f.properties.gebied_id, (meld.get(f.properties.gebied_id) || 0) + 1);
  const kies = wr.filter(f => f.properties.subtype === 'pingoruine').map(f => f.properties.id).filter(i => meld.get(i) >= 3).sort()[0];
  const doel = gebieden.find(f => f.properties.id === kies).properties;
  const ctx = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
  await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  const pg = await ctx.newPage();
  const pf = []; pg.on('pageerror', e => pf.push(e.message));
  await pg.goto(BASIS + 'index.html#gebied-' + kies);
  await pg.waitForSelector('#paneel-inhoud h1');
  ok(await pg.locator('#paneel-inhoud h1').textContent().then(t => t.includes(doel.naam)), `pingoruïne ${kies} opent met zijn naam`);
  await pg.waitForFunction(() => document.querySelector('#kaartvlak')?.dataset.details === 'geladen', null, { timeout: 15000 });
  const tekst = await pg.locator('#paneel-inhoud').textContent();
  ok(/BRO Geomorfologische Kaart/.test(tekst + await pg.locator('#paneel-inhoud a.bref').evaluateAll(a => a.map(x => x.title).join(' '))) && /laagte/i.test(tekst), 'pingoruïne noemt de geomorfologische kaart (bron GMK) bij de landvorm');
  ok((tekst.match(/ARCHIS-[12]-waarneming/g) || []).length >= 3, 'pingoruïne toont zijn ARCHIS-meldingen als vindplaatsen');
  await pg.goto(BASIS + 'index.html#filters');
  await pg.waitForSelector('#flt');
  const tel = async () => Number((/Toon (\d[\d.]*) gebieden/.exec(await pg.locator('#klaar').textContent()) || [])[1]?.replace('.', ''));
  const voor = await tel();
  for (const [id, n, kort] of [['pingoruine', nP, 'Pingoruïne/ven'], ['beekdalrand', nB, 'Beekdalrand']]) {
    ok(await pg.locator(`[data-sub="${id}"]`).count() === 1 && await pg.getAttribute(`[data-sub="${id}"]`, 'aria-pressed') === 'true', `filters: knop ${kort} staat standaard aan`);
    await pg.click(`[data-sub="${id}"]`);
    ok(voor - await tel() === n && await pg.getAttribute(`[data-sub="${id}"]`, 'aria-pressed') === 'false', `filter: ${kort} uitzetten verbergt ${n} gebieden`);
    await pg.click(`[data-sub="${id}"]`);
    ok(await tel() === voor, `filter: ${kort} weer aanzetten geeft alle gebieden terug`);
  }
  await pg.goto(BASIS + 'index.html#kaart');
  await pg.waitForSelector('#legendaknop');
  await pg.click('#legendaknop');
  const leg = await pg.locator('#legenda-inhoud').textContent();
  ok(/Pingoruïne\/ven/.test(leg) && /Beekdalrand/.test(leg), 'legenda heeft regels Pingoruïne/ven en Beekdalrand');
  ok(pf.length === 0, `geen scriptfouten${pf.length ? ': ' + pf.join(' | ') : ''}`);
  await ctx.close();
}

// 1.28.0 deel B: suppleties en zandwinvakken (gegevens)
console.log('\n— Suppleties en zandwinvakken (gegevens)');
{
  const sp = JSON.parse(await readFile(join(ROOT, 'data/suppleties.json'))), wv = JSON.parse(await readFile(join(ROOT, 'data/zandwinvakken.json')));
  const db = sp.items.filter(i => !i.gepland), gp = sp.items.filter(i => i.gepland);
  ok(db.length === 537 && sp.n_db === 537 && gp.length === 22, `1.28.0: ${db.length} suppleties uit de Rijkswaterstaat-database en ${gp.length} geprogrammeerde suppleties`);
  ok(db.every(i => i.d[0] && i.d[0] <= i.d[1] && i.v > 0 && i.g.length >= 1 && i.g.every(([x, y]) => x > 3 && x < 7.3 && y > 51 && y < 53.7) && !i.w), '1.28.0: elke suppletie heeft datum, volume en ligging langs de kust; de database noemt geen winvak, dus ook wij niet');
  ok(gp.every(i => i.w?.length && i.w.every(w => w.n) && /^\d{4}-\d{4}$/.test(i.gepland)), '1.28.0: een winvak staat alleen bij de 22 geprogrammeerde suppleties (bron: suppletieprogramma 2026)');
  const norm = n => n.replace(/[\s\-_]+/g, '').toUpperCase();
  ok(gp.every(i => i.w.every(w => w.i == null || norm(wv.items[w.i].n) === norm(w.n))), '1.28.0: elke koppeling met een winvak-vlak heeft dezelfde naam als in het programma');
  ok(wv.items.length >= 130 && wv.items.every(w => w.n && w.geo && ['Polygon', 'MultiPolygon'].includes(w.geo.type)) && /CC0/.test(wv.bron.licentie), `1.28.0: ${wv.items.length} zandwinvakken met vlak, licentie CC0`);
  ok(/Rijkswaterstaat/i.test(sp.bron.licentie) && sp.bron.url.startsWith('https://') && sp.bron.programma.url.startsWith('https://'), '1.28.0: bronnen en licentie van de suppleties staan in het bestand');
  ok(sp.items.some(i => i.dg?.includes('GB-0009')) && sp.items.some(i => i.dg?.includes('GB-0010')), '1.28.0: suppleties bij de Zandmotor en Maasvlakte 2 verwijzen naar hun Doggerland-gebied');
  ok(sp.items.every(i => i.m.every(n => /^A[12]-\d+$/.test(n))) && sp.items.some(i => i.m.length), '1.28.0: ARCHIS-nummers bij de suppleties (steentijdbewijs binnen 250 m)');
  ok(!/vinder|melder|opdrachtgever/i.test(JSON.stringify(sp) + JSON.stringify(wv)), '1.28.0: geen namen van vinders of melders in de kustbestanden');
}

console.log('\n— Suppleties en zandwinvakken (iPhone 13)');
{
  const ctx = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
  await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  const pg = await ctx.newPage();
  const pf = [], aanvragen = []; pg.on('pageerror', e => pf.push(e.message)); pg.on('request', r => aanvragen.push(r.url()));
  await pg.goto(BASIS + 'index.html#kaart');
  await pg.waitForSelector('.speld, .kgroep', { timeout: 15000 });
  await pg.waitForTimeout(1500);
  ok(!aanvragen.some(u => /suppleties\.json|zandwinvakken\.json|js\/kust\.js/.test(u)), '1.28.0: de kustlagen laden niet bij het opstarten (standaard uit)');
  await pg.goto(BASIS + 'index.html#lagen');
  await pg.waitForSelector('#kust-suppleties');
  ok(!await pg.isChecked('#kust-suppleties') && !await pg.isChecked('#kust-winvakken'), '1.28.0: Suppleties en Zandwinvakken staan standaard uit in Kaartlagen');
  ok(/Suppleties/.test(await pg.locator('#lagenpagina').textContent()) && /Zandwinvakken/.test(await pg.locator('#lagenpagina').textContent()), '1.28.0: Kaartlagen heeft Suppleties en Zandwinvakken');
  await pg.check('#kust-suppleties');
  await pg.waitForFunction(() => document.querySelectorAll('path.kust-s').length >= 559, null, { timeout: 15000 });
  ok(aanvragen.some(u => /suppleties\.json/.test(u)) && !aanvragen.some(u => /zandwinvakken\.json/.test(u)), '1.28.0: aanzetten haalt de suppleties op (de winvakken pas bij een tik of bij die laag)');
  await pg.click('#klaar');
  await pg.waitForSelector('#kaartvlak');
  // een gemeten suppletie: de eerste in het bestand (Walcheren, 1952)
  await pg.locator('path.kust-s').nth(0).dispatchEvent('click');
  await pg.waitForSelector('#kaartje .kust-kaartje', { timeout: 8000 });
  let t = await pg.locator('#kaartje').textContent();
  ok(/1952/.test(t) && /775\.000 m³/.test(t) && /Walcheren/.test(t), '1.28.0: popup van een suppletie toont jaar, volume en kustvak');
  ok(/Zandwinvak: niet genoemd in de open bron/.test(t), '1.28.0: een gemeten suppletie noemt geen winvak (de database zegt dat niet)');
  ok(/ARCHIS|AMK|Geen ARCHIS-melding/.test(t) && /Rijkswaterstaat/.test(t), '1.28.0: popup noemt het steentijdbewijs (of dat er geen is) en de bron');
  // een geprogrammeerde suppletie: Texel Midden met winvak L17I
  await pg.locator('path.kust-s').nth(537).dispatchEvent('click');
  await pg.waitForFunction(() => /zandwinvak/i.test(document.querySelector('#kaartje')?.textContent || '') && /Gepland/.test(document.querySelector('#kaartje')?.textContent || ''), null, { timeout: 8000 });
  t = await pg.locator('#kaartje').textContent();
  ok(/Zand uit zandwinvak L17I/.test(t) && /suppletieprogramma 2026/.test(t), '1.28.0: een geplande suppletie toont zijn winvak met de bron (suppletieprogramma 2026)');
  // legenda
  await pg.click('#kaartje-sluit');
  await pg.click('#legendaknop');
  ok(/Suppleties/.test(await pg.locator('#legenda-inhoud').textContent()), '1.28.0: de legenda heeft een regel voor suppleties als de laag aan staat');
  // de keuze blijft na herladen en de laag komt pas na het eerste beeld
  await pg.goto(BASIS + 'index.html#kaart');
  await pg.reload();
  await pg.waitForSelector('.speld, .kgroep', { timeout: 15000 });
  await pg.waitForFunction(() => document.querySelectorAll('path.kust-s').length >= 559, null, { timeout: 20000 });
  ok(true, '1.28.0: de gekozen laag Suppleties komt na herladen vanzelf terug');
  // winvakken aan: popup noemt de suppleties uit het programma
  await pg.goto(BASIS + 'index.html#lagen');
  await pg.waitForSelector('#kust-winvakken');
  await pg.check('#kust-winvakken');
  await pg.waitForFunction(() => document.querySelectorAll('path.kust-w').length >= 134, null, { timeout: 15000 });
  const wvd = JSON.parse(await readFile(join(ROOT, 'data/zandwinvakken.json')));
  const idx = wvd.items.findIndex(w => w.s.length);
  await pg.click('#klaar');
  await pg.locator('path.kust-w').nth(idx).dispatchEvent('click');
  await pg.waitForSelector('#kaartje .kust-kaartje', { timeout: 8000 });
  t = await pg.locator('#kaartje').textContent();
  ok(/Zandwinvak/.test(t) && /Genoemd in het suppletieprogramma 2026 bij/.test(t) && /CC0/.test(t), '1.28.0: popup van een winvak noemt de suppleties uit het programma en de licentie');
  ok(pf.length === 0, `geen scriptfouten${pf.length ? ': ' + pf.join(' | ') : ''}`);
  await ctx.close();
}

// 1.31.0: archeologische rijksmonumenten en AMK-extra's
console.log("\n— AMK-extra's (gegevens)");
const amkx = JSON.parse(await readFile(join(ROOT, 'data/amk-extra.json')));
{
  const tel = {}; for (const i of amkx.items) tel[i.c] = (tel[i.c] || 0) + 1;
  ok(['nieuw', 'bescherming', 'begrenzing', 'vervallen'].every(k => tel[k] > 0) && Object.keys(tel).length === 4, `1.31.0: vier categorieën in het bestand (${JSON.stringify(tel)})`);
  ok(['nieuw', 'bescherming', 'begrenzing', 'vervallen'].every(k => amkx.aantallen[k] === tel[k]) && amkx.aantallen.rijksmonumenten >= 1400, `1.31.0: aantallen kloppen met de items (${amkx.aantallen.rijksmonumenten} archeologische rijksmonumenten vergeleken)`);
  ok(/CC BY 4\.0/.test(amkx.bron.licentie) && /^\d{4}-\d{2}-\d{2}$/.test(amkx.bron.stand) && amkx.bron.url.startsWith('https://') && /AMK 2014/.test(amkx.bron.vergeleken_met), '1.31.0: bron, licentie en stand staan in het bestand');
  const vl = amkx.items.every(i => ['Polygon', 'MultiPolygon'].includes(i.g.type) && JSON.stringify(i.g.coordinates).match(/-?\d+\.\d+/g).every((v, k) => k % 2 ? +v > 50.5 && +v < 53.8 : +v > 3 && +v < 7.4));
  ok(vl, '1.31.0: elk monument heeft een vlak in Nederland');
  ok(amkx.items.every(i => i.n && i.w && i.w.length > 30 && typeof i.o === 'string'), '1.31.0: elk monument heeft nummer, uitleg wat er veranderde en een omschrijving (kan leeg zijn: dan "Tekst volgt")');
  ok(amkx.items.filter(i => i.c === 'nieuw').every(i => i.a.length === 0) && amkx.items.filter(i => i.c !== 'nieuw').every(i => i.a.length > 0), '1.31.0: "nieuw" heeft geen AMK-terrein in 2014, alle andere groepen wel');
  ok(amkx.items.filter(i => i.c === 'begrenzing').every(i => { const m = /voor (\d+)% overeen/.exec(i.w); return m && +m[1] < 80; }), '1.31.0: "begrenzing gewijzigd" alleen bij minder dan 80% overeenkomst (regel in docs/MELDINGEN.md)');
  ok(amkx.items.filter(i => i.c === 'vervallen').every(i => /niet meer in het Rijksmonumentenregister/.test(i.w) && /geeft geen reden/.test(i.w) && !/gewijzigd|ingetrokken|opgeheven/.test(i.w)), '1.31.0: bij "vervallen" geen reden verzonnen');
  ok(new Set(amkx.items.map(i => i.n)).size === amkx.items.length, '1.31.0: elk rijksmonumentnummer één keer in de laag');
  ok(!/vinder|melder|opdrachtgever|uitvoerder/i.test(JSON.stringify(amkx)), '1.31.0: geen namen van personen of bedrijven in het bestand');
  // rijksmonumenten als vindplaats of aanvulling: niets dubbel, bron één keer
  const rmBron = bronnen.filter(b => /81129-rijksmonumenten/.test(b.url || ''));
  ok(rmBron.length === 1 && rmBron[0].licentie === 'CC BY 4.0', '1.31.0: het Rijksmonumentenregister staat één keer als bron (CC BY 4.0)');
  const vp = JSON.parse(await readFile(join(ROOT, 'data/vindplaatsen.geojson'))).features.map(f => f.properties);
  const rmVp = vp.filter(v => /^RM-\d+$/.test(v.ligging?.bronnen?.[0]?.pagina || ''));
  ok(rmVp.length >= 3 && new Set(rmVp.map(v => v.ligging.bronnen[0].pagina + v.gebied_id)).size === rmVp.length, `1.31.0: ${rmVp.length} nieuwe vindplaatsen uit het register, geen dubbele`);
  ok(rmVp.every(v => v.ligging.bronnen[0].id === rmBron[0].id), '1.31.0: vindplaatsen uit het register verwijzen naar de registerbron (RM-<nummer>)');
  ok(rmVp.every(v => !vp.some(w => w !== v && w.gebied_id === v.gebied_id && new RegExp('rijksmonument ' + v.ligging.bronnen[0].pagina.slice(3) + '\\b').test(w.naam))), '1.31.0: een register-vindplaats staat niet óók al onder een andere naam in hetzelfde gebied');
  const amkVp = vp.filter(v => /AMK-terrein \d+/.test(v.naam));
  const rmBij = amkVp.filter(v => /rijksmonument \d+ \(Rijksmonumentenregister, RCE, stand/.test(v.opmerking || ''));
  ok(rmBij.length >= 150, `1.31.0: ${rmBij.length} bestaande AMK-vindplaatsen zijn bijgewerkt met hun rijksmonumentnummer (geen nieuwe vindplaats ernaast)`);
  const metRm = gebieden.flatMap(g => g.properties.beweringen || []).filter(b => b.bronnen?.some(r => /^RM-\d+$/.test(r.pagina || '')));
  ok(metRm.length >= 150 && metRm.every(b => /Omschrijving in het register: „/.test(b.tekst)), `1.31.0: ${metRm.length} beweringen noemen de registeromschrijving letterlijk`);
}

console.log("\n— AMK-extra's (iPhone 13)");
{
  const ctx = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
  await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  const pg = await ctx.newPage();
  const pf = [], aanvragen = []; pg.on('pageerror', e => pf.push(e.message)); pg.on('request', r => aanvragen.push(r.url()));
  await pg.goto(BASIS + 'index.html#kaart');
  await pg.waitForSelector('.speld, .kgroep', { timeout: 15000 });
  await pg.waitForTimeout(1500);
  ok(!aanvragen.some(u => /amk-extra\.json|js\/amkextra\.js/.test(u)), "1.31.0: de laag AMK-extra's laadt niet bij het opstarten (lazy)");
  await pg.goto(BASIS + 'index.html#lagen');
  await pg.waitForSelector('#extra-amkextra');
  ok(!await pg.isChecked('#extra-amkextra'), "1.31.0: AMK-extra's staat standaard uit in Kaartlagen");
  ok(/AMK-extra's \(nieuw of gewijzigd sinds 2014\)/.test(await pg.locator('#lagenpagina').textContent()), "1.31.0: Kaartlagen heeft de regel AMK-extra's");
  await pg.check('#extra-amkextra');
  await pg.waitForFunction(n => document.querySelectorAll('path.amkx').length >= n, amkx.items.length, { timeout: 15000 });
  ok(aanvragen.some(u => /amk-extra\.json/.test(u)), "1.31.0: aanzetten haalt amk-extra.json op");
  await pg.click('#klaar');
  await pg.waitForSelector('#kaartvlak');
  for (const c of ['nieuw', 'bescherming', 'begrenzing', 'vervallen']) {
    const i = amkx.items.findIndex(x => x.c === c), it = amkx.items[i];
    await pg.locator('path.amkx-t').nth(i).dispatchEvent('click');
    await pg.waitForSelector('#kaartje .amkx-kaartje', { timeout: 8000 });
    const t = await pg.locator('#kaartje').textContent(), nm = { nieuw: 'Nieuw na 2014', bescherming: 'Bescherming gewijzigd', begrenzing: 'Begrenzing gewijzigd', vervallen: 'Vervallen' }[c];
    ok(t.includes(String(it.n)) && t.includes(nm) && t.includes(it.w.slice(0, 40)), `1.31.0: popup ${c}: monumentnummer, categorie en wat er veranderde`);
    const links = await pg.locator('#kaartje a').evaluateAll(a => a.map(x => x.href));
    ok(c === 'vervallen' ? links.some(h => /80257-archeologische/.test(h)) && !links.some(h => /monumentenregister\.cultureelerfgoed\.nl\/monumenten\//.test(h)) : links.some(h => h.endsWith('/monumenten/' + it.n)), `1.31.0: popup ${c}: ${c === 'vervallen' ? 'link naar de AMK (het register kent het nummer niet meer)' : 'link naar het register'}`);
    if (it.o) ok(t.includes('„' + it.o.slice(0, 30)), `1.31.0: popup ${c}: omschrijving letterlijk uit de bron`);
    ok(/CC BY 4\.0/.test(t) && new RegExp('stand ' + amkx.bron.stand.split('-').reverse().join('-')).test(t), `1.31.0: popup ${c}: bron, licentie en stand`);
    await pg.click('#kaartje-sluit');
  }
  await pg.click('#legendaknop');
  const leg = await pg.locator('#legenda-inhoud').textContent();
  ok(['Nieuw na 2014', 'Bescherming gewijzigd', 'Begrenzing gewijzigd', 'Vervallen'].every(k => leg.includes(k)) && leg.includes(`(${amkx.aantallen.nieuw})`), "1.31.0: legenda met de vier categorieën en aantallen");
  await pg.click('#legenda-sluit');
  // blijft na herladen, en de resetknop zet hem uit
  await pg.reload();
  await pg.waitForSelector('.speld, .kgroep', { timeout: 15000 });
  await pg.waitForFunction(n => document.querySelectorAll('path.amkx').length >= n, amkx.items.length, { timeout: 20000 });
  ok(true, "1.31.0: de gekozen laag komt na herladen vanzelf terug (na het eerste beeld)");
  await pg.click('#resetknop');
  await pg.waitForFunction(() => document.querySelectorAll('path.amkx').length === 0, null, { timeout: 5000 });
  ok(true, "1.31.0: de resetknop zet AMK-extra's uit");
  ok(pf.length === 0, `geen scriptfouten${pf.length ? ': ' + pf.join(' | ') : ''}`);
  await ctx.close();
}

// 1.32.0: ARCHIS 2-onderzoeken, "onderzocht zonder steentijdmelding"
console.log("\n— Onderzocht zonder steentijdmelding (gegevens)");
const onzIdx = JSON.parse(await readFile(join(ROOT, 'data/onderzocht/index.json')));
const onzTegels = new Map();
for (const t of onzIdx.tegels) onzTegels.set(t, JSON.parse(await readFile(join(ROOT, `data/onderzocht/${t}.json`))));
const onzPol = [];   // {t, j, lon[], lat[]}
for (const [naam, d] of onzTegels) {
  let k = 0, [x, y] = [0, 0];
  for (let i = 0; i < d.n.length; i++) {
    x = d.o[0]; y = d.o[1]; const lon = [], lat = [];
    for (let q = 0; q < d.n[i]; q++) { x += d.v[k++]; y += d.v[k++]; lon.push(x / 1e5); lat.push(y / 1e5); }
    onzPol.push({ t: d.a[i] >> 4, j: d.a[i] & 15, lon, lat, tegel: naam });
  }
}
const inVlak = (p, lon, lat) => { let a = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > lat) !== (p[j][1] > lat) && lon < (p[j][0] - p[i][0]) * (lat - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) a = !a; return a; };
{
  const A = onzIdx.aantallen, pt = A.per_type;
  ok(onzIdx.types.join() === 'boring,proefsleuf,opgraving,kartering' && onzIdx.jaar0 === 2002 && onzIdx.jaar1 === 2015, '1.32.0: alleen veldonderzoek (boring, proefsleuf, opgraving, kartering), 2002 t/m 2015; geen bureauonderzoek in de laag');
  ok(A.veldonderzoeken === A.met_steentijdmelding + A.zonder_steentijdmelding && Object.values(pt).reduce((s, v) => s + v.totaal, 0) === A.veldonderzoeken && Object.values(pt).every(v => v.totaal === v.met + v.zonder), `1.32.0: aantallen kloppen (${A.veldonderzoeken} veldonderzoeken: ${A.met_steentijdmelding} met en ${A.zonder_steentijdmelding} zonder steentijdmelding)`);
  ok(onzPol.length >= A.zonder_steentijdmelding && onzPol.length < A.zonder_steentijdmelding * 1.05, `1.32.0: ${onzPol.length} omtrekken in ${onzIdx.tegels.length} tegels voor ${A.zonder_steentijdmelding} onderzoeken zonder steentijdmelding (alleen die staan in de laag)`);
  ok(onzPol.every(p => p.t >= 0 && p.t <= 3 && p.j >= 0 && p.j <= 13 && p.lon.length >= 3 && p.lon.every(v => v > 3 && v < 7.4) && p.lat.every(v => v > 50.7 && v < 53.7)), '1.32.0: elke omtrek heeft type, jaar 2002–2015 en ligt in Nederland');
  ok(onzPol.every(p => { const c = onzIdx.cel, o = onzIdx.oorsprong, mx = p.lon.reduce((s, v) => s + v, 0) / p.lon.length, my = p.lat.reduce((s, v) => s + v, 0) / p.lat.length, e = 3e-5; const cel = (x, y) => `${Math.floor((x - o[0]) / c[0])}_${Math.floor((y - o[1]) / c[1])}`; return [cel(mx, my), cel(mx - e, my - e), cel(mx + e, my + e), cel(mx - e, my + e), cel(mx + e, my - e)].includes(p.tegel); }), '1.32.0: elke omtrek zit in de tegel van zijn middelpunt');
  ok(onzIdx.bron.licentie === 'CC0 1.0' && /10\.17026\/DANS-Z59-VTS9/.test(onzIdx.bron.doi) && onzIdx.bron.afstand_m === 100, '1.32.0: bron, licentie (CC0 1.0), doi en afstand van 100 m staan in het bestand');
  const alles = JSON.stringify(onzIdx) + [...onzTegels.values()].map(d => JSON.stringify(Object.keys(d))).join('');
  ok(!/uitvoerder|opdrachtgever|projectleider|vinder|melder|toponiem/i.test(alles), '1.32.0: geen namen van uitvoerders, opdrachtgevers of personen en geen toponiemen in de bestanden');
  const gz = await import('node:zlib'); let tot = 0, mx = 0;
  for (const t of onzIdx.tegels) { const n = gz.gzipSync(await readFile(join(ROOT, `data/onderzocht/${t}.json`))).length; tot += n; mx = Math.max(mx, n); }
  ok(mx < 40000 && tot < 650000, `1.32.0: tegels compact: totaal ${Math.round(tot / 1024)} KB gzip, grootste ${Math.round(mx / 1024)} KB`);
  // gebiedsregel
  const metO = gebieden.filter(f => f.properties.onderzoek);
  ok(metO.length > 500 && metO.every(f => f.properties.onderzoek.periode === '2002-2015' && f.properties.onderzoek.veld > 0 && f.properties.onderzoek.steentijd >= 0 && f.properties.onderzoek.steentijd <= f.properties.onderzoek.veld), `1.32.0: ${metO.length} gebieden hebben onderzoeksgegevens (steentijd ≤ veld, alleen als er onderzoeken zijn)`);
  const det = JSON.parse(await readFile(join(ROOT, 'data/gebieden-details.json')));
  ok(metO.every(f => JSON.stringify(det[f.properties.id].onderzoek) === JSON.stringify(f.properties.onderzoek)), '1.32.0: de gebiedsregel staat in gebieden-details.json (niet in de kern: eerste scherm blijft licht)');
}

console.log("\n— Onderzocht zonder steentijdmelding (iPhone 13)");
{
  // een omtrek buiten alle gebieden, middelgroot (om te tikken)
  const vl = gebieden.filter(f => f.geometry && f.geometry.type !== 'Point').map(f => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map(pg => pg[0]));
  const buitenGebied = (lon, lat) => !vl.some(ps => ps.some(r => inVlak(r, lon, lat)));
  const kand = onzPol.filter(p => { const w = Math.max(...p.lon) - Math.min(...p.lon), h = Math.max(...p.lat) - Math.min(...p.lat); return w > .0012 && w < .004 && h > .0008 && h < .003; });
  const dicht = p => { const mx = p.lon.reduce((s, v) => s + v, 0) / p.lon.length, my = p.lat.reduce((s, v) => s + v, 0) / p.lat.length; return [mx, my]; };
  const gekozen = kand.find(p => { const [x, y] = dicht(p); return inVlak(p.lon.map((v, i) => [v, p.lat[i]]), x, y) && buitenGebied(x, y); });
  const [clon, clat] = dicht(gekozen);
  const ctx = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
  await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  const pg = await ctx.newPage();
  const pf = [], aanvragen = []; pg.on('pageerror', e => pf.push(e.message)); pg.on('request', r => aanvragen.push(r.url()));
  await pg.goto(BASIS + 'index.html#kaart');
  await pg.waitForSelector('.speld, .kgroep', { timeout: 15000 });
  await pg.waitForTimeout(1500);
  ok(!aanvragen.some(u => /data\/onderzocht\/|js\/onderzocht\.js/.test(u)), '1.32.0: de laag Onderzocht laadt niet bij het opstarten (lazy)');
  await pg.goto(BASIS + 'index.html#lagen');
  await pg.waitForSelector('#extra-onderzocht');
  ok(!await pg.isChecked('#extra-onderzocht'), '1.32.0: "Onderzocht zonder steentijdmelding" staat standaard uit in Kaartlagen');
  await pg.evaluate(() => { window.__kaart.setZoom(8.5, { animate: false }); });
  await pg.check('#extra-onderzocht');
  await pg.waitForFunction(() => document.querySelector('.onz-canvas'), null, { timeout: 15000 });
  await pg.waitForTimeout(800);
  ok(aanvragen.some(u => /onderzocht\/index\.json/.test(u)) && !aanvragen.some(u => /data\/onderzocht\/\d+_\d+\.json/.test(u)), '1.32.0: aanzetten haalt alleen de index op; onder zoom 11 geen tegels');
  await pg.click('#klaar'); await pg.waitForSelector('#kaartvlak');
  await pg.evaluate(([la, lo]) => { window.__kaart.setView([la, lo], 15, { animate: false }); }, [clat, clon]);
  await pg.waitForFunction(() => +document.getElementById('kaartvlak').dataset.onderzocht > 0, null, { timeout: 15000 });
  const tegelAanv = aanvragen.filter(u => /data\/onderzocht\/\d+_\d+\.json/.test(u));
  ok(tegelAanv.length >= 1 && tegelAanv.length <= 6, `1.32.0: inzoomen haalt alleen de tegels in beeld op (${tegelAanv.length} van ${onzIdx.tegels.length})`);
  // arcering: weinig pixels gevuld (de kaart eronder blijft zichtbaar), wel iets getekend
  const dek = await pg.evaluate(() => { const c = document.querySelector('.onz-canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++; return n / (d.length / 4); });
  ok(dek > 0.0002 && dek < 0.35, `1.32.0: lichte arcering, de kaart blijft zichtbaar (${(dek * 100).toFixed(1)}% van de pixels beschilderd)`);
  // tik op de omtrek: popup
  const vak = await pg.locator('#kaartvlak').boundingBox();
  await pg.mouse.click(vak.x + vak.width / 2, vak.y + vak.height / 2);
  await pg.waitForSelector('#kaartje .onz-kaartje', { timeout: 8000 });
  const t = await pg.locator('#kaartje').textContent();
  ok(t.includes(String(2002 + gekozen.j)) && /Veldonderzoek/.test(t) && new RegExp({ 0: 'Booronderzoek', 1: 'Proefputten', 2: 'Opgraving', 3: 'Veldkartering' }[gekozen.t]).test(t), `1.32.0: popup toont type en jaar van het onderzoek (${2002 + gekozen.j})`);
  ok(/Geen steentijdvondst gemeld in ARCHIS 2 \(2002–2015\)/.test(t) && /niet gemeld is niet hetzelfde als niet aanwezig/i.test(t) && /CC0/.test(t), '1.32.0: popup zegt eerlijk "geen steentijdvondst gemeld" en "niet gemeld is niet hetzelfde als niet aanwezig", met bron en licentie');
  await pg.click('#kaartje-sluit');
  await pg.click('#legendaknop');
  ok(/Veldonderzoek 2002–2015 zonder steentijdmelding/.test(await pg.locator('#legenda-inhoud').textContent()), '1.32.0: legenda heeft een regel voor de laag');
  await pg.click('#legenda-sluit');
  // uitzoomen: niets getekend en geen nieuwe tegels
  const voor = aanvragen.filter(u => /data\/onderzocht\//.test(u)).length;
  await pg.evaluate(() => { window.__kaart.setZoom(9, { animate: false }); }); await pg.waitForTimeout(800);
  ok(await pg.evaluate(() => document.getElementById('kaartvlak').dataset.onderzocht) === '0' && aanvragen.filter(u => /data\/onderzocht\//.test(u)).length === voor, '1.32.0: onder zoom 11 geen omtrekken en geen extra aanvragen');
  // blijft na herladen; reset zet hem uit
  await pg.reload();
  await pg.waitForSelector('.speld, .kgroep', { timeout: 15000 });
  await pg.waitForFunction(() => document.querySelector('.onz-canvas'), null, { timeout: 20000 });
  ok(true, '1.32.0: de gekozen laag komt na herladen vanzelf terug');
  await pg.click('#resetknop');
  await pg.waitForFunction(() => !document.querySelector('.onz-canvas'), null, { timeout: 5000 });
  ok(true, '1.32.0: de resetknop zet de laag uit');
  // gebiedsregel
  const metReg = gebieden.find(f => f.properties.onderzoek && f.properties.onderzoek.veld > 1 && f.properties.onderzoek.steentijd > 0 && f.properties.registratie !== 'afgeleid') || gebieden.find(f => f.properties.onderzoek && f.properties.onderzoek.veld > 1);
  const zonder = gebieden.find(f => !f.properties.onderzoek && f.geometry);
  await pg.goto(BASIS + 'index.html#gebied-' + metReg.properties.id);
  await pg.waitForSelector('.onderzoek-regel', { timeout: 15000 });
  const o = metReg.properties.onderzoek, tr = await pg.locator('.onderzoek-regel').textContent();
  ok(tr.includes(`Onderzoek 2002–2015: ${o.veld} veldonderzoeken, waarvan ${o.steentijd} met steentijdmelding`), `1.32.0: gebiedspagina: "Onderzoek 2002–2015: ${o.veld} veldonderzoeken, waarvan ${o.steentijd} met steentijdmelding"`);
  await pg.goto(BASIS + 'index.html#gebied-' + zonder.properties.id);
  await pg.waitForSelector('.lead', { timeout: 15000 }); await pg.waitForTimeout(1500);
  ok(await pg.locator('.onderzoek-regel').count() === 0, '1.32.0: gebiedspagina zonder onderzoeken heeft de regel niet');
  ok(pf.length === 0, `geen scriptfouten${pf.length ? ': ' + pf.join(' | ') : ''}`);
  await ctx.close();
}


// 1.33.0: museumvondsten (Europeana / Collectie Nederland)
console.log('\n— Museumvondsten (iPhone 13)');
const gz = await import('node:zlib');
const musText = await readFile(join(ROOT, 'data/musea.json'), 'utf8');
const musea = JSON.parse(musText);
const museaKlein = JSON.parse(await readFile(join(ROOT, 'data/musea-gebieden.json'), 'utf8'));
{
  const alle = musea.groepen.flatMap(g => g.o);
  ok(musea.groepen.length > 150 && alle.length === musea.telling['op de kaart'], `1.33.0: ${musea.groepen.length} groepen met samen ${alle.length} voorwerpen (telling klopt)`);
  ok(musea.groepen.every(g => g.x > 3 && g.x < 7.3 && g.y > 50.7 && g.y < 53.6 && ['p', 'g'].includes(g.k)), '1.33.0: alle groepen liggen in Nederland, als woonplaats (p) of gemeente (g)');
  ok(musea.telling['zonder coordinaat'] > 0 && musea.telling['op de kaart'] + musea.telling['zonder coordinaat'] === musea.telling.totaal, `1.33.0: voorwerpen zonder coördinaat staan niet op de kaart maar worden wel geteld (${musea.telling['zonder coordinaat']})`);
  const toegestaan = new Set(['CC BY 4.0', 'CC BY-SA 4.0', 'Public Domain Mark', 'CC0']);
  ok(musea.licenties.every(l => toegestaan.has(l.n)) && alle.every(o => (o[6] === '') === (o[7] === -1) && (o[6] === '' || /^[0-9a-f]{32}$/.test(o[6]))), '1.33.0: foto alleen met licentie CC0, PDM, CC BY of CC BY-SA (en een md5 voor de miniatuur)');
  ok(alle.filter(o => o[6]).length > 3000 && alle.some(o => !o[6]), `1.33.0: ${alle.filter(o => o[6]).length} voorwerpen met foto, ${alle.filter(o => !o[6]).length} zonder`);
  ok(!/Meuldijk|Collectie (?!Nederland)[A-Z]|schenk|\berve\b|Hannie|Kuipers|Danelaar|Stegeman|vinder|verzamel/i.test(musText), '1.33.0: geen namen van personen, vinders of schenkers in de gegevens');
  ok(gz.gzipSync(musText).length < 200 * 1024, `1.33.0: musea.json klein genoeg (${Math.round(gz.gzipSync(musText).length / 1024)} KB gzip); geen foto's in de repo`);
  const gk = Object.entries(museaKlein.gebieden);
  ok(gk.length > 50 && gk.every(([, l]) => l.every(([i, d]) => musea.groepen[i].k === 'p' && d >= 0 && d <= 1000)), `1.33.0: ${gk.length} gebieden hebben museumvondsten uit de omgeving (alleen woonplaatsen, ≤ 1 km)`);
}
{
  const ctx = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
  await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  const pg = await ctx.newPage();
  const pf = [], aanvragen = []; pg.on('pageerror', e => pf.push(e.message)); pg.on('request', r => aanvragen.push(r.url()));
  await pg.goto(BASIS + 'index.html#kaart');
  await pg.waitForSelector('.speld, .kgroep', { timeout: 15000 });
  await pg.waitForTimeout(1500);
  ok(!aanvragen.some(u => /data\/musea|js\/musea\.js/.test(u)), '1.33.0: de laag Museumvondsten laadt niet bij het opstarten (lazy)');
  await pg.goto(BASIS + 'index.html#lagen');
  await pg.waitForSelector('#extra-musea');
  ok(!await pg.isChecked('#extra-musea'), '1.33.0: Museumvondsten staat standaard uit in Kaartlagen');
  await pg.check('#extra-musea');
  await pg.waitForFunction(n => document.querySelectorAll('path.mus-punt').length >= n, musea.groepen.length, { timeout: 15000 });
  ok(aanvragen.some(u => /data\/musea\.json/.test(u)), '1.33.0: aanzetten haalt musea.json op');
  await pg.click('#klaar'); await pg.waitForSelector('#kaartvlak');
  // een groep met veel voorwerpen en foto's: kaartje, dan de pagina met de lijst
  const i = musea.groepen.findIndex(g => g.k === 'p' && g.o.length > 100 && g.o.filter(o => o[6]).length > 100), g = musea.groepen[i];
  await pg.locator('path.mus-tik').nth(i).dispatchEvent('click');
  await pg.waitForSelector('#kaartje .mus-kaartje', { timeout: 8000 });
  const kt = await pg.locator('#kaartje').textContent();
  ok(kt.includes(g.n) && kt.includes('± woonplaats') && kt.includes(`${g.o.length.toLocaleString('nl-NL')} voorwerpen`) && /niet de vindplek/.test(kt) && /CC0/.test(kt), `1.33.0: kaartje ${g.n}: naam, ± woonplaats, aantal, "niet de vindplek", licentie`);
  await pg.click('#kaartje .kaartje-meer');
  await pg.waitForSelector('.mus-item', { timeout: 8000 });
  ok(await pg.locator('.mus-item').count() === 40 && await pg.locator('#mus-meer').count() === 1, '1.33.0: pagina toont eerst 40 voorwerpen met "Toon meer"');
  const eerste = await pg.locator('.mus-item').first().textContent();
  ok(/Periode volgens het museum/.test(eerste) && /inventarisnummer/.test(eerste) && /Foto: Rijksmuseum van Oudheden/.test(eerste) && /CC BY 4\.0/.test(eerste) && /maker niet vermeld/.test(eerste), '1.33.0: voorwerp: titel, periode, museum, inventarisnummer, foto-bronvermelding met licentie');
  const bron = await pg.locator('.mus-item a.mus-link').first().getAttribute('href');
  ok(/^https:\/\//.test(bron) && g.o.some(o => o[5] === bron), '1.33.0: voorwerp linkt naar het object bij het museum');
  ok(aanvragen.some(u => /^https:\/\/api\.europeana\.eu\/thumbnail\/v3\/200\/[0-9a-f]{32}$/.test(u)), "1.33.0: foto wordt gehotlinkt naar de Europeana-miniatuur, niet uit de repo");
  for (let k = 0; k < 40; k += 4) { await pg.evaluate(k => { document.querySelectorAll('.mus-item')[k].scrollIntoView(); }, k); await pg.waitForTimeout(120); }   // foto's laden lui: eerst alles in beeld laten komen
  await pg.waitForFunction(() => document.querySelectorAll('.mus-item img').length === 0, null, { timeout: 8000 }).catch(() => {});
  ok(await pg.locator('.mus-item img').count() === 0 && await pg.locator('.mus-lijst .mus-foto.leeg').count() === 40, '1.33.0: zonder verbinding verdwijnt de foto en blijft een nette lege plek (geen scriptfout)');
  await pg.click('#mus-meer'); await pg.waitForTimeout(300);
  ok(await pg.locator('.mus-item').count() === 100, '1.33.0: "Toon meer" voegt 60 voorwerpen toe');
  // een groep zonder foto's (Museon): tekst over de ontbrekende foto
  const gz0 = musea.groepen.findIndex(x => x.o.some(o => !o[6]) && x.o.length < 40);
  await pg.goto(BASIS + 'index.html#museum-' + gz0);
  await pg.waitForSelector('.mus-item', { timeout: 8000 });
  ok(/Geen foto/.test(await pg.locator('.mus-lijst').textContent()), '1.33.0: voorwerp zonder vrije foto zegt "Geen foto"');
  // gemeente-groep: ± gemeente en open ring
  const ig = musea.groepen.findIndex(x => x.k === 'g');
  await pg.goto(BASIS + 'index.html#museum-' + ig);
  await pg.waitForSelector('.mus-item', { timeout: 8000 });
  ok(/± gemeente/.test(await pg.locator('.lead').textContent()), '1.33.0: gemeente-groep heet "± gemeente"');
  await pg.goto(BASIS + 'index.html#museum-9999');
  await pg.waitForFunction(() => /staat niet bij de museumvondsten/.test(document.querySelector('#paneel-inhoud').textContent), null, { timeout: 8000 });
  ok(/staat niet bij de museumvondsten/.test(await pg.locator('#paneel-inhoud').textContent()), '1.33.0: onbekend museumadres geeft een nette melding');
  // legenda
  await pg.goto(BASIS + 'index.html#kaart');
  await pg.waitForFunction(n => document.querySelectorAll('path.mus-punt').length >= n, musea.groepen.length, { timeout: 15000 });
  if (await pg.locator('#kaartje-sluit').isVisible()) await pg.click('#kaartje-sluit');
  await pg.click('#legendaknop');
  ok(/Voorwerpen per woonplaats/.test(await pg.locator('#legenda-inhoud').textContent()), '1.33.0: legenda heeft een regel voor de laag');
  await pg.click('#legenda-sluit');
  // gebiedsblok
  const [gid, lijst] = Object.entries(museaKlein.gebieden)[0];
  await pg.goto(BASIS + 'index.html#gebied-' + gid);
  await pg.waitForSelector('#museumblok h2', { timeout: 15000 });
  const bt = await pg.locator('#museumblok').textContent();
  ok(/Museumvondsten uit de omgeving/.test(bt) && /precieze vindplek is onbekend/.test(bt) && /hoogstens 1 km/.test(bt) && bt.includes(musea.groepen[lijst[0][0]].n), `1.33.0: gebiedspagina ${gid}: blok "Museumvondsten uit de omgeving" met de onbekende vindplek vermeld`);
  await pg.locator('#museumblok a').first().click();
  await pg.waitForSelector('.mus-item', { timeout: 8000 });
  ok(true, '1.33.0: het blok linkt naar de lijst met voorwerpen');
  const zonderId = gebieden.find(f => f.geometry && !museaKlein.gebieden[f.properties.id] && f.properties.registratie !== 'afgeleid').properties.id;
  await pg.goto(BASIS + 'index.html#gebied-' + zonderId);
  await pg.waitForSelector('.lead', { timeout: 15000 }); await pg.waitForTimeout(1200);
  ok(await pg.locator('#museumblok h2').count() === 0, '1.33.0: gebiedspagina zonder museumvondsten in de buurt heeft het blok niet');
  // blijft na herladen; reset zet uit
  await pg.goto(BASIS + 'index.html#kaart');
  await pg.reload();
  await pg.waitForSelector('.speld, .kgroep', { timeout: 15000 });
  await pg.waitForFunction(n => document.querySelectorAll('path.mus-punt').length >= n, musea.groepen.length, { timeout: 20000 });
  ok(true, '1.33.0: de gekozen laag komt na herladen vanzelf terug');
  await pg.click('#resetknop');
  await pg.waitForFunction(() => document.querySelectorAll('path.mus-punt').length === 0, null, { timeout: 5000 });
  ok(true, '1.33.0: de resetknop zet de laag uit');
  ok(pf.length === 0, `geen scriptfouten${pf.length ? ': ' + pf.join(' | ') : ''}`);
  await ctx.close();
}


// 1.37.0: museumfoto's als kleine plaatjes
console.log('\n— Museumfoto\'s (iPhone 13)');
{
  ok(museaKlein.groepen.every((k, i) => k[3] === musea.groepen[i].o.filter(o => o[6] && o[7] >= 0).length), '1.37.0: musea-gebieden.json heeft per groep het aantal voorwerpen met vrije foto');
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const [gid, lijst] = Object.entries(museaKlein.gebieden).find(([, l]) => l.some(([i]) => museaKlein.groepen[i][3] > 8));
  const verwacht = lijst.reduce((t, [i]) => t + Math.min(8, museaKlein.groepen[i][3]), 0);
  const ctx = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
  await ctx.route(/^https?:\/\/(?!localhost)/, r => /api\.europeana\.eu\/thumbnail/.test(r.request().url()) ? r.fulfill({ status: 200, contentType: 'image/png', body: PNG }) : r.abort());
  const pg = await ctx.newPage();
  const pf = []; pg.on('pageerror', e => pf.push(e.message));
  await pg.goto(BASIS + 'index.html#gebied-' + gid);
  await pg.waitForSelector('#museumblok h2', { timeout: 15000 });
  await pg.locator('#museumblok').scrollIntoViewIfNeeded();
  await pg.waitForFunction(n => document.querySelectorAll('#museumblok .mus-thumb img').length === n, verwacht, { timeout: 15000 });
  ok(true, `1.37.0: gebiedspagina ${gid}: ${verwacht} foto's in het blok (hoogstens 8 per plaats)`);
  const maten = await pg.$$eval('#museumblok .mus-thumb', els => els.map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
  ok(maten.every(([w, h]) => w === 72 && h === 72), '1.37.0: elke foto heeft een vaste maat van 72 x 72 px');
  ok(await pg.$$eval('#museumblok .mus-thumb img', els => els.every(i => i.loading === 'lazy' && getComputedStyle(i).objectFit === 'cover')), '1.37.0: foto\'s laden lui en worden vierkant bijgesneden');
  ok(await pg.locator('#museumblok .mus-foto').count() === 0, '1.37.0: geen lege vakken in de fotorijen');
  ok(await pg.locator('#museumblok .mus-meer').count() >= 1 && /Foto's: Europeana/.test(await pg.locator('#museumblok').textContent()), '1.37.0: "meer" en de naamsvermelding staan er');
  ok((await pg.locator('#museumblok .mus-thumb').first().getAttribute('title') || '').length > 0, '1.37.0: foto heeft een naam (title)');
  const [pi, n0] = (await pg.locator('#museumblok .mus-thumb').first().getAttribute('href')).slice(8).split('-').map(Number);
  await pg.locator('#museumblok .mus-thumb').first().click();
  await pg.waitForSelector('.mus-item', { timeout: 8000 });
  ok((await pg.evaluate(() => location.hash)) === `#museum-${pi}-${n0}` && await pg.locator(`#mus-o${n0}.mus-merk`).count() === 1, '1.37.0: tik op een foto opent het voorwerp op de museumpagina (gemarkeerd)');
  const fm = await pg.locator('.mus-item .mus-foto').first().boundingBox();
  ok(Math.round(fm.width) === 96 && Math.round(fm.height) === 96, '1.37.0: foto\'s op de museumpagina zijn 96 px');
  await pg.goBack(); await pg.waitForSelector('#museumblok .mus-thumb', { timeout: 8000 });
  ok(true, '1.37.0: terugknop brengt je terug naar de gebiedspagina met foto\'s');
  // donker
  await pg.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  const kl = await pg.$eval('#museumblok .mus-thumb', e => getComputedStyle(e).backgroundColor);
  ok(kl && kl !== 'rgba(0, 0, 0, 0)', '1.37.0: foto-vak heeft ook in donker een achtergrond');
  // kaartje op de kaart
  await pg.close(); const pk = await ctx.newPage(); pk.on('pageerror', e => pf.push(e.message));
  await pk.goto(BASIS + 'index.html#lagen'); await pk.waitForSelector('#extra-musea'); await pk.check('#extra-musea');
  await pk.waitForFunction(k => document.querySelectorAll('path.mus-punt').length >= k, musea.groepen.length, { timeout: 15000 });
  await pk.click('#klaar'); await pk.waitForSelector('#kaartvlak');
  const gi = musea.groepen.findIndex(g => g.k === 'p' && g.o.filter(o => o[6] && o[7] >= 0).length > 10);
  await pk.locator('path.mus-tik').nth(gi).dispatchEvent('click');
  await pk.waitForSelector('#kaartje .mus-kaartje', { timeout: 8000 });
  await pk.waitForFunction(() => document.querySelectorAll('#kaartje .mus-thumb img').length === 4, null, { timeout: 8000 });
  const km = await pk.$$eval('#kaartje .mus-thumb', els => els.map(e => Math.round(e.getBoundingClientRect().width)));
  ok(km.length === 4 && km.every(w => w === 64), '1.37.0: kaartje heeft vier kleine foto\'s van 64 px');
  await pk.locator('#kaartje .mus-thumb').nth(1).click();
  await pk.waitForSelector(`#mus-o1.mus-merk`, { timeout: 8000 }).catch(() => {});
  ok(/^#museum-\d+-\d+$/.test(await pk.evaluate(() => location.hash)), '1.37.0: tik op een foto in het kaartje opent het voorwerp');
  ok(pf.length === 0, `geen scriptfouten${pf.length ? ': ' + pf.join(' | ') : ''}`);
  await ctx.close();
  // offline: rij verbergt ontbrekende foto's, geen lege vakken
  const c2 = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
  await c2.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  const p2 = await c2.newPage(); const f2 = []; p2.on('pageerror', e => f2.push(e.message));
  await p2.goto(BASIS + 'index.html#gebied-' + gid);
  await p2.waitForSelector('#museumblok .mus-rijvak', { timeout: 15000 });
  await p2.locator('#museumblok').scrollIntoViewIfNeeded();
  await p2.waitForFunction(() => document.querySelectorAll('#museumblok .mus-thumb').length === 0 && document.querySelectorAll('#museumblok .mus-rij').length === 0, null, { timeout: 15000 });
  ok(f2.length === 0, '1.37.0: zonder verbinding verdwijnen de foto\'s met hun vak uit de rij (geen scriptfout)');
  await c2.close();
}

// 1.34.0: literatuur uit open reeksen
console.log('\n— Literatuur (iPhone 13)');
{
  const lit = gebieden.filter(f => f.properties.import === 'literatuur');
  const verrijkt = gebieden.filter(f => (f.properties.verdieping || []).includes('literatuur-1.34.0') && f.properties.import !== 'literatuur');
  const vpAlle = JSON.parse(await readFile(join(ROOT, 'data/vindplaatsen.geojson'))).features;
  const bronAlle = JSON.parse(await readFile(join(ROOT, 'data/bronnen.json')));
  const bronOp = new Map(bronAlle.map(b => [b.id, b]));
  ok(lit.length === 15 && lit.every(f => f.properties.categorie === 'cat4' && f.geometry?.type === 'Point'), `1.34.0: ${lit.length} nieuwe puntgebieden uit de literatuur (cat4, punt)`);
  ok(verrijkt.length === 13, `1.34.0: ${verrijkt.length} bestaande gebieden hebben literatuurbeweringen (naam gelijk, plaats past; twijfel niet gekoppeld)`);
  const litBew = f => (f.properties.beweringen || []).filter(b => (b.bronnen || []).some(r => String(r.pagina || '').startsWith('pdf-p.')));
  const alleBew = [...lit, ...verrijkt].flatMap(litBew);
  ok(alleBew.length > 40 && alleBew.every(b => /„[^”]{12,}”/.test(b.tekst) && ['A', 'O'].includes(b.status) && b.onzekerheid), `1.34.0: ${alleBew.length} literatuurbeweringen, allemaal met letterlijk citaat tussen „ ” en een onzekerheidsregel`);
  ok(alleBew.every(b => b.bronnen.every(r => bronOp.get(r.id)?.url && /^https:\/\//.test(bronOp.get(r.id).url) && (+r.id.slice(2) < 181 || bronOp.get(r.id).licentie))), '1.34.0: elke literatuurbron heeft een https-url; de nieuwe bronnen (B-181 en hoger) ook een licentie; de pagina staat als "pdf-p."');
  const nieuweVp = vpAlle.filter(f => lit.some(g => g.properties.id === f.properties.gebied_id));
  ok(nieuweVp.length === 15 && nieuweVp.every(f => f.geometry?.type === 'Point' && ['ca. 1 km', 'ca. 100 m'].includes(f.properties.ligging.nauwkeurigheid) && f.properties.ligging.bronnen.every(r => r.citaat && /^pdf-p\. \d+$/.test(r.pagina))), '1.34.0: coördinaat-vindplaatsen: punt, nauwkeurigheid zoals de bron (hele km = ca. 1 km), citaat en pdf-pagina');
  const apl = nieuweVp.filter(f => f.properties.ligging.bronnen.length === 2);
  ok(apl.length === 13 && apl.every(f => /national grid/.test(f.properties.ligging.bronnen[1].citaat)), '1.34.0: bij elke kilometercoördinaat staat het stelsel (national grid) als tweede citaat');
  ok(nieuweVp.every(f => { const [x, y] = f.geometry.coordinates; return x > 3.3 && x < 7.2 && y > 50.7 && y < 53.6; }), '1.34.0: alle coördinaten liggen in Nederland');
  const tekst = JSON.stringify([...lit, ...verrijkt].flatMap(litBew));
  ok(!/\b[A-Z]\. ?(?:[a-z]+ )*[A-Z][a-z]{2,}|vinder|amateur|verzamelaar|schenk|Groenman|Herr /.test(tekst.replace(/„[^”]*”/g, m => m)), '1.34.0: geen persoonsnamen of vinders in de literatuurtekst');
  const zonderCoord = ['Hazendonk', 'Zandwerven'].every(n => lit.some(f => f.properties.naam === n));
  ok(zonderCoord, '1.34.0: Hazendonk en Zandwerven staan er met coördinaat');
  const niet = ['Koningsbosch', 'Klinkhei', 'Rosveld', 'Kelmond-Beekerveld', 'Oldeboorn', 'Siegerswoude II'];
  ok(!lit.some(f => niet.some(n => f.properties.naam.includes(n))), '1.34.0: kaartbladcoördinaten zonder vermeld stelsel (Koningsbosch, Klinkhei, Rosveld, Kelmond, Boornedal, Siegerswoude) zijn geen punt geworden');
  const strand = verrijkt.flatMap(f => litBew(f)).filter(b => /vergelijk|strand/i.test(b.tekst));
  ok(strand.length === 0, '1.34.0: geen vergelijkings- of strandplaatsen als literatuurbewering');
  // browser: nieuw puntgebied en bestaand gebied
  const ctx = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
  await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  const pg = await ctx.newPage();
  const pf = []; pg.on('pageerror', e => pf.push(e.message));
  const hz = lit.find(f => f.properties.naam === 'Hazendonk'), hzVp = nieuweVp.find(f => f.properties.gebied_id === hz.properties.id);
  await pg.goto(BASIS + 'index.html#gebied-' + hz.properties.id);
  await pg.waitForSelector('.bewering', { timeout: 15000 });
  const gt = await pg.locator('#paneel-inhoud').textContent();
  ok(/Letterlijk uit de bron \(pdf-p\. 4\): „three TRB pots/.test(gt) && /pdf-p\. 4/.test(gt) && /Analecta Praehistorica Leidensia/.test(gt) && /geen begrenzing/.test(gt), '1.34.0: gebiedspagina Hazendonk: bewering met letterlijk citaat, pdf-pagina, bron en "geen begrenzing"');
  await pg.goto(BASIS + 'index.html#kaart-' + hzVp.properties.id);
  await pg.waitForSelector('#kaartje', { timeout: 15000 }); await pg.waitForTimeout(1200);
  ok(/ca\. 1 km/.test(await pg.locator('#kaartje').textContent()) || /Hazendonk/.test(await pg.locator('#kaartje').textContent()), '1.34.0: vindplaats Hazendonk opent als kaartje');
  const hab = verrijkt.find(f => f.properties.naam === 'Habraken');
  await pg.goto(BASIS + 'index.html#gebied-' + hab.properties.id);
  await pg.waitForSelector('.bewering', { timeout: 15000 });
  const ht = await pg.locator('#paneel-inhoud').textContent();
  ok(/Veldhoven-Habraken/.test(ht) && /Letterlijk uit de bron/.test(ht) && /geen coördinaat/.test(ht), '1.34.0: Habraken: literatuurbeweringen met citaat en de zin dat de literatuur geen coördinaat geeft');
  ok(await pg.locator('a.bref[href^="#bron-B-"]').count() > 5, '1.34.0: bronverwijzingen naar het bronnenregister');
  ok(pf.length === 0, `geen scriptfouten${pf.length ? ': ' + pf.join(' | ') : ''}`);
  await ctx.close();
}


// 1.35.0: provinciale en gemeentelijke kaarten (Flevoland, Den Haag)
console.log('\n— Kaarten Flevoland en Den Haag (iPhone 13)');
{
  const kt = gebieden.filter(f => (f.properties.verdieping || []).includes('kaarten-1.35.0'));
  const vpAlle = JSON.parse(await readFile(join(ROOT, 'data/vindplaatsen.geojson'))).features;
  const bronAlle = new Map(JSON.parse(await readFile(join(ROOT, 'data/bronnen.json'))).map(b => [b.id, b]));
  const fl = kt.filter(f => f.properties.import === 'kaarten-flevoland'), dh = kt.filter(f => f.properties.import === 'kaarten-denhaag');
  ok(kt.length === 50 && fl.length === 49 && dh.length === 1, `1.35.0: ${fl.length} nieuwe gebieden uit de Flevolandse kaart en ${dh.length} uit Den Haag`);
  ok(kt.every(f => f.properties.categorie === 'cat4' && !f.properties.subtype && f.properties.provincie && f.properties.beweringen.length === 1 && f.properties.registratie === 'voorbeeld'), '1.35.0: alle cat4 zonder subtype, één bewering, registratie voorbeeld');
  ok(fl.every(f => ['Polygon', 'MultiPolygon'].includes(f.geometry?.type) && Array.isArray(f.properties.punt) && f.properties.oppervlakte_ha > 0) && dh[0].geometry.type === 'Point', '1.35.0: Flevoland met de omtrek uit de kaart (punt en oppervlakte), Den Haag als punt');
  ok(kt.every(f => /„[^”]+: [^”]+”/.test(f.properties.beweringen[0].tekst) && /^(FL|DH)-/.test(f.properties.beweringen[0].bronnen[0].pagina)), '1.35.0: elke bewering heeft de velden van de kaart letterlijk als citaat en het object-ID van de kaart');
  ok(kt.every(f => /nieuw voor deze atlas/.test(f.properties.samenvatting) && /ARCHIS/.test(f.properties.samenvatting)), '1.35.0: samenvatting zegt dat het object nieuw is voor de atlas (geen ARCHIS-melding binnen 50 m, geen AMK 2014)');
  const bronnen = new Set(kt.map(f => f.properties.beweringen[0].bronnen[0].id));
  ok([...bronnen].every(id => bronAlle.get(id)?.licentie === 'CC0 1.0' && /^https:\/\//.test(bronAlle.get(id).url)) && bronnen.size === 2, '1.35.0: twee nieuwe bronnen (Provincie Flevoland, Gemeente Den Haag) met url en licentie CC0 1.0');
  ok(!/Saaltink|Pelt\b|Huizenga|Wiesener|Fr[öo]ger|Vlam|Edens|Initiatiefnemers/.test(JSON.stringify(kt.map(f => f.properties))), '1.35.0: geen namen van initiatiefnemers of personen (toponiemen uit de kaart zijn teruggebracht tot de code)');
  ok(new Set(gebieden.map(f => f.properties.naam)).size === gebieden.length, '1.35.0: alle gebiedsnamen zijn uniek');
  ok(!gebieden.some(f => /43486|Eindhoven/.test(f.properties.naam) && (f.properties.verdieping || []).includes('kaarten-1.35.0')), '1.35.0: de Eindhovense onderzoeksmelding (paleo-ecologisch, geen steentijd) is niet overgenomen');
  const vv = vpAlle.filter(f => kt.some(g => g.properties.id === f.properties.gebied_id));
  ok(vv.length === 50 && vv.every(f => f.geometry?.type === 'Point'), '1.35.0: elk nieuw gebied heeft één vindplaats met een punt');
  // geen overlap met bestaande gebieden: het vindplaatspunt van een nieuw gebied ligt in geen ander vlak
  const ander = gebieden.filter(f => f.geometry && f.geometry.type !== 'Point' && !kt.includes(f)).map(f => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map(pg => pg[0]));
  const raak = vv.filter(f => ander.some(ps => ps.some(r => inVlak(r, f.geometry.coordinates[0], f.geometry.coordinates[1]))));
  ok(raak.length === 0, '1.35.0: geen nieuw gebied overlapt een bestaand gebied (vindplaatspunt in geen ander vlak)');
  const ctx = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
  await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  const pg = await ctx.newPage();
  const pf = []; pg.on('pageerror', e => pf.push(e.message));
  const al = fl.find(f => f.properties.naam === 'Almere, vindplaats 1R_9 (BAK Almere)');
  await pg.goto(BASIS + 'index.html#gebied-' + al.properties.id);
  await pg.waitForSelector('.bewering', { timeout: 15000 });
  const t = await pg.locator('#paneel-inhoud').textContent();
  ok(/almere_vpl: 1R_9; begin_periode: Steentijd/.test(t) && /Provincie Flevoland/.test(t) && /CC0 1\.0/.test(t) && /nieuw voor deze atlas/.test(t), '1.35.0: gebiedspagina Almere 1R_9: citaat uit de kaart, bron, licentie en "nieuw voor deze atlas"');
  const d1 = dh[0];
  await pg.goto(BASIS + 'index.html#gebied-' + d1.properties.id);
  await pg.waitForSelector('.bewering', { timeout: 15000 });
  ok(/vindplaatsnummer: 191/.test(await pg.locator('#paneel-inhoud').textContent()), '1.35.0: gebiedspagina Den Haag vindplaats 191');
  await pg.goto(BASIS + 'index.html#kaart-' + al.properties.id);
  await pg.waitForSelector('#kaartje', { timeout: 15000 });
  ok(/Almere/.test(await pg.locator('#kaartje').textContent()), '1.35.0: het nieuwe gebied opent als kaartje');
  ok(pf.length === 0, `geen scriptfouten${pf.length ? ': ' + pf.join(' | ') : ''}`);
  await ctx.close();
}

// 1.36.0: steentijdmeldingen na 2015 uit DANS-rapportbijlagen (scripts/dans/bouw.py) en controle van de Bakker-1982-punten
console.log('\n— DANS-rapportbijlagen na 2015 en Bakker 1982 (iPhone 13)');
{
  const A = JSON.parse(await readFile(join(ROOT, 'data/archis-steentijd.json')));
  const U = JSON.parse(await readFile(join(ROOT, 'scripts/dans/uitslag.json')));
  const Dd = JSON.parse(await readFile(join(ROOT, 'data/dans-na2015.json')));
  const vpAlle = JSON.parse(await readFile(join(ROOT, 'data/vindplaatsen.geojson'))).features;
  const bronAlle = new Map(JSON.parse(await readFile(join(ROOT, 'data/bronnen.json'))).map(b => [b.id, b]));
  const nr = []; { let a = 0, b = 0, c = 0; for (let i = 0; i < A.n; i++) { a += A.lat[i]; b += A.lon[i]; c += A.nr[i]; nr.push({ lat: a / 1e5, lon: b / 1e5, nr: c, b: +A.b[i] }); } }
  const R = nr.filter(x => x.b === 2), T = nr.filter(x => x.b >= 3);
  ok(U.nieuw.length === 9 && R.length === 9 && Dd.nieuw.length === 9 && A.bron.R && /ARCHIS 3-zaaknummer, na 2015/.test(A.bron.R.naam), `1.36.0: 9 nieuwe meldingen uit rapportbijlagen als eigen bron (b = 2, ${R.length} in de laag)`);
  ok(U.afgewezen.length === 13 && U.tellingen['echt nieuw (nummer onbekend, niets <= 250 m)'] === 22 && U.afgewezen.every(a => a.reden && a.reden.length > 20), '1.36.0: van de 22 echt nieuwe zijn er 13 afgewezen na het nalopen van de rapporttekst, elk met een reden');
  ok(U.tweede.length === 41 && new Set(U.tweede.map(t => t.archis)).size === T.length && Dd.tweede.length === 41 && T.every(x => x.b === 3 || x.b === 4), `1.36.0: 41 tweede bronnen bij ${T.length} bestaande meldingen (b = 3 of 4), geen nieuwe punten`);
  ok(U.tellingen['nummer onbekend, ARCHIS 1/2 <= 250 m (vermoedelijk dubbel)'] === 238 && A.n === 31138, '1.36.0: de 238 vermoedelijke dubbelen leverden geen enkel nieuw punt op (de laag groeit alleen met de 9; 31.138 meldingen)');
  ok(U.tweede.every(t => t.afstand <= 50 && t.cit.includes(t.zaak) && !U.nieuw.some(n => n.zaak === t.zaak) && !/\[(naam|melder)\]/.test(t.cit)) && new Set(U.tweede.map(t => t.zaak + t.archis)).size === U.tweede.length, '1.36.0: elke tweede bron ligt ≤ 50 m, citeert de tabelregel met het zaaknummer en komt niet ook als nieuw punt voor');
  ok(!/auteurs/.test(JSON.stringify(Dd.rapporten)) && Object.values(Dd.rapporten).every(r => /^10\.17026\//.test(r.doi) && r.titel) && !/\[(naam|melder)\]|vinder|melder/.test(JSON.stringify(Dd)), '1.36.0: rapportgegevens met doi en titel, geen namen');
  // geen dubbele punten: geen nieuwe melding binnen 250 m van een ARCHIS-1/2-melding, binnen 100 m van een vindplaats, of binnen 40 m van een andere nieuwe
  const afst = (a, b) => Math.hypot((a.lat - b.lat) * 111200, (a.lon - b.lon) * 111200 * Math.cos(a.lat * Math.PI / 180));
  const oud = nr.filter(x => x.b !== 2);
  ok(R.every(r => oud.every(o => afst(r, o) > 250)), '1.36.0: geen nieuwe melding binnen 250 m van een ARCHIS-1/2-melding (dan was het vermoedelijk dezelfde waarneming)');
  const vpPunt = vpAlle.filter(f => f.geometry?.type === 'Point').map(f => ({ lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] }));
  ok(R.every(r => vpPunt.every(v => afst(r, v) > 100)) && R.every((r, i) => R.every((q, j) => i === j || afst(r, q) > 40)), '1.36.0: geen nieuwe melding binnen 100 m van een bestaande vindplaats en geen twee nieuwe op elkaar');
  // tweede bron bij bestaande vindplaatsen
  const metBron = vpAlle.filter(f => /dans-na2015-1\.36\.0/.test(f.properties.opmerking || ''));
  ok(metBron.length === U.tweede.filter(t => t.waar === 'vp').length && metBron.length === 3 && metBron.every(f => f.properties.ligging.bronnen.length === 2 && f.properties.ligging.bronnen[1].citaat && /^\d{10} /.test(f.properties.ligging.bronnen[1].citaat) && bronAlle.get(f.properties.ligging.bronnen[1].id)?.url?.includes('/api/access/datafile/') && bronAlle.get(f.properties.ligging.bronnen[1].id).doi), '1.36.0: drie vindplaatsen hebben het rapport als tweede bron, met de tabelregel als citaat; het ARCHIS-nummer blijft de eerste bron');
  ok(metBron.every(f => /vermoedelijk dezelfde waarneming/.test(f.properties.opmerking)) && vpAlle.length === new Set(vpAlle.map(f => f.properties.id)).size, '1.36.0: de opmerking zegt "vermoedelijk" (niet vastgesteld); vindplaats-ID\'s uniek');
  // Bakker 1982: 14 punten gecontroleerd en gehouden
  const bk = vpAlle.filter(f => /\[controle-1\.36\.0\]/.test(f.properties.opmerking || ''));
  ok(bk.length === 14 && bk.every(f => f.geometry?.type === 'Point' && f.properties.ligging.nauwkeurigheid === 'ca. 1 km' && /het stelsel is RD/.test(f.properties.opmerking)), '1.36.0: alle 14 Bakker-1982-punten gecontroleerd (stelsel RD) en gehouden, nauwkeurigheid ca. 1 km');
  const hz = bk.find(f => f.properties.naam === 'Hazendonk');
  ok(hz && /AMK-terrein 786/.test(hz.properties.opmerking) && /0,8 km/.test(hz.properties.opmerking) && /GB-1932/.test(hz.properties.opmerking), '1.36.0: Hazendonk ligt 0,8 km van AMK-terrein 786 (zelfde kilometervak), niet 4 km');
  // browser
  const ctx = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
  await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  const pg = await ctx.newPage();
  const pf = []; pg.on('pageerror', e => pf.push(e.message));
  await pg.goto(BASIS + 'index.html');
  await pg.waitForFunction(() => Number(document.querySelector('#kaartvlak')?.dataset.archis) > 0, null, { timeout: 25000 });
  const kvv = n => pg.getAttribute('#kaartvlak', 'data-' + n);
  const naarPunt = async (ll, z) => { await pg.evaluate(([ll, z]) => { window.__kaart.setView(ll, z, { animate: false }); }, [ll, z]); await pg.waitForTimeout(1500); };
  const tikOp = async (ll) => {
    const pt = await pg.evaluate(ll => { const p = window.__kaart.latLngToContainerPoint(ll); return [p.x, p.y]; }, ll); const kb = await pg.locator('#kaartvlak').boundingBox();
    for (const [dx, dy] of [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]]) { await pg.mouse.click(kb.x + pt[0] + dx, kb.y + pt[1] + dy); await pg.waitForTimeout(700); if (await pg.locator('#kaartje[data-archis]').count()) break; }
    return (await pg.locator('#kaartje[data-archis]').textContent().catch(() => '')).replace(/\s+/g, ' ');
  };
  const r1 = R.find(x => Dd.nieuw.some(z => z.k === `${Math.round(x.lat * 1e5)}_${Math.round(x.lon * 1e5)}` && z.zaak === '2018409100'));
  await naarPunt([r1.lat, r1.lon], 12);
  ok(Number(await kvv('archis-r')) >= 1, `1.36.0: de rapportbijlage-melding staat als eigen punt op de kaart (${await kvv('archis-r')} getekend)`);
  const kj = await tikOp([r1.lat, r1.lon]);
  ok(/Zaaknummer 2018409100/.test(kj) && /Rapport/.test(kj) && /Laat Neolithicum B/.test(kj) && /Tabelregel: „2018409100 1102545 263794 491079/.test(kj) && /doi\.org\/10\.17026/.test(await pg.locator('#kaartje a[href*="doi.org"]').first().getAttribute('href')), `1.36.0: tik op de punt: zaaknummer, periode, tabelregel en link naar het rapport (${kj.slice(0, 120)})`);
  ok(!/(vinder|melder|toponiem)/i.test(kj), '1.36.0: geen namen in het kaartje');
  await pg.click('#kaartje-sluit');
  // tweede bron bij een bestaande ARCHIS-melding (alleen laag)
  // een melding met tweede bron die buiten alle gebieden en vrij van andere punten ligt (anders vangt een vindplaats de tik op)
  const alsKey = x => (x.b === 4 ? 'A2-' : 'A1-') + x.nr, laagTweede = new Set(U.tweede.filter(t => t.waar === 'laag').map(t => t.archis));
  const kandidaten = nr.map((x, i) => ({ ...x, g: A.g[i] })).filter(x => x.b >= 3 && x.g < 0 && laagTweede.has(alsKey(x)));
  const ver = x => Math.min(...nr.filter(o => o !== x && Math.abs(o.lat - x.lat) < 0.05).map(o => afst(x, o)), ...vpPunt.filter(v => Math.abs(v.lat - x.lat) < 0.05).map(v => afst(x, v)), 9e9);
  const r2 = kandidaten.map(x => ({ x, d: ver(x) })).sort((a, b) => b.d - a.d)[0].x, t2s = U.tweede.filter(t => t.archis === alsKey(r2));
  await naarPunt([r2.lat, r2.lon], 14);
  const kj2 = await tikOp([r2.lat, r2.lon]);
  ok(new RegExp(`ARCHIS-melding ${r2.nr}`).test(kj2) && t2s.every(t => new RegExp(`Ook in een rapport: zaaknummer ${t.zaak}`).test(kj2)) && /vermoedelijk dezelfde waarneming, niet vastgesteld/.test(kj2) && (await pg.locator('#kaartje a[href*="doi.org"]').count()) >= t2s.length, `1.36.0: tik op een melding met tweede bron: "Ook in een rapport" met zaaknummer en voorbehoud (${kj2.slice(0, 100)})`);
  await pg.click('#kaartje-sluit');
  await pg.click('#legendaknop');
  ok(/Rapportbijlage \(ARCHIS-3-zaaknummer, na 2015\)/.test(await pg.locator('#legenda-inhoud').textContent()) && await pg.locator('#legenda-inhoud .archis-r-sym').count() === 1, '1.36.0: de legenda heeft een eigen regel met kleur voor de rapportbijlagen');
  ok(pf.length === 0, `geen scriptfouten${pf.length ? ': ' + pf.join(' | ') : ''}`);
  await ctx.close();
}

// beheeromgeving
console.log('\n— Beheeromgeving (desktop)');
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true, serviceWorkers: 'block' });
  await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  const pg = await ctx.newPage();
  const paginaFouten = [];
  pg.on('pageerror', e => paginaFouten.push(e.message));
  await pg.goto(BASIS + 'beheer.html#controle');
  await pg.waitForSelector('h1:has-text("Gegevenscontrole")');
  ok(/^0 fouten/.test(await pg.locator('.lead').textContent()), 'controle: 0 fouten in gepubliceerde data');

  await pg.goto(BASIS + 'beheer.html#bronnen:nieuw');
  await pg.fill('#b-auteurs', 'Testauteur');
  await pg.fill('#b-titel', 'Testtitel');
  await pg.fill('#b-url', 'http://onveilig.example');
  await pg.click('#fb button[type=submit]');
  ok(await pg.locator('#meldingen .fout').count() > 0, 'bron met http-URL wordt geweigerd');
  await pg.fill('#b-url', 'https://example.org/test');
  await pg.click('#fb button[type=submit]');
  await pg.waitForSelector('h1:has-text("Bronnen")');
  ok(await pg.locator('.lijst .item:has-text("Testtitel")').count() === 1, 'nieuwe bron opgeslagen in werkkopie');
  ok(await pg.locator('#werkkopie').isVisible(), 'werkkopie-melding zichtbaar');
  // regressie 1.17.0: de atlasdata past niet in localStorage; gebieden zonder wijziging worden niet (met vlakken) bewaard
  const opslag = await pg.evaluate(() => localStorage.getItem('steentijdatlas.werkkopie.v1'));
  ok(!!opslag && opslag.length < 2.5e6, `werkkopie klein genoeg voor localStorage (${Math.round((opslag || '').length / 1024)} KB)`);
  const bewaard = JSON.parse(opslag).data.gebieden.features;
  ok(bewaard.filter(f => f.gelijk).length > 1000 && bewaard.every(f => f.gelijk || f.geometry !== undefined), 'ongewijzigde gebieden zonder vlakken bewaard');
  await pg.goto(BASIS + 'beheer.html#uitwisselen');
  await pg.reload();
  await pg.waitForSelector('[data-exp="gebieden.geojson"]');
  const [dlg] = await Promise.all([pg.waitForEvent('download'), pg.click('[data-exp="gebieden.geojson"]')]);
  const gj = JSON.parse(await readFile(await dlg.path(), 'utf8'));
  const orig = JSON.parse(await readFile(join(ROOT, 'data/gebieden.geojson'), 'utf8'));
  ok(gj.features.length === orig.features.length && gj.features.every((f, i) => JSON.stringify(f) === JSON.stringify(orig.features[i])), 'na herladen: export bevat alle gebieden met vlakken, ongewijzigd');

  await pg.goto(BASIS + 'beheer.html#gebieden:GB-0002');
  await pg.click('#bew-plus');
  await pg.locator('#bew .rijblok').last().locator('[data-k=tekst]').fill('Testbewering zonder bron');
  await pg.click('#fg button[type=submit]');
  ok(await pg.locator('#meldingen .fout').count() > 0, 'bewering zonder bron wordt geweigerd');

  await pg.goto(BASIS + 'beheer.html#uitwisselen');
  const [dl] = await Promise.all([pg.waitForEvent('download'), pg.click('[data-exp="gebieden.csv"]')]);
  const pad = await dl.path();
  ok(!!pad, 'export gebieden.csv downloadt');
  await pg.setInputFiles('#imp', { name: 'gebieden.csv', mimeType: 'text/csv', buffer: await readFile(pad) });
  await pg.waitForSelector('#impvak .kader');
  const imp = await pg.locator('#impvak').textContent();
  ok(/0 nieuw/.test(imp) && /0 fouten/.test(imp), 'CSV-export kan zonder fouten opnieuw worden geïmporteerd');

  // regressie 1.4.2: linkStatus van bronnen ging verloren bij CSV-export → -import
  const [dlb] = await Promise.all([pg.waitForEvent('download'), pg.click('[data-exp="bronnen.csv"]')]);
  const bronCsv = await readFile(await dlb.path(), 'utf8');
  ok(/link_werkt,link_gecontroleerd/.test(bronCsv.split('\n')[0]) && /B-019[^\n]*nee,2026-12-12/.test(bronCsv), 'bronnen.csv bevat de linkstatus van B-019');
  await pg.setInputFiles('#imp', { name: 'bronnen.csv', mimeType: 'text/csv', buffer: Buffer.from(bronCsv) });
  await pg.waitForSelector('#impvak .kader:has-text("bronnen")');
  const impb = await pg.locator('#impvak').textContent();
  ok(/0 nieuw/.test(impb) && /0 fouten/.test(impb), 'bronnen.csv kan zonder fouten opnieuw worden geïmporteerd');
  await pg.click('#toepassen');
  await pg.goto(BASIS + 'beheer.html#controle');
  await pg.waitForSelector('h1:has-text("Gegevenscontrole")');
  ok(await pg.locator('tr:has-text("B-019"):has-text("link werkt niet")').count() === 1, 'na CSV-import houdt B-019 zijn linkstatus');

  await pg.goto(BASIS + 'beheer.html#logboek');
  ok(await pg.locator('td:has-text("Testtitel")').count() === 1, 'logboek registreert de wijziging');
  ok(paginaFouten.length === 0, `geen scriptfouten${paginaFouten.length ? ': ' + paginaFouten.join(' | ') : ''}`);
  await ctx.close();
}

await browser.close();
server.close();
console.log(`\n${fouten ? fouten + ' test(s) mislukt' : 'Alle tests geslaagd'}`);
process.exit(fouten ? 1 : 0);
