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
const uitgewerkt = gebieden.filter(f => f.properties.registratie !== 'afgeleid');

let fouten = 0;
const ok = (cond, tekst) => { console.log(`${cond ? '✓' : '✗'} ${tekst}`); if (!cond) fouten++; };

const PROFIELEN = [
  ['iPhone 13', devices['iPhone 13']],
  ['Pixel 7 (Android)', devices['Pixel 7']],
  ['iPad (gen 7)', devices['iPad (gen 7)']],
  ['Desktop 1366', { viewport: { width: 1366, height: 850 } }]
];

const browser = await chromium.launch(process.env.CHROMIUM_PAD ? { executablePath: process.env.CHROMIUM_PAD, args: ['--no-sandbox'] } : {});
for (const [naam, profiel] of PROFIELEN) {
  console.log(`\n— ${naam}`);
  const ctx = await browser.newContext({ ...profiel, defaultBrowserType: undefined });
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
  ok(await pg.locator('#kaartvlak .speld').count() === metSpeld, `kaart toont ${metSpeld} spelden voor uitgewerkte gebieden`);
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
    await pg.locator('#kaartvlak .speld').first().click();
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
    await pg.locator('#kaartvlak .speld').nth(1).evaluate(e => e.closest('.leaflet-marker-icon').click()); // spelden kunnen elkaar raken
    await pg.waitForSelector('#kaartje:not([hidden])');
    ok(await pg.locator('#kaartvlak .speld.actief').count() === 1, 'ander gebied gekozen: één speld gemarkeerd');
    const leeg = await pg.evaluate(() => { for (let y = 200; y < 500; y += 20) for (let x = 20; x < 120; x += 20) { const e = document.elementFromPoint(x, y); if (e?.tagName === 'CANVAS' || e?.classList.contains('leaflet-container')) return [x, y]; } return [60, 300]; });
    await pg.mouse.click(...leeg);
    await pg.waitForTimeout(250);
    ok(!(await pg.locator('#kaartje').isVisible()), 'tik op de kaart sluit het kaartje');

    // tabbalk wisselt schermen
    await pg.click('.tabbalk a[data-tab="gebieden"]');
    await pg.waitForSelector('#lijstpagina[data-modus="lijst"]');
    ok(await scherm() === 'pagina' && await actieveTab() === 'gebieden', 'tab Gebieden: volledige pagina');
    ok(await pg.locator('#lijstpagina .kaartje').count() === uitgewerkt.length, `gebiedenlijst toont ${uitgewerkt.length} uitgewerkte gebieden bovenaan`);
    ok(!/Steentijd, niet nader gedateerd/.test(await pg.locator('#lijstpagina .kaartjes').textContent()), 'korte periodenaam op de kaartjes');
    await pg.click('details.groep[data-groep="cat1"] summary');
    await pg.waitForTimeout(150);
    ok(await pg.locator('details.groep[data-groep="cat1"] .item').count() > 100, 'groep actieve stuifzanden klapt open met de lijst');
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
    await pg.locator('#kaartvlak .speld').first().click();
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
  ok(/Toon 1\.\d{3} gebieden/.test(await pg.locator('#klaar').textContent()), 'knop toont het aantal gebieden');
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

  // fase 2: afgeleid stuifzandgebied met echte begrenzing (deeplink)
  await pg.goto(BASIS + 'index.html#gebied-GB-0100');
  await pg.waitForSelector('#paneel-inhoud h1');
  ok(await pg.locator('.badge:has-text("Afgeleid uit landelijke kaarten")').count() === 1, 'afgeleid gebied gemarkeerd');
  ok(/ha stuifzand/.test(await pg.locator('.feiten').textContent()), 'oppervlakte getoond');
  ok(await pg.getAttribute('#kaartvlak', 'data-selectie') === 'vlak', 'geopend gebied toont zijn echte begrenzing');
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

  await pg.goto(BASIS + 'index.html#gebied-GB-0005');
  await pg.waitForSelector('h1:has-text("Esbeek")');
  const tekst = await pg.locator('#paneel-inhoud').textContent();
  ok(!/51\.46700/.test(tekst), 'gevoelige vindplaats toont geen coördinaat');
  ok(await pg.locator('.badge.gev').count() === 1, 'gevoelige vindplaats gemarkeerd');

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
    ok(await pg.locator('.update-knop').isVisible(), 'nieuwe versie: knop "Nieuwe versie · bijwerken" bovenaan');
    const hoogte = await pg.locator('.update-knop').evaluate(e => e.getBoundingClientRect().height);
    ok(hoogte >= 44, `update-knop minstens 44 px (${hoogte})`);
    await pg.unroute('**/js/release-notes.js?t=*');
  }
  ok(paginaFouten.length === 0, `geen scriptfouten${paginaFouten.length ? ': ' + paginaFouten.join(' | ') : ''}`);
  await ctx.close();
}

// regressie: kaartlagen en versienummers
{
  const lagen = JSON.parse(await readFile(join(ROOT, 'data/lagen.json')));
  const geo = lagen.themalagen.find(l => l.id === 'geomorfologie');
  ok(geo.layers === 'geomorphological_area', 'geomorfologische kaart gebruikt de bestaande WMS-laag');
  const rel = await readFile(join(ROOT, 'js/release-notes.js'), 'utf8');
  const versie = /version:\s*'([\d.]+)'/.exec(rel)[1];
  const html = await readFile(join(ROOT, 'index.html'), 'utf8') + await readFile(join(ROOT, 'beheer.html'), 'utf8') + await readFile(join(ROOT, 'js/app.js'), 'utf8') + await readFile(join(ROOT, 'js/beheer.js'), 'utf8');
  const fout = [...html.matchAll(/\.(?:js|css)\?v=([\d.]+)/g)].map(m => m[1]).filter(v => v !== versie && v !== '1.9.4');
  ok(fout.length === 0, `alle eigen bestanden hebben ?v=${versie}${fout.length ? ' (afwijkend: ' + fout.join(', ') + ')' : ''}`);
  const pkg = JSON.parse(await readFile(join(ROOT, 'package.json')));
  ok(pkg.version === versie, 'package.json heeft dezelfde versie');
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
