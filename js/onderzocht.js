// Kaartlaag "Onderzocht zonder steentijdmelding" (1.32.0). Pas geladen als de laag aangaat (dynamic import vanuit app.js).
// Gegevens: data/onderzocht/index.json en tegels data/onderzocht/<i>_<j>.json (scripts/fase3/onderzocht.py): de omtrekken van veldonderzoeken (boring, proefsleuf,
// opgraving, kartering) uit ARCHIS 2 (RCE, 2002-2015, CC0 1.0) waarbij geen steentijdmelding in of op 100 m van de omtrek ligt. De kaart haalt alleen de tegels op die in beeld
// komen. Getekend als lichtgrijze, dunne diagonale arcering op een eigen canvas (de kaart eronder blijft zichtbaar); heel kleine omtrekken als vlak lichtgrijs.
// "Niet gemeld" is niet "niet aanwezig": een boring of proefsleuf ziet maar een klein deel van de bodem en meldingen na 2015 ontbreken.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const MIN_ZOOM = 11, PAD = 0.2, HATCH = 8, KLEIN = 14;
const TYPEN = { boring: 'Booronderzoek', proefsleuf: 'Proefputten of proefsleuven', opgraving: 'Opgraving', kartering: 'Veldkartering' };

export async function laad(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`Kon ${url} niet laden (${r.status})`);
  return r.json();
}

// Tegel -> omtrekken met bounding box (graden)
function leesTegel(d) {
  const uit = []; let k = 0; const [ox, oy] = d.o;
  for (let i = 0; i < d.n.length; i++) {
    const n = d.n[i], xs = new Float64Array(n), ys = new Float64Array(n);
    let x = ox, y = oy, w = 1e9, z = 1e9, o = -1e9, no = -1e9;
    for (let j = 0; j < n; j++) {
      x += d.v[k++]; y += d.v[k++]; xs[j] = x / 1e5; ys[j] = y / 1e5;
      if (xs[j] < w) w = xs[j]; if (xs[j] > o) o = xs[j]; if (ys[j] < z) z = ys[j]; if (ys[j] > no) no = ys[j];
    }
    uit.push({ t: d.a[i] >> 4, j: d.a[i] & 15, xs, ys, b: [w, z, o, no] });
  }
  return uit;
}

function binnen(p, lon, lat) {   // punt-in-polygon (ray casting) in graden
  let a = false; const { xs, ys } = p;
  for (let i = 0, j = xs.length - 1; i < xs.length; j = i++)
    if ((ys[i] > lat) !== (ys[j] > lat) && lon < (xs[j] - xs[i]) * (lat - ys[i]) / (ys[j] - ys[i]) + xs[i]) a = !a;
  return a;
}

// Kaartje of popup voor één of meer omtrekken op de aangetikte plek
export function kaartjeHtml(lijst, idx) {
  const b = idx.bron, jr = p => idx.jaar0 + p.j, naam = p => TYPEN[idx.types[p.t]] || idx.types[p.t];
  const kop = lijst.length === 1 ? `Onderzoek ${jr(lijst[0])}` : `${lijst.length} onderzoeken op deze plek`;
  const regels = lijst.slice(0, 6).map(p => `<small><b>${esc(naam(p))}</b> · ${jr(p)}</small>`).join('') + (lijst.length > 6 ? `<small>… en ${lijst.length - 6} meer</small>` : '');
  return `<div class="kaartje-link vp-kaartje onz-kaartje" style="--c:var(--onderzocht)">
    <span class="kaartje-kop"><b>${esc(kop)}</b><span class="badge onz-badge">Veldonderzoek</span></span>
    ${regels}
    <small class="onz-wat">Geen steentijdvondst gemeld in ARCHIS 2 (${idx.jaar0}–${idx.jaar1}).</small>
    <small class="onz-let">Let op: niet gemeld is niet hetzelfde als niet aanwezig. Een boring of proefsleuf onderzoekt maar een klein deel van de grond, en meldingen na ${idx.jaar1} staan niet in deze bron.</small>
    <small class="vp-ligging">Bron: <a href="${esc(b.url)}" target="_blank" rel="noopener">Archis - versie 2 (RCE, 2002–2015)</a>, onderzoeken, ${esc(b.licentie)}. Een steentijdmelding binnen ${b.afstand_m} m van de omtrek telt als steentijdmelding. Omtrekken vereenvoudigd.</small></div>`;
}

