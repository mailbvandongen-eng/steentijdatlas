// Gebruik: CHROMIUM_PAD=/usr/bin/chromium node scripts/iconen.mjs
// Maakt de app-iconen uit het bestaande favicon-ontwerp (zelfde vormen en kleuren).
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';
const out = new URL('../icons/', import.meta.url).pathname;
const motief = '<path d="M5 25 L13 6 L19 15 L23 10 L28 25 Z" fill="#fff" opacity=".22"/><path d="M9 24c2-7 5-12 8-14 2 3 3 6 3 9-2 3-6 5-11 5z" fill="#fff"/><path d="M13 21c1-3 2.5-5.5 4-7" stroke="#2f5d50" stroke-width="1.3" fill="none"/>';
// vol vlak (iOS rondt zelf af); maskable: motief kleiner, binnen de veilige zone (80%)
const vol = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#2f5d50"/>${motief}</svg>`;
const rond = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#2f5d50"/>${motief}</svg>`;
const mask = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#2f5d50"/><g transform="translate(16 16.5) scale(.72) translate(-16.5 -15.5)">${motief}</g></svg>`;
const b = await chromium.launch(process.env.CHROMIUM_PAD ? { executablePath: process.env.CHROMIUM_PAD } : {});
const p = await b.newPage();
for (const [naam, svg, n, transparant] of [['apple-touch-icon.png', vol, 180], ['icoon-192.png', rond, 192, true], ['icoon-512.png', rond, 512, true], ['icoon-maskable-512.png', mask, 512]]) {
  await p.setViewportSize({ width: n, height: n });
  await p.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${n}" height="${n}" `)}</body></html>`);
  await p.screenshot({ path: out + naam, omitBackground: !!transparant });
}
await b.close();
console.log('klaar');
