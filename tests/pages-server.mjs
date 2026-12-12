// Kleine statische server die zich gedraagt als GitHub Pages (gzip, cache-control max-age=600).
// Gebruik: node tests/pages-server.mjs <map> [poort]   → schrijft "poort <n>" zodra hij luistert.
// De service-workertest draait hem als apart proces: verzoeken van een actieve service worker komen in Playwright
// niet aan bij een server die in hetzelfde Node-proces als de test draait.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
const root = path.resolve(process.argv[2] || '.'), poort = +process.argv[3] || 0;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.geojson': 'application/geo+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, s) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, path.normalize(p));
  if (!f.startsWith(root)) { s.writeHead(403); return s.end(); }
  fs.readFile(f, (e, b) => {
    if (e) { s.writeHead(404); return s.end('niet gevonden'); }
    const t = TYPES[path.extname(f)] || 'application/octet-stream';
    const kop = { 'content-type': t, 'cache-control': 'max-age=600' };
    if (/gzip/.test(q.headers['accept-encoding'] || '') && t !== 'image/png') { kop['content-encoding'] = 'gzip'; b = zlib.gzipSync(b); }
    s.writeHead(200, kop); s.end(b);
  });
}).listen(poort, () => console.log('poort', srv.address().port));