export function maakLaag(L, idx, { bij, pane }) {
  const tegels = new Map(), bezig = new Map();
  const heeft = new Set(idx.tegels);
  const Laag = L.Layer.extend({
    options: { attribution: 'Onderzocht: <a href="' + idx.bron.url + '" target="_blank" rel="noopener">ARCHIS 2 (RCE, CC0)</a>' },
    onAdd(kaart) {
      this._kaart = kaart;
      const c = this._canvas = L.DomUtil.create('canvas', 'onz-canvas leaflet-zoom-hide'); c.setAttribute('aria-hidden', 'true');
      kaart.getPane(pane).appendChild(c);
      this._peiler = new MutationObserver(() => this.herteken());
      this._peiler.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
      kaart.on('click', this._klik, this);
      this.ververs();
    },
    onRemove(kaart) {
      this._peiler.disconnect(); kaart.off('click', this._klik, this);
      L.DomUtil.remove(this._canvas); this._canvas = null; this._weg = true;
      const kv = document.getElementById('kaartvlak'); if (kv) { kv.dataset.onderzocht = 0; kv.dataset.onderzochtTegels = 0; }
    },
    getEvents() { return { moveend: this.ververs, zoomend: this.ververs, resize: this.ververs, zoomstart: () => { if (this._canvas) this._canvas.style.opacity = 0; } }; },
    _nodig() {   // tegels die (met marge voor grote omtrekken) in beeld komen
      const k = this._kaart; if (k.getZoom() < MIN_ZOOM) return [];
      const bd = k.getBounds().pad(PAD), mx = idx.max_omvang[0] / 2, my = idx.max_omvang[1] / 2, [cl, ca] = idx.cel, [ol, oa] = idx.oorsprong;
      const i0 = Math.floor((bd.getWest() - mx - ol) / cl), i1 = Math.floor((bd.getEast() + mx - ol) / cl), j0 = Math.floor((bd.getSouth() - my - oa) / ca), j1 = Math.floor((bd.getNorth() + my - oa) / ca);
      const uit = [];
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) if (heeft.has(i + '_' + j)) uit.push(i + '_' + j);
      return uit;
    },
    async ververs() {
      if (!this._kaart || !this._canvas) return;
      const nodig = this._nodig().filter(s => !tegels.has(s));
      this.herteken();
      if (!nodig.length) return;
      await Promise.all(nodig.map(s => bezig.get(s) || (bezig.set(s, fetch(`data/onderzocht/${s}.json`, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(d => { tegels.set(s, leesTegel(d)); }).catch(() => {}).finally(() => bezig.delete(s))), bezig.get(s))));
      if (this._kaart && this._canvas) this.herteken();
    },
    herteken() {
      const kaart = this._kaart, c = this._canvas; if (!kaart || !c) return;
      const t0 = performance.now(), g = kaart.getSize(), px = Math.round(g.x * PAD), py = Math.round(g.y * PAD), w = g.x + 2 * px, h = g.y + 2 * py, dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); c.style.width = w + 'px'; c.style.height = h + 'px'; }
      L.DomUtil.setPosition(c, kaart.containerPointToLayerPoint([-px, -py]));
      const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
      c.style.opacity = 1;
      const z = kaart.getZoom(), kv = document.getElementById('kaartvlak');
      if (z < MIN_ZOOM) { if (kv) { kv.dataset.onderzocht = 0; kv.dataset.onderzochtTegels = tegels.size; } return; }
      const schaal = 256 * 2 ** z, min = kaart.getPixelBounds().min, ox = min.x - px, oy = min.y - py;
      const donker = document.documentElement.dataset.theme === 'dark', kleur = donker ? '#b4bcc6' : '#5d6672';
      // hatch-patroon: diagonale lijnen, vast aan de wereld (geen verspringen bij schuiven)
      const pt = document.createElement('canvas'); pt.width = pt.height = HATCH * dpr;
      const pc = pt.getContext('2d'); pc.scale(dpr, dpr); pc.strokeStyle = kleur; pc.globalAlpha = donker ? .55 : .6; pc.lineWidth = 1;
      pc.beginPath(); for (const o of [-HATCH, 0, HATCH]) { pc.moveTo(o, HATCH); pc.lineTo(o + HATCH, 0); } pc.stroke();
      const pat = ctx.createPattern(pt, 'repeat');
      pat.setTransform(new DOMMatrix().translate(-(Math.round(ox) % HATCH), -(Math.round(oy) % HATCH)).scale(1 / dpr));
      const mx = lon => (lon + 180) / 360 * schaal - ox, my = lat => { const s = Math.sin(lat * Math.PI / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * schaal - oy; };
      let n = 0;
      ctx.lineJoin = 'round';
      for (const lijst of tegels.values()) for (const p of lijst) {
        const x0 = mx(p.b[0]), x1 = mx(p.b[2]), y1 = my(p.b[1]), y0 = my(p.b[3]);
        if (x1 < -4 || y1 < -4 || x0 > w + 4 || y0 > h + 4) continue;
        ctx.beginPath();
        for (let i = 0; i < p.xs.length; i++) { const x = mx(p.xs[i]), y = my(p.ys[i]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.closePath();
        if (Math.max(x1 - x0, y1 - y0) < KLEIN) { ctx.globalAlpha = donker ? .3 : .28; ctx.fillStyle = kleur; ctx.fill(); }
        else { ctx.globalAlpha = 1; ctx.fillStyle = pat; ctx.fill(); }
        ctx.globalAlpha = donker ? .45 : .4; ctx.strokeStyle = kleur; ctx.lineWidth = .7; ctx.stroke(); ctx.globalAlpha = 1;
        n++;
      }
      if (kv) { kv.dataset.onderzocht = n; kv.dataset.onderzochtTegels = tegels.size; kv.dataset.onderzochtMs = (performance.now() - t0).toFixed(1); }
    },
    _klik(e) {
      if (this._kaart.getZoom() < MIN_ZOOM) return;
      const { lng, lat } = e.latlng, tik = 6 * 360 / (256 * 2 ** this._kaart.getZoom()), lijst = [];   // 6 px marge voor heel kleine omtrekken
      for (const l of tegels.values()) for (const p of l) {
        if (lng < p.b[0] - tik || lng > p.b[2] + tik || lat < p.b[1] - tik / 2 || lat > p.b[3] + tik / 2) continue;
        const klein = p.b[2] - p.b[0] < 2 * tik && p.b[3] - p.b[1] < tik;   // heel kleine omtrek: de marge telt
        if (klein || binnen(p, lng, lat)) lijst.push(p);
      }
      if (lijst.length) bij(lijst, e.latlng);
    },
  });
  return new Laag();
}
