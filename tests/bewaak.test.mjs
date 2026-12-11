// Test voor scripts/bewaak.mjs tegen een nep-server (geen internet nodig).
import http from 'node:http';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { bewaak, tekstRapport } from '../scripts/bewaak.mjs';

const PNG = Buffer.from('89504e470d0a1a0a', 'hex');
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/ok') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<html>ok</html>'); }
  if (u.pathname === '/door') { res.writeHead(301, { location: '/ok' }); return res.end(); }
  if (u.pathname === '/robot') { res.writeHead(403); return res.end(); }
  if (u.pathname.startsWith('/tegel/')) { res.writeHead(200, { 'content-type': 'image/png' }); return res.end(PNG); }
  if (u.pathname === '/wms-goed') {
    assert.equal(u.searchParams.get('REQUEST'), 'GetMap');
    res.writeHead(200, { 'content-type': 'image/png' }); return res.end(PNG);
  }
  if (u.pathname === '/wms-fout') { res.writeHead(200, { 'content-type': 'text/xml' }); return res.end('<ServiceExceptionReport/>'); }
  res.writeHead(404); res.end('weg');
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const B = `http://127.0.0.1:${server.address().port}`;

const dir = await mkdtemp(path.join(tmpdir(), 'bewaak-'));
const bronnenPad = path.join(dir, 'bronnen.json');
const lagenPad = path.join(dir, 'lagen.json');
await writeFile(bronnenPad, JSON.stringify([
  { id: 'B-001', url: `${B}/ok` },
  { id: 'B-002', url: `${B}/door` },
  { id: 'B-003', url: `${B}/weg` },
  { id: 'B-004', url: `${B}/robot` },
  { id: 'B-005', url: `${B}/weg`, linkStatus: { werkt: false, gecontroleerd: '2026-12-12' } },
  { id: 'B-006', url: `${B}/ok`, linkStatus: { werkt: false, gecontroleerd: '2026-12-12' } },
  { id: 'B-007' },
]));
await writeFile(lagenPad, JSON.stringify({
  achtergronden: [{ id: 'tegels', naam: 'Tegels', type: 'xyz', url: `${B}/tegel/{z}/{x}/{y}.png` }],
  themalagen: [
    { id: 'wms-goed', naam: 'Goed', type: 'wms', url: `${B}/wms-goed`, layers: 'a' },
    { id: 'wms-fout', naam: 'Fout', type: 'wms', url: `${B}/wms-fout`, layers: 'b' },
  ],
}));

try {
  const r = await bewaak({ bronnenPad, lagenPad });
  const o = Object.fromEntries(r.bronnen.map(b => [b.id, b.oordeel]));
  assert.deepEqual(o, { 'B-001': 'werkt', 'B-002': 'werkt', 'B-003': 'kapot', 'B-004': 'onzeker', 'B-005': 'kapot', 'B-006': 'werkt' });
  assert.deepEqual(r.samenvatting.bronnenNieuwKapot, ['B-003'], 'alleen een nieuw kapotte bron telt');
  assert.deepEqual(r.samenvatting.bronnenBekendKapot, ['B-005']);
  assert.deepEqual(r.samenvatting.bronnenHersteld, ['B-006']);
  assert.deepEqual(r.samenvatting.bronnenOnzeker, ['B-004'], '403 (robots geweigerd) is onzeker, niet kapot');
  assert.deepEqual(r.samenvatting.lagenKapot, ['wms-fout'], 'WMS die XML teruggeeft is kapot');
  assert.equal(r.inOrde, false);
  const tekst = tekstRapport(r);
  assert.match(tekst, /KAPOT bron B-003/);
  assert.match(tekst, /KAPOT laag wms-fout/);
  assert.match(tekst, /Weer bereikbaar.*B-006/);

  // alles in orde zonder de kapotte onderdelen
  await writeFile(bronnenPad, JSON.stringify([{ id: 'B-001', url: `${B}/ok` }]));
  await writeFile(lagenPad, JSON.stringify({ achtergronden: [], themalagen: [{ id: 'wms-goed', naam: 'Goed', type: 'wms', url: `${B}/wms-goed`, layers: 'a' }] }));
  assert.equal((await bewaak({ bronnenPad, lagenPad })).inOrde, true);
  console.log('✓ bewaak.mjs: 13 controles groen');
} finally {
  server.close();
}
