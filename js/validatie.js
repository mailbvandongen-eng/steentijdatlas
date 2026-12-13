// Gegevenscontrole. Gedeeld door de browser (beheer) en Node (npm test).
// Geeft een lijst { niveau: 'fout'|'waarschuwing', object, melding } terug.

const ID = { gebied: /^GB-\d{4}$/, vindplaats: /^VP-\d{4}$/, vondst: /^V-\d{4,}$/, bron: /^B-\d{3}$/ };
// vrije licenties waaronder de atlas foto's mag tonen (met naamsvermelding)
export const LICENTIES = new Set(['CC0', 'Public domain', 'CC BY 2.0', 'CC BY 2.5', 'CC BY 3.0', 'CC BY 4.0', 'CC BY-SA 2.0', 'CC BY-SA 2.5', 'CC BY-SA 2.5 nl', 'CC BY-SA 3.0', 'CC BY-SA 3.0 nl', 'CC BY-SA 4.0']);
const NL_BBOX = { minLon: 2.9, maxLon: 7.3, minLat: 50.7, maxLat: 53.7 };

export function valideer(ruw, { provincieVan } = {}) {
  const uit = [];
  const fout = (object, melding) => uit.push({ niveau: 'fout', object, melding });
  const waarsch = (object, melding) => uit.push({ niveau: 'waarschuwing', object, melding });
  const c = ruw.classificatie;
  const cats = new Set(c.categorieen.map(x => x.id));
  const stats = new Set(c.statussen.map(x => x.id));
  const betr = new Set(c.betrouwbaarheid.map(x => x.id));
  const pers = new Set(c.perioden.map(x => x.id));
  const culs = new Set(c.culturen.map(x => x.id));
  const dets = new Set(c.determinatieniveaus.map(x => x.id));
  const ctxs = new Set(c.contexten.map(x => x.id));
  const typen = { archeologie: new Set(c.vondsttypen.archeologie.map(x => x.id)), paleontologie: new Set(c.vondsttypen.paleontologie.map(x => x.id)) };
  const bronIds = new Set();

  for (const b of ruw.bronnen) {
    if (!ID.bron.test(b.id)) fout(b.id, 'ongeldig bron-ID');
    if (bronIds.has(b.id)) fout(b.id, 'dubbel bron-ID');
    bronIds.add(b.id);
    if (!b.titel) fout(b.id, 'bron zonder titel');
    if (!b.auteurs) fout(b.id, 'bron zonder auteur of organisatie');
    if (!b.type) fout(b.id, 'bron zonder type');
    if (!betr.has(b.betrouwbaarheid)) fout(b.id, 'onbekende betrouwbaarheid');
    if (!b.url) waarsch(b.id, 'bron zonder directe URL');
    else if (!/^https:\/\//.test(b.url)) fout(b.id, 'URL moet met https:// beginnen');
    if (b.jaar == null && !['website', 'overheid'].includes(b.type)) waarsch(b.id, 'jaar ontbreekt');
    if (b.linkStatus != null) {
      if (typeof b.linkStatus.werkt !== 'boolean' || !/^\d{4}-\d{2}-\d{2}$/.test(b.linkStatus.gecontroleerd || '')) fout(b.id, 'linkStatus vraagt werkt (true/false) en gecontroleerd (JJJJ-MM-DD)');
      else if (b.linkStatus.werkt === false) waarsch(b.id, `link werkt niet (gecontroleerd ${b.linkStatus.gecontroleerd})`);
    }
  }

  const checkBronnen = (obj, lijst, wat, verplicht = true) => {
    if (!Array.isArray(lijst) || lijst.length === 0) { if (verplicht) fout(obj, `${wat}: geen bron`); return; }
    for (const r of lijst) if (!bronIds.has(r.id)) fout(obj, `${wat}: verwijst naar onbekende bron ${r.id}`);
  };
  const checkGeom = (obj, g) => {
    if (g == null) return;
    const pts = [];
    const walk = a => (typeof a[0] === 'number' ? pts.push(a) : a.forEach(walk));
    if (!['Point', 'MultiPoint', 'Polygon', 'MultiPolygon'].includes(g.type)) { fout(obj, `geometrietype ${g.type} niet ondersteund`); return; }
    walk(g.coordinates);
    for (const [lon, lat] of pts)
      if (!(lon >= NL_BBOX.minLon && lon <= NL_BBOX.maxLon && lat >= NL_BBOX.minLat && lat <= NL_BBOX.maxLat))
        fout(obj, `coördinaat ${lat}, ${lon} ligt buiten Nederland (lon/lat verwisseld?)`);
  };

  const gebiedIds = new Set();
  for (const f of ruw.gebieden.features) {
    const p = f.properties || {};
    const o = p.id || '(zonder ID)';
    if (!ID.gebied.test(p.id)) fout(o, 'ongeldig gebied-ID');
    if (gebiedIds.has(p.id)) fout(o, 'dubbel gebied-ID');
    gebiedIds.add(p.id);
    if (!p.naam) fout(o, 'naam ontbreekt');
    if (!cats.has(p.categorie)) fout(o, `onbekende categorie ${p.categorie}`);
    if (p.subtype) { const sb = (c.subtypes || []).find(x => x.id === p.subtype); if (!sb) fout(o, `onbekend subtype ${p.subtype}`); else if (sb.van !== p.categorie) fout(o, `subtype ${p.subtype} hoort bij ${sb.van}, niet bij ${p.categorie}`); }
    if (!p.provincie) fout(o, 'provincie ontbreekt');
    if (!['voorbeeld', 'gecontroleerd', 'afgeleid'].includes(p.registratie)) fout(o, 'registratie moet voorbeeld, gecontroleerd of afgeleid zijn');
    if (p.registratie === 'afgeleid' && !p.import) fout(o, 'afgeleid gebied zonder vermelding van de import');
    if (f.geometry && f.geometry.type !== 'Point') {
      if (!Array.isArray(p.punt) || p.punt.length !== 2) fout(o, 'vlak zonder ankerpunt (punt)');
      else checkGeom(o, { type: 'Point', coordinates: p.punt });
    }
    if (!p.locatie) fout(o, 'locatieblok ontbreekt');
    else {
      if (f.geometry) checkBronnen(o, p.locatie.bronnen, 'locatie');
      if (typeof p.locatie.gevoelig !== 'boolean') fout(o, 'locatie.gevoelig moet true of false zijn');
      if (!p.locatie.nauwkeurigheid) fout(o, 'locatie.nauwkeurigheid ontbreekt');
    }
    checkGeom(o, f.geometry);
    const anker = f.geometry?.type === 'Point' ? f.geometry.coordinates : p.punt;
    if (f.geometry && anker && provincieVan && !p.locatie?.gevoelig) {
      const pv = provincieVan(anker);
      if (pv && !String(p.provincie).includes(pv)) waarsch(o, `punt ligt in ${pv}, maar provincie is ${p.provincie}`);
    }
    (p.beweringen || []).forEach((b, i) => {
      const w = `bewering ${i + 1}`;
      if (!stats.has(b.status)) fout(o, `${w}: onbekende status ${b.status}`);
      if (!betr.has(b.betrouwbaarheid)) fout(o, `${w}: onbekende betrouwbaarheid`);
      if (!b.tekst) fout(o, `${w}: tekst ontbreekt`);
      checkBronnen(o, b.bronnen, w, b.status !== 'O');
      if (b.status === 'O' && !b.onzekerheid) fout(o, `${w}: status O vraagt een toelichting in onzekerheid`);
    });
    (p.perioden || []).forEach((x, i) => {
      if (!pers.has(x.periode)) fout(o, `periode ${i + 1}: onbekend (${x.periode})`);
      if (x.cultuur && !culs.has(x.cultuur)) fout(o, `periode ${i + 1}: onbekende cultuur ${x.cultuur}`);
      if (!stats.has(x.status)) fout(o, `periode ${i + 1}: onbekende status`);
      checkBronnen(o, x.bronnen, `periode ${i + 1}`);
    });
    (p.tijdlijn || []).forEach((x, i) => checkBronnen(o, x.bronnen, `tijdlijn ${i + 1}`));
    if (p.registratie === 'gecontroleerd' && !(p.beweringen || []).length) waarsch(o, 'gecontroleerd gebied zonder beweringen');
  }

  const NAUWKEURIGHEDEN = ['exact', 'ca. 100 m', 'ca. 500 m', 'ca. 1 km', 'alleen gebied'];
  const gebiedOpId = new Map(ruw.gebieden.features.map(x => [x.properties.id, x]));
  const vpIds = new Set();
  for (const f of ruw.vindplaatsen.features) {
    const p = f.properties;
    if (!ID.vindplaats.test(p.id)) fout(p.id, 'ongeldig vindplaats-ID');
    if (vpIds.has(p.id)) fout(p.id, 'dubbel vindplaats-ID');
    vpIds.add(p.id);
    if (!gebiedIds.has(p.gebied_id)) fout(p.id, `verwijst naar onbekend gebied ${p.gebied_id}`);
    if (!ctxs.has(p.context)) fout(p.id, `onbekende context ${p.context}`);
    if (typeof p.gevoelig !== 'boolean') fout(p.id, 'gevoelig moet true of false zijn');
    const g = gebiedOpId.get(p.gebied_id);
    if (g?.properties.locatie?.gevoelig && !p.gevoelig) fout(p.id, 'vindplaats in gevoelig gebied moet ook gevoelig zijn');
    checkGeom(p.id, f.geometry);
    // 1.7.0: ligging zoals de bron die geeft. Een punt op de kaart alleen met bron en nauwkeurigheid (staat de ligging in een
    // openbare bron, dan mag hij op de kaart; generaliseren alleen als de bron zelf de ligging afschermt).
    const l = p.ligging;
    if (!l || typeof l !== 'object') { fout(p.id, 'ligging ontbreekt (tekst, nauwkeurigheid, bronnen)'); continue; }
    if (!NAUWKEURIGHEDEN.includes(l.nauwkeurigheid)) fout(p.id, `ligging.nauwkeurigheid moet een van ${NAUWKEURIGHEDEN.join(' / ')} zijn`);
    if (!l.tekst) fout(p.id, 'ligging.tekst ontbreekt');
    checkBronnen(p.id, l.bronnen, 'ligging', l.nauwkeurigheid !== 'alleen gebied');
    if (f.geometry && !p.gevoelig && l.nauwkeurigheid === 'alleen gebied') fout(p.id, "punt op de kaart terwijl de ligging 'alleen gebied' is");
    if (f.geometry && !['Point', 'MultiPoint'].includes(f.geometry.type)) fout(p.id, 'vindplaats moet een punt of meerdere punten zijn');
    if (l.labels && (f.geometry?.type !== 'MultiPoint' || l.labels.length !== f.geometry.coordinates.length)) fout(p.id, 'ligging.labels hoort bij elk punt van een MultiPoint');
    if (!f.geometry && l.nauwkeurigheid !== 'alleen gebied') waarsch(p.id, 'ligging heeft een nauwkeurigheid maar geen punt');
  }

  const vIds = new Set();
  for (const v of ruw.vondsten) {
    if (!ID.vondst.test(v.id)) fout(v.id, 'ongeldig vondst-ID');
    if (vIds.has(v.id)) fout(v.id, 'dubbel vondst-ID');
    vIds.add(v.id);
    if (!vpIds.has(v.vindplaats_id)) fout(v.id, `verwijst naar onbekende vindplaats ${v.vindplaats_id}`);
    if (!typen[v.domein]) fout(v.id, `domein moet archeologie of paleontologie zijn`);
    else if (!typen[v.domein].has(v.vondsttype)) fout(v.id, `vondsttype ${v.vondsttype} hoort niet bij ${v.domein}`);
    if (!dets.has(v.determinatie)) fout(v.id, 'onbekend determinatieniveau');
    if (v.domein === 'archeologie' && !pers.has(v.periode)) fout(v.id, 'archeologische vondst zonder geldige periode (gebruik "onb" als onbekend)');
    if (v.domein === 'paleontologie' && v.periode && pers.has(v.periode) && v.periode !== 'onb') waarsch(v.id, 'paleontologische vondst met archeologische periode: controleer');
    if (v.cultuur && !culs.has(v.cultuur)) fout(v.id, `onbekende cultuur ${v.cultuur}`);
    if (!stats.has(v.status)) fout(v.id, 'onbekende status');
    if (!betr.has(v.betrouwbaarheid)) fout(v.id, 'onbekende betrouwbaarheid');
    checkBronnen(v.id, v.bronnen, 'vondst');
  }

  for (const cu of c.culturen) if (!cu.bron_nodig) checkBronnen(cu.id, cu.bronnen, 'cultuur');
  for (const pe of c.perioden) if (!pe.bron_nodig && pe.id !== 'onb') checkBronnen(pe.id, pe.bronnen, 'periode');

  // foto's: alleen met maker, vrije licentie en bron; een kwetsbare vindplaats krijgt geen foto
  const afbIds = new Set();
  for (const a of ruw.afbeeldingen || []) {
    const o = a.id || '(foto zonder ID)';
    if (!/^IMG-[a-z0-9-]+$/.test(a.id || '')) fout(o, 'ongeldig foto-ID');
    if (afbIds.has(a.id)) fout(o, 'dubbel foto-ID');
    afbIds.add(a.id);
    if (!a.maker) fout(o, 'foto zonder maker');
    if (!LICENTIES.has(a.licentie)) fout(o, `licentie ${a.licentie || '(geen)'} staat niet in de lijst van vrije licenties`);
    if (!a.licentieUrl && !/^(Public domain)$/.test(a.licentie || '')) fout(o, 'foto zonder link naar de licentie');
    if (!/^https:\/\//.test(a.bron || '')) fout(o, 'foto zonder bron-URL');
    if (!a.beschrijving) fout(o, 'foto zonder beschrijving');
    if (!a.bestand || !(a.breedte > 0) || !(a.hoogte > 0)) fout(o, 'foto zonder bestand of afmetingen');
    if (a.soort === 'gebied') {
      const g = ruw.gebieden.features.find(f => f.properties.id === a.onderwerp);
      if (!g) fout(o, `onbekend gebied ${a.onderwerp}`);
      else if (g.properties.locatie?.gevoelig) fout(o, `${a.onderwerp} is een kwetsbare vindplaats: geen foto die de plek kan verraden`);
    } else if (a.soort === 'vondsttype') {
      for (const t of [a.onderwerp, ...(a.ookVoor || [])]) if (!typen.archeologie.has(t) && !typen.paleontologie.has(t)) fout(o, `onbekend vondsttype ${t}`);
    } else fout(o, `onbekende soort foto ${a.soort}`);
  }

  // ongebruikte bronnen zijn geen fout, wel een signaal
  const gebruikt = new Set(JSON.stringify([ruw.gebieden, ruw.vondsten, ruw.vindplaatsen, c]).match(/B-\d{3}/g));
  for (const id of bronIds) if (!gebruikt.has(id)) waarsch(id, 'bron wordt nergens gebruikt');
  return uit;
}

// Punt-in-polygoon voor provinciecontrole (ray casting, lon/lat).
export function maakProvincieZoeker(provincies) {
  const inRing = (pt, ring) => {
    let binnen = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) binnen = !binnen;
    }
    return binnen;
  };
  const inPoly = (pt, poly) => inRing(pt, poly[0]) && !poly.slice(1).some(h => inRing(pt, h));
  return pt => {
    for (const f of provincies.features) {
      const g = f.geometry;
      const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
      if (polys.some(p => inPoly(pt, p))) return f.properties.naam;
    }
    return null;
  };
}
