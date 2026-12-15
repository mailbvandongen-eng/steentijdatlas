// Kaartlaag "ARCHIS steentijd (heel Nederland)" (1.20.0).
// Alle ARCHIS-1- en ARCHIS-2-waarnemingen met een steentijdvondst en een bruikbare coördinaat, los van de gebieden (data/archis-steentijd.json,
// gemaakt door scripts/fase3/archis_laag.py). Wordt pas geladen als de laag aangaat (dynamic import vanuit app.js) en op een eigen canvas getekend:
// ver weg als groepen met een teller (vaste cellen van 60 px), vanaf zoom 12 (1.29.1; eerder 10) als losse kleine punten. Geen namen van vinders of melders in het bestand.
const PUNTEN_ZOOM = 12, CEL = 60, PAD = 0.25;
const MATERIAAL = ['Vuursteen', 'Steen (geen vuursteen)', 'Aardewerk', 'Overig (bijvoorbeeld bot of hout)'];

// bron: de url, of een al gestarte fetch (1.24.0: app.js haalt de gegevens op terwijl de code nog laadt)
// b (bron): 0 = ARCHIS 1, 1 = ARCHIS 2, 2 = DANS-rapportbijlage (ARCHIS 3-zaaknummer, na 2015; 1.36.0), 3/4 = ARCHIS 1/2 met een tweede bron uit een rapportbijlage
export const bronVan = b => b === 2 ? 'R' : (b === 1 || b === 4) ? 'A2' : 'A1';
let dansBelofte = null;
// de rapportgegevens (zaaknummer, rapport, pagina, tabelregel) staan in een los bestand dat pas bij de eerste tik op zo'n melding wordt opgehaald
export function laadDans() {
  return dansBelofte ||= fetch('data/dans-na2015.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(e => { dansBelofte = null; throw e; });
}

export async function laadArchis(bron) {
  const r = await (typeof bron === 'string' ? fetch(bron, { cache: 'no-cache' }) : bron);
  if (!r.ok) throw new Error(`Kon ${r.url} niet laden (${r.status})`);
  const d = await r.json();
  const n = d.n, lat = new Float64Array(n), lon = new Float64Array(n), nr = new Int32Array(n);
  let a = 0, b = 0, c = 0;
  for (let i = 0; i < n; i++) { a += d.lat[i]; b += d.lon[i]; c += d.nr[i]; lat[i] = a / 1e5; lon[i] = b / 1e5; nr[i] = c; }
  // Mercator-eenheden (0..1): daaruit volgt de pixelpositie bij elk zoomniveau zonder per punt een Leaflet-omrekening
  const mx = new Float64Array(n), my = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    mx[i] = (lon[i] + 180) / 360;
    const s = Math.sin(lat[i] * Math.PI / 180);
    my[i] = 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
  }
  const bb = Uint8Array.from(d.b, ch => +ch), rIdx = [];
  for (let i = 0; i < n; i++) if (bb[i] === 2) rIdx.push(i);   // de (weinige) rapportbijlage-punten: altijd getekend, ook ver uitgezoomd
  return { n, lat, lon, nr, mx, my, rIdx, bron: d.bron, perioden: d.perioden, typen: d.typen, periodetekst: d.periodetekst, combinaties: d.combinaties,
    b: bb, p: Uint8Array.from(d.p), c: Uint16Array.from(d.c), s: Uint32Array.from(d.s), g: Int32Array.from(d.g) };
}

// Beschrijving van één melding (voor het kaartje)
export function beschrijf(D, i, typNaam) {
  const per = D.combinaties[D.c[i]] ? D.combinaties[D.c[i]].split('|').map(k => D.periodetekst[+k]) : [];
  const s = D.s[i], typen = D.typen.map((t, k) => (s >> (4 + k)) & 1 ? t : null).filter(t => t && t !== 'vuursteen-alg' && t !== 'steen-alg' && t !== 'aardewerk');
  const mat = MATERIAAL.map((m, k) => (s >> k) & 1 ? m : null).filter(Boolean)
    .map(m => m === 'Vuursteen' && typen.length ? `Vuursteen (${typen.map(t => (typNaam(t) || t).replace(/\s*\(.*\)$/, '').toLowerCase()).slice(0, 4).join(', ')}${typen.length > 4 ? ', …' : ''})` : m);
  return { nummer: D.nr[i], bron: bronVan(D.b[i]), tweede: D.b[i] >= 3, sleutel: `${Math.round(D.lat[i] * 1e5)}_${Math.round(D.lon[i] * 1e5)}`, perioden: per, soorten: mat, gebied: D.g[i] >= 0 ? 'GB-' + String(D.g[i]).padStart(4, '0') : null, lat: D.lat[i], lon: D.lon[i] };
}

