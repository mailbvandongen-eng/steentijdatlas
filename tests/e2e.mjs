// End-to-end-test van de atlas en de beheeromgeving op telefoon-, tablet- en desktopformaat.
// Gebruik: npm run e2e   (vereist: npm i && npx playwright install chromium)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from 'playwright';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.geojson': 'application/geo+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = createServer(async (req, res) => {
  const pad = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  try { const body = await readFile(join(ROOT, pad || 'index.html')); res.writeHead(200, { 'content-type': TYPES[extname(pad)] || 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end('niet gevonden'); }
}).listen(0);
const BASIS = `http://localhost:${server.address().port}/`;

const gebieden = JSON.parse(await readFile(join(ROOT, 'data/gebieden.geojson'))).features;
const bronnen = JSON.parse(await readFile(join(ROOT, 'data/bronnen.json')));
const metLocatie = gebieden.filter(f => f.geometry).length;

let fouten = 0;
const ok = (cond, tekst) => { console.log(`${cond ? '✓' : '✗'} ${tekst}`); if (!cond) fouten++; };

const PROFIELEN = [
  ['iPhone 13', devices['iPhone 13']],
  ['Pixel 7 (Android)', devices['Pixel 7']],
  ['iPad (gen 7)', devices['iPad (gen 7)']],
  ['Desktop 1366', { viewport: { width: 1366, height: 850 } }]
];

const browser = await chromium.launch();
for (const [naam, profiel] of PROFIELEN) {
  console.log(`\n— ${naam}`);
  const ctx = await browser.newContext({ ...profiel, defaultBrowserType: undefined });
  // externe kaarttegels blokkeren: test moet ook zonder netwerk werken
  await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
  const pg = await ctx.newPage();
  const paginaFouten = [];
  pg.on('pageerror', e => paginaFouten.push(e.message));

  await pg.goto(BASIS + 'index.html');
  await pg.waitForSelector('#flt', { timeout: 10000 });
  const markers = await pg.locator('.leaflet-overlay-pane path.leaflet-interactive').count();
  ok(markers === metLocatie, `kaart toont ${markers} van ${metLocatie} gebieden met locatie`);
  ok(await pg.locator('#legenda').isVisible(), 'legenda zichtbaar');
  await pg.waitForTimeout(400);
  ok(await pg.locator('#melding').isVisible(), 'melding bij onbereikbare achtergrondkaart');

  await pg.click('[data-cat="dogger"]');
  const naFilter = await pg.locator('.leaflet-overlay-pane path.leaflet-interactive').count();
  const dogger = gebieden.filter(f => f.geometry && f.properties.categorie === 'dogger').length;
  ok(naFilter === metLocatie - dogger, `categorie Doggerland uitzetten verbergt ${dogger} gebieden`);
  await pg.click('[data-cat="dogger"]');

  await pg.fill('#zoek', 'kwintel');
  await pg.waitForTimeout(400);
  ok((await pg.locator('#teller b').textContent()) === '1', 'zoeken op "kwintel" geeft 1 gebied');
  await pg.click('#reset');

  await pg.goto(BASIS + 'index.html#gebied-GB-0009');
  await pg.waitForSelector('h1:has-text("Zandmotor")');
  ok(await pg.locator('#b-B-001').count() === 1, 'gebiedspagina toont bron B-001');
  ok(await pg.locator('.badge.voorbeeld').count() === 1, 'voorbeeldregistratie is gemarkeerd');
  ok(await pg.locator('.tijdlijn li').count() >= 4, 'tijdlijn aanwezig');
  const overloop = await pg.evaluate(() => { const el = document.querySelector('#paneel-inhoud'); return el.scrollWidth - el.clientWidth; });
  ok(overloop <= 1, `geen horizontale overloop in gebiedspagina (${overloop}px)`);

  await pg.goto(BASIS + 'index.html#gebied-GB-0005');
  await pg.waitForSelector('h1:has-text("Esbeek")');
  const tekst = await pg.locator('#paneel-inhoud').textContent();
  ok(!/51\.46700/.test(tekst), 'gevoelige vindplaats toont geen coördinaat');
  ok(await pg.locator('.badge.gev').count() === 1, 'gevoelige vindplaats gemarkeerd');

  await pg.goto(BASIS + 'index.html#bronnen');
  await pg.waitForSelector('#blijst .bron');
  ok(await pg.locator('#blijst .bron').count() === bronnen.length, `bronnenregister toont ${bronnen.length} bronnen`);

  if ((profiel.viewport?.width ?? 1000) <= 800) {
    await pg.goto(BASIS + 'index.html#kaart');
    await pg.waitForSelector('#flt');
    const voor = await pg.getAttribute('#paneel', 'data-stand');
    await pg.click('#greep');
    const na = await pg.getAttribute('#paneel', 'data-stand');
    ok(voor !== na, `onderblad wisselt van stand (${voor} → ${na})`);
    const kleineKnoppen = await pg.evaluate(() => [...document.querySelectorAll('#flt button, #flt select, #flt input:not([type=radio]):not([type=checkbox])')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 34).length);
    ok(kleineKnoppen === 0, 'alle bedieningselementen zijn minstens 34px hoog');
  }
  ok(paginaFouten.length === 0, `geen scriptfouten${paginaFouten.length ? ': ' + paginaFouten.join(' | ') : ''}`);
  await ctx.close();
}

// beheeromgeving
console.log('\n— Beheeromgeving (desktop)');
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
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

  await pg.goto(BASIS + 'beheer.html#logboek');
  ok(await pg.locator('td:has-text("Testtitel")').count() === 1, 'logboek registreert de wijziging');
  ok(paginaFouten.length === 0, `geen scriptfouten${paginaFouten.length ? ': ' + paginaFouten.join(' | ') : ''}`);
  await ctx.close();
}

await browser.close();
server.close();
console.log(`\n${fouten ? fouten + ' test(s) mislukt' : 'Alle tests geslaagd'}`);
process.exit(fouten ? 1 : 0);
