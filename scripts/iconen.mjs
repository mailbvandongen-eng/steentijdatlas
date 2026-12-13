// Gebruik: CHROMIUM_PAD=/usr/bin/chromium node scripts/iconen.mjs
// Maakt de app-iconen uit favicon.svg (ontwerp: python3 -I scripts/icoon/vuistbijl.py).
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
const wortel = new URL('../', import.meta.url).pathname;
const out = wortel + 'icons/';
const rond = (await readFile(wortel + 'favicon.svg', 'utf8')).trim();
const vlak = /<rect width="32" height="32" rx="7" fill="([^"]+)"\/>/;
if (!vlak.test(rond)) throw new Error('favicon.svg: achtergrondvlak niet gevonden');
// vol vlak (iOS rondt zelf af); maskable: motief kleiner, binnen de veilige zone (80%)
const vol = rond.replace(vlak, '<rect width="32" height="32" fill="$1"/>');
const mask = vol.replace(/(<rect width="32" height="32" fill="[^"]+"\/>)([\s\S]*)<\/svg>$/, '$1<g transform="translate(16 16) scale(.74) translate(-16 -16)">$2</g></svg>');
const b = await chromium.launch(process.env.CHROMIUM_PAD ? { executablePath: process.env.CHROMIUM_PAD } : {});
const p = await b.newPage();
for (const [naam, svg, n, transparant] of [['apple-touch-icon.png', vol, 180], ['icoon-192.png', rond, 192, true], ['icoon-512.png', rond, 512, true], ['icoon-maskable-512.png', mask, 512]]) {
  await p.setViewportSize({ width: n, height: n });
  await p.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${n}" height="${n}" `)}</body></html>`);
  await p.screenshot({ path: out + naam, omitBackground: !!transparant });
}
await b.close();
console.log('klaar');