export function maakArchisLaag(L, D, { bij, filters, attributie, dubbel = () => false }) {
  const Laag = L.Layer.extend({
    options: { attribution: attributie },
    onAdd(kaart) {
      this._kaart = kaart; this._sel = -1; this._modus = '';
      const c = this._canvas = L.DomUtil.create('canvas', 'archis-canvas leaflet-zoom-hide');
      c.setAttribute('aria-hidden', 'true');
      kaart.getPane('overlayPane').appendChild(c);
      // 1.36.0: de meldingen uit rapportbijlagen (b = 2) staan op een eigen canvas in een pane boven de gebiedsvlakken (z 420, onder de plaatsnamen), anders valt de punt weg onder een vlak
      const pr = kaart.getPane('archisr') || kaart.createPane('archisr'); pr.style.zIndex = 420; pr.style.pointerEvents = 'none';
      const cr = this._canvasR = L.DomUtil.create('canvas', 'archis-canvas archis-canvas-r leaflet-zoom-hide'); cr.setAttribute('aria-hidden', 'true'); pr.appendChild(cr);
      this._kleurPeiler = new MutationObserver(() => this.herteken());
      this._kleurPeiler.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
      kaart.on('click', this._klik, this);
      this.herteken();
    },
    onRemove(kaart) {
      this._kleurPeiler.disconnect();
      kaart.off('click', this._klik, this);
      L.DomUtil.remove(this._canvas); L.DomUtil.remove(this._canvasR); this._canvas = null; this._canvasR = null; this._raster = null;
      const kv = document.getElementById('kaartvlak'); if (kv) { kv.dataset.archis = 0; kv.dataset.archisModus = ''; }
    },
    getEvents() { return { moveend: this.herteken, zoomend: this.herteken, resize: this.herteken, zoomstart: () => { if (this._canvas) this._canvas.style.opacity = 0; if (this._canvasR) this._canvasR.style.opacity = 0; } }; },
    kies(i) { this._sel = i; this.herteken(); },
    gekozen() { return this._sel; },
    herteken() {
      const kaart = this._kaart, c = this._canvas, t0 = performance.now();
      if (!kaart || !c) return;
      const grootte = kaart.getSize(), px = Math.round(grootte.x * PAD), py = Math.round(grootte.y * PAD);
      const w = grootte.x + 2 * px, h = grootte.y + 2 * py, dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); c.style.width = w + 'px'; c.style.height = h + 'px'; }
      L.DomUtil.setPosition(c, kaart.containerPointToLayerPoint([-px, -py]));
      const cr = this._canvasR;
      if (cr.width !== Math.round(w * dpr) || cr.height !== Math.round(h * dpr)) { cr.width = Math.round(w * dpr); cr.height = Math.round(h * dpr); cr.style.width = w + 'px'; cr.style.height = h + 'px'; }
      L.DomUtil.setPosition(cr, kaart.containerPointToLayerPoint([-px, -py]));
      const ctxR = cr.getContext('2d'); ctxR.setTransform(dpr, 0, 0, dpr, 0, 0); ctxR.clearRect(0, 0, w, h);
      const ctx = c.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
      const z = kaart.getZoom(), schaal = 256 * 2 ** z, min = kaart.getPixelBounds().min;
      const ox = min.x - px, oy = min.y - py;
      const css = getComputedStyle(document.documentElement), kleur = css.getPropertyValue('--archis').trim() || '#5b7fa6', kleurR = css.getPropertyValue('--archis-r').trim() || '#b5651d', bg = css.getPropertyValue('--bg').trim() || '#fff',
        ink = css.getPropertyValue('--ink').trim() || '#222', accent = css.getPropertyValue('--accent').trim() || '#2f5d50';
      const f = filters(), pm = f.perioden.reduce((m, id) => m | (1 << D.perioden.indexOf(id)), 0), tb = f.vondsttype ? D.typen.indexOf(f.vondsttype) : -2;
      const tm = tb >= 0 ? 1 << (4 + tb) : 0;
      const zichtbaar = this._zicht = i => (!pm || (D.p[i] & pm)) && (tb === -2 || (tm && (D.s[i] & tm)));
      const n = D.n; let getekend = 0, dubbelTel = 0;
      this._modus = z >= PUNTEN_ZOOM ? 'punten' : 'groepen';
      this._raster = null;
      if (z >= PUNTEN_ZOOM) {
        const half = z >= 14 ? 3.4 : 2.6; // 1.29.1: kleiner en lichter, de vindplaats-stippen liggen erboven
        ctx.fillStyle = kleur; ctx.globalAlpha = document.documentElement.dataset.theme === "dark" ? .5 : .6; ctx.strokeStyle = bg; ctx.lineWidth = .6;
        const vis = [];
        for (let i = 0; i < n; i++) {
          const x = D.mx[i] * schaal - ox, y = D.my[i] * schaal - oy;
          if (x < -8 || y < -8 || x > w + 8 || y > h + 8 || D.b[i] === 2 || !zichtbaar(i)) continue;   // rapportbijlage-punten (b = 2) worden apart getekend
          if (dubbel(i)) { dubbelTel++; continue; }
          vis.push(i);
          ctx.beginPath(); ctx.arc(x, y, half, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
        }
        ctx.globalAlpha = 1; getekend = vis.length; this._zichtbaar = vis;
      } else {
        // vaste cellen in wereldpixels: bij schuiven blijven de groepen dezelfde
        const cellen = new Map();
        for (let i = 0; i < n; i++) {
          const wx = D.mx[i] * schaal, wy = D.my[i] * schaal;
          if (wx - ox < -CEL * 2 || wy - oy < -CEL * 2 || wx - ox > w + CEL * 2 || wy - oy > h + CEL * 2 || D.b[i] === 2 || !zichtbaar(i)) continue;
          const k = Math.floor(wx / CEL) * 100000 + Math.floor(wy / CEL), e = cellen.get(k);
          if (e) { e.n++; e.sx += D.mx[i]; e.sy += D.my[i]; } else cellen.set(k, { n: 1, sx: D.mx[i], sy: D.my[i] });
        }
        this._raster = cellen;
        ctx.font = '600 11px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        for (const e of cellen.values()) {
          const x = e.sx / e.n * schaal - ox, y = e.sy / e.n * schaal - oy;
          const r = e.n === 1 ? 2.8 : Math.min(9 + 3.6 * Math.log10(e.n), 22);
          ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI);
          ctx.globalAlpha = e.n === 1 ? .6 : .16; ctx.fillStyle = kleur; ctx.fill();
          ctx.globalAlpha = e.n === 1 ? 1 : .6; ctx.strokeStyle = e.n === 1 ? bg : kleur; ctx.lineWidth = e.n === 1 ? .8 : 1; ctx.stroke();
          ctx.globalAlpha = 1;
          if (e.n > 1) { ctx.fillStyle = ink; ctx.fillText(e.n < 1000 ? String(e.n) : (e.n / 1000).toFixed(1).replace('.', ',') + 'k', x, y + .5); }
          getekend++;
        }
      }
      let getekendR = 0; // 1.36.0: meldingen uit DANS-rapportbijlagen (eigen bron, eigen kleur): zichtbaar bij elk zoomniveau, ze zijn weinig
      for (const i of D.rIdx) {
        const x = D.mx[i] * schaal - ox, y = D.my[i] * schaal - oy;
        if (x < -8 || y < -8 || x > w + 8 || y > h + 8 || !zichtbaar(i)) continue;
        ctxR.beginPath(); ctxR.arc(x, y, z >= 14 ? 5.2 : 4.6, 0, 2 * Math.PI); ctxR.fillStyle = kleurR; ctxR.fill();
        ctxR.strokeStyle = bg; ctxR.lineWidth = 1.5; ctxR.stroke(); getekendR++;
      }
      if (this._sel >= 0 && zichtbaar(this._sel)) { // gekozen punt: ring en de nauwkeurigheid van ca. 100 m (de bron geeft geen eigen nauwkeurigheid)
        const ctx = D.b[this._sel] === 2 ? ctxR : c.getContext('2d');   // een rapportbijlage-punt (b = 2) staat op het canvas boven de vlakken
        const x = D.mx[this._sel] * schaal - ox, y = D.my[this._sel] * schaal - oy;
        const rm = 100 / (40075016.686 * Math.cos(D.lat[this._sel] * Math.PI / 180) / schaal);
        ctx.beginPath(); ctx.arc(x, y, Math.max(rm, 7), 0, 2 * Math.PI); ctx.globalAlpha = .12; ctx.fillStyle = accent; ctx.fill();
        ctx.globalAlpha = .75; ctx.strokeStyle = accent; ctx.lineWidth = 1; ctx.stroke(); ctx.globalAlpha = 1;
        ctx.beginPath(); ctx.arc(x, y, 5.5, 0, 2 * Math.PI);
        ctx.fillStyle = D.b[this._sel] === 2 ? kleurR : kleur; ctx.fill(); ctx.strokeStyle = accent; ctx.lineWidth = 2; ctx.stroke();
      }
      c.style.opacity = 1; cr.style.opacity = 1;
      // voor de tests: een groep of punt (buiten de gebieden, daar vangen de vindplaatsen de tik op) dicht bij het midden van het scherm
      this._voorbeeld = null;
      { let bd = 1e12; const mid = grootte.divideBy(2), bekijk = (x, y) => { const cx = x - px, cy = y - py; if (cx < 50 || cy < 110 || cx > grootte.x - 80 || cy > grootte.y - 170) return; const d = (cx - mid.x) ** 2 + (cy - mid.y) ** 2; if (d < bd) { bd = d; this._voorbeeld = [Math.round(cx), Math.round(cy)]; } };
        if (this._modus === 'punten') (this._zichtbaar || []).filter(i => D.g[i] < 0).forEach(i => bekijk(D.mx[i] * schaal - ox, D.my[i] * schaal - oy));
        else if (this._raster) for (const e of this._raster.values()) if (e.n > 1) bekijk(e.sx / e.n * schaal - ox, e.sy / e.n * schaal - oy); }
      const kv = document.getElementById('kaartvlak');
      if (kv) { kv.dataset.archis = getekend; kv.dataset.archisModus = this._modus; kv.dataset.archisVoorbeeld = this._voorbeeld ? this._voorbeeld.join(',') : ''; kv.dataset.archisDubbel = dubbelTel; kv.dataset.archisR = getekendR; kv.dataset.archisMs = (performance.now() - t0).toFixed(1); }
    },
    _klik(e) {
      const kaart = this._kaart, z = kaart.getZoom(), schaal = 256 * 2 ** z, p = kaart.project(e.latlng, z);
      { // eerst de rapportbijlage-punten (altijd getekend): dichtstbijzijnde binnen 22 px
        let br = -1, brd = 22 * 22; const klik0 = kaart.latLngToContainerPoint(e.latlng), min0 = kaart.getPixelBounds().min;
        for (const i of D.rIdx) { if (!this._zicht(i)) continue; const dx = D.mx[i] * schaal - min0.x - klik0.x, dy = D.my[i] * schaal - min0.y - klik0.y, d = dx * dx + dy * dy; if (d < brd) { brd = d; br = i; } }
        if (br >= 0) { this._sel = br; this.herteken(); bij(br, e); return; }
      }
      if (this._modus === 'groepen') {
        const k = Math.floor(p.x / CEL) * 100000 + Math.floor(p.y / CEL), cel = this._raster?.get(k);
        if (!cel) { this._sel = -1; this.herteken(); bij(-1, e); return; }
        if (cel.n === 1) { /* één melding: kies hem via de punten hieronder */ } else {
          const midden = kaart.unproject([cel.sx / cel.n * schaal, cel.sy / cel.n * schaal], z);
          kaart.flyTo(midden, Math.min(Math.max(z + 2, PUNTEN_ZOOM + .5), 14), { duration: .5 });
          return;
        }
      }
      // dichtstbijzijnde punt binnen 22 px (tikzone 44 px, 1.21.0; de stip zelf blijft klein)
      let best = -1, bd = 22 * 22; const klik = kaart.latLngToContainerPoint(e.latlng), min = kaart.getPixelBounds().min;
      const zoek = this._modus === 'punten' ? this._zichtbaar : null;
      const probeer = i => {
        if (!this._zicht(i)) return;
        const dx = D.mx[i] * schaal - min.x - klik.x, dy = D.my[i] * schaal - min.y - klik.y, d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = i; }
      };
      if (zoek) zoek.forEach(probeer); else for (let i = 0; i < D.n; i++) { const wx = D.mx[i] * schaal; if (Math.abs(wx - p.x) < 26 && Math.abs(D.my[i] * schaal - p.y) < 26) probeer(i); }
      this._sel = best; this.herteken(); bij(best, e);
    }
  });
  return new Laag();
}
