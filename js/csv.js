// CSV lezen en schrijven (RFC 4180, scheidingsteken , of ; automatisch herkend)

export function leesCsv(tekst) {
  tekst = tekst.replace(/^﻿/, '');
  const eersteRegel = tekst.split(/\r?\n/, 1)[0];
  const sep = (eersteRegel.match(/;/g) || []).length > (eersteRegel.match(/,/g) || []).length ? ';' : ',';
  const rijen = [];
  let rij = [], veld = '', inQ = false;
  for (let i = 0; i < tekst.length; i++) {
    const ch = tekst[i];
    if (inQ) {
      if (ch === '"' && tekst[i + 1] === '"') { veld += '"'; i++; }
      else if (ch === '"') inQ = false;
      else veld += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === sep) { rij.push(veld); veld = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && tekst[i + 1] === '\n') i++;
      rij.push(veld); veld = '';
      if (rij.some(v => v !== '')) rijen.push(rij);
      rij = [];
    } else veld += ch;
  }
  rij.push(veld);
  if (rij.some(v => v !== '')) rijen.push(rij);
  const [kop, ...rest] = rijen;
  if (!kop) return [];
  const k = kop.map(x => x.trim());
  return rest.map(r => Object.fromEntries(k.map((naam, i) => [naam, (r[i] ?? '').trim()])));
}

export function schrijfCsv(objecten, kolommen) {
  const q = v => {
    const s = v == null ? '' : String(v);
    return /[",;\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return '﻿' + [kolommen.join(','), ...objecten.map(o => kolommen.map(k => q(o[k])).join(','))].join('\r\n') + '\r\n';
}

// Platte weergave van een gebied voor CSV (beweringen en tijdlijn blijven in GeoJSON)
export const GEBIED_KOLOMMEN = ['id', 'naam', 'categorie', 'provincie', 'gemeente', 'regio', 'registratie', 'lat', 'lon', 'nauwkeurigheid', 'gevoelig', 'locatie_bronnen', 'toestand', 'toegankelijkheid', 'samenvatting'];
export function gebiedNaarRij(f) {
  const p = f.properties, g = f.geometry;
  return {
    id: p.id, naam: p.naam, categorie: p.categorie, provincie: p.provincie, gemeente: p.gemeente ?? '', regio: p.regio ?? '', registratie: p.registratie,
    lat: g?.type === 'Point' ? g.coordinates[1] : '', lon: g?.type === 'Point' ? g.coordinates[0] : '',
    nauwkeurigheid: p.locatie?.nauwkeurigheid ?? '', gevoelig: p.locatie?.gevoelig ? 'ja' : 'nee',
    locatie_bronnen: (p.locatie?.bronnen || []).map(b => b.id).join(' '),
    toestand: p.toestand ?? '', toegankelijkheid: p.toegankelijkheid ?? '', samenvatting: p.samenvatting ?? ''
  };
}
export function rijNaarGebied(r, bestaand) {
  const p = structuredClone(bestaand?.properties || { beweringen: [], perioden: [], tijdlijn: [], open_vragen: [], afbeeldingen: [] });
  Object.assign(p, {
    id: r.id, naam: r.naam, categorie: r.categorie, provincie: r.provincie, gemeente: r.gemeente || null, regio: r.regio || null,
    registratie: r.registratie || 'voorbeeld', toestand: r.toestand || null, toegankelijkheid: r.toegankelijkheid || null, samenvatting: r.samenvatting || ''
  });
  p.locatie = {
    nauwkeurigheid: r.nauwkeurigheid || 'onbekend',
    gevoelig: /^(ja|true|1)$/i.test(r.gevoelig || ''),
    bronnen: (r.locatie_bronnen || '').split(/[\s,]+/).filter(Boolean).map(id => ({ id }))
  };
  const lat = parseFloat(String(r.lat).replace(',', '.')), lon = parseFloat(String(r.lon).replace(',', '.'));
  const geometry = Number.isFinite(lat) && Number.isFinite(lon) ? { type: 'Point', coordinates: [lon, lat] } : (bestaand?.geometry ?? null);
  return { type: 'Feature', geometry, properties: p };
}

export const VONDST_KOLOMMEN = ['id', 'vindplaats_id', 'domein', 'vondsttype', 'aantal', 'determinatie', 'periode', 'cultuur', 'status', 'betrouwbaarheid', 'bronnen', 'omschrijving', 'onzekerheid', 'registratie'];
export const vondstNaarRij = v => ({ ...v, bronnen: (v.bronnen || []).map(b => b.id + (b.pagina ? '@' + b.pagina : '')).join(' ') });
export const rijNaarVondst = r => ({
  ...r, aantal: r.aantal ? Number(r.aantal) : null, cultuur: r.cultuur || null, periode: r.periode || null, onzekerheid: r.onzekerheid || null,
  registratie: r.registratie || 'voorbeeld',
  bronnen: (r.bronnen || '').split(/\s+/).filter(Boolean).map(x => { const [id, pagina] = x.split('@'); return pagina ? { id, pagina } : { id }; })
});

export const BRON_KOLOMMEN = ['id', 'type', 'betrouwbaarheid', 'auteurs', 'titel', 'jaar', 'uitgave', 'pagina', 'doi', 'url', 'opmerking', 'licentie', 'licentieUrl', 'bronvermelding', 'link_werkt', 'link_gecontroleerd'];
// linkStatus ({ werkt, gecontroleerd }) gaat als twee platte kolommen mee in de CSV.
export const bronNaarRij = b => {
  const { linkStatus, ...rest } = b;
  return { ...rest, link_werkt: linkStatus ? (linkStatus.werkt ? 'ja' : 'nee') : '', link_gecontroleerd: linkStatus?.gecontroleerd ?? '' };
};
export const rijNaarBron = r => {
  const { link_werkt, link_gecontroleerd, ...rest } = r;
  const bron = Object.fromEntries(Object.entries({ ...rest, jaar: rest.jaar ? Number(rest.jaar) : null }).filter(([, v]) => v !== ''));
  const werkt = String(link_werkt ?? '').trim().toLowerCase();
  if (werkt || link_gecontroleerd) {
    bron.linkStatus = { werkt: ['ja', 'true', '1', 'werkt'].includes(werkt) ? true : ['nee', 'false', '0'].includes(werkt) ? false : werkt, gecontroleerd: (link_gecontroleerd ?? '').trim() };
  }
  return bron;
};
