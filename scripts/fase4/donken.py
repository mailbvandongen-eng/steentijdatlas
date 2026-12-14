"""Fase 4, stap 2 (1.27.0): rivierduinen en donken (categorie 4, subtype 'rivierduin') afleiden uit open data.

Rivierduinen zijn zandige ruggen uit de laatste ijstijd in het rivierengebied. Veel ervan liggen onder een laag klei of veen (donken);
daar woonden en jaagden steentijdmensen, en daarom liggen er opvallend veel vindplaatsen. Alles objectief en met open bronnen:
  - BRO Geomorfologische Kaart van Nederland 1:50.000, versie V2025-01 (WENR/BRO, PDOK, CC0 1.0): landvorm B57 'Rivierduin'.
    De kaart noemt de dekking per vlak: 'al dan niet bedekt met overstromingsmateriaal en/of veen' (yov), 'bedekt met kust- of stuifzandduinen' (s), 'al dan niet met oud-bouwlanddek' (yc), of niets.
    Een eigen landvorm 'donk' of 'begraven duin' kent de kaart niet; de bedekte rivierduinen zitten dus in B57 (cover yov).
  - Een open landelijke donkenkaart is niet gevonden (zoekronde 14-12-2026: data.overheid.nl, PDOK, NGR, DANS); daarom komt er niets bij en tekenen we niets zelf.
  - ARCHIS 1 (CC BY-SA 4.0) en ARCHIS 2 (CC0 1.0) steentijdmeldingen, AMK 2014 (CC BY 4.0) steentijdterreinen: bewijs, binnen het vlak of op <= 100 m.
  - TOP10NL (CC BY 4.0) en Bestuurlijke gebieden: namen, woonplaats, gemeente, provincie.
Drempel (instelbaar): >= 1 AMK-steentijdterrein, of >= 2 meldingen. Rivierduinen zonder steentijdbewijs worden niet opgenomen.

  python3 scripts/fase4/donken.py analyse     verdeling, schrijft niets in data/
  python3 scripts/fase4/donken.py bouw        gebieden schrijven (--min-meld 2 --amk-min 1 --rand 100 ...); ID's blijven bij herhalen
Daarna: werkbestand.py --donken, citaatcheck.py, importeer.py, amk_landelijk.py werkbestand --groep donken, aanvullen.py (docs/FASE4.md).
"""
import argparse, collections, csv, json, os, re, sqlite3, sys, warnings
warnings.filterwarnings('ignore')
HIER = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HIER)
import vondstrijk as V
from shapely import wkb
from shapely.geometry import shape, Point
from shapely.ops import transform, unary_union
from shapely.strtree import STRtree

IMPORT = 'fase4-donken'
IMPORT_AMK = 'fase4-donken-amk'   # 1.28.0: tweede route, AMK-terreinen waarvan de omschrijving zelf donk, rivierduin of stroomrug noemt
WERK = V.WERK
P = dict(min_meld=2, amk_min=1, rand=100.0, vereenvoudig=8.0, min_ha=0.5, max_ha=800.0, buffer=250.0)
# --- 1.28.0, tweede route: de AMK-omschrijving noemt zelf een donk, rivierduin, stroomrug of kreekrug
AMK_TERM = re.compile(r'\b(donk(?:en|je|jes|encomplex|helling)?|rivierduin(?:en|tje|tjes|encomplex|complex|engebied|gebied)?|stroomrug(?:gen)?|kreekrug(?:gen)?)\b', re.I)
AMK_NAAM = re.compile(r'rivierduin(?:en)?gebied\s+(?:swifterbant|zuidelijk\s+flevoland)|rivierduidgebied\s+swifterbant', re.I)   # naam van een milieubeschermingsgebied, geen beschrijving van het terrein
# handmatig nagelopen (omschrijving gelezen); niet opgenomen omdat de omschrijving het terrein zelf niet op een donk, rivierduin of stroomrug plaatst
UITGESLOTEN = {
    3666: 'omschrijving zegt "mogelijk"; geen vaststelling',
    10471: '"donkzand" (aangeboord ten zuiden van het slot), niet de plek zelf',
    11202: 'ligt "aan de rand van" een rivierduincomplex, niet erop',
    11966: 'rivierduin alleen als vermoeden in de ondergrond',
    12435: 'omschrijving zegt dat het vermeende rivierduin verspoeld zand bleek',
    13377: 'noemt alleen het gebied ("rivierengebied met dekzandruggen en rivierduinen")', 13728: 'idem', 13729: 'idem', 13730: 'idem', 13731: 'idem',
    15830: 'noemt alleen het beschermingsgebied; terrein van 0,1 ha',
}
BEDEKT = {'yov', 'ov', 'v', 'w', 'k', 'kv', 'kd', 'ykd', 'yms', 'ms'}   # dekking met klei, veen of overstromingsmateriaal


def lees_gmk_b57():
    c = sqlite3.connect(os.path.join(V.BRON, 'gmk', 'bro-geomorfologischekaart.gpkg'))
    meta = c.execute('select * from geomorphological_map limit 1').fetchone()
    uit = []
    for ident, cov, covoms, blob in c.execute("select identification, additional_surface_cover_code, additional_surface_cover_description, geom from geomorphological_area where landform_subgroup_code='B57'"):
        env = {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}[(blob[3] >> 1) & 7]
        g = wkb.loads(bytes(blob[8 + env:])).buffer(0)
        if g.is_empty: continue
        uit.append({'id': ident, 'code': 'B57', 'oms': 'Rivierduin', 'cov': cov, 'covoms': covoms, 'bedekt': cov in BEDEKT, 'bouwland': bool(covoms and V.OUD_BOUWLAND.search(covoms)), 'geom': g})
    return uit, meta


def bereken(p):
    gmk, meta = lees_gmk_b57()
    mel = V.lees_meldingen()
    geb, stu = V.lees_stuifzand()
    amk = V.lees_amk()
    stu_rand = stu.buffer(100)
    boom = STRtree([x['geom'] for x in gmk])
    ouder = list(range(len(gmk)))
    def zoek(a):
        while ouder[a] != a: ouder[a] = ouder[ouder[a]]; a = ouder[a]
        return a
    a, b = boom.query([x['geom'] for x in gmk], predicate='intersects')
    for i, j in zip(a, b):
        if i < j: ouder[zoek(i)] = zoek(j)
    comp = collections.defaultdict(list)
    for i in range(len(gmk)): comp[zoek(i)].append(i)
    buiten = [m for m in mel if not stu_rand.contains(Point(m['x'], m['y']))]
    pts = [Point(m['x'], m['y']) for m in buiten]
    mboom = STRtree(pts); aboom = STRtree([x['geom'] for x in amk])
    stukken = []; stat = collections.Counter()
    for c, idx in comp.items():
        basis = unary_union([gmk[i]['geom'] for i in idx]).difference(stu)
        for deel in V.delen(basis):
            if V.ha(deel) < p['min_ha']: stat['te_klein'] += 1; continue
            zone = deel.buffer(p['rand'])
            pb = [int(i) for i in mboom.query(zone, predicate='contains')]
            at = [amk[int(k)] for k in aboom.query(zone, predicate='intersects') if amk[int(k)]['geom'].intersects(zone)]
            if not pb and not at: continue
            eenheden = [(deel, pb, at)]
            if V.ha(deel) > p['max_ha']:   # te groot: omgeving van de meldingen en terreinen
                kl = unary_union([pts[i].buffer(p['buffer']) for i in pb] + [t['geom'].buffer(p['buffer']) for t in at]).intersection(deel)
                eenheden = []
                for k in V.delen(kl):
                    z = k.buffer(p['rand'])
                    pk = [i for i in pb if z.covers(pts[i])]; ak = [t for t in at if t['geom'].intersects(z)]
                    if pk or ak: eenheden.append((k, pk, ak))
                stat['geknipt'] += 1
            for geom, pbk, atk in eenheden:
                if V.ha(geom) < p['min_ha']: continue
                lv = collections.Counter(); bd = 0.0; bl = 0.0; cv = collections.Counter()
                for gi_ in boom.query(geom, predicate='intersects'):
                    if zoek(int(gi_)) != c: continue
                    o = gmk[int(gi_)]['geom'].intersection(geom).area / 1e4
                    if o <= 0: continue
                    cv[gmk[int(gi_)]['covoms'] or 'zonder dekking'] += o
                    lv[('B57', 'Rivierduin')] += o
                    if gmk[int(gi_)]['bedekt']: bd += o
                    if gmk[int(gi_)]['bouwland']: bl += o
                locs = {(buiten[i]['x'], buiten[i]['y']) for i in pbk}
                stukken.append({'geom': geom, 'meld': [buiten[i] for i in pbk], 'n': len(pbk), 'loc': len(locs), 'amk': atk, 'amk_hoog': [t for t in atk if 'hoge' in t['waarde']],
                                'landvorm': lv, 'bedekt_ha': bd, 'bouwland_ha': bl, 'dekking': cv, 'ha': V.ha(geom), 'groot_stuk': V.ha(deel) > p['max_ha'], 'comp': c})
    return stukken, gmk, meta, stat, geb


def zin_met_term(tekst):
    """(letterlijk citaat, term) uit de AMK-omschrijving: de zin met de term; is die langer dan 300 tekens, dan een aaneengesloten stuk rond de term"""
    t = re.sub(r'\s+', ' ', tekst or '')
    schoon = AMK_NAAM.sub(lambda m: ' ' * len(m.group(0)), t)
    ms = list(AMK_TERM.finditer(schoon))
    if not ms: return None, None
    # voorkeur: donk, dan rivierduin, dan stroomrug/kreekrug (de eerste vermelding van die soort)
    m = next((x for pre in ('donk', 'rivierduin', 'stroom', 'kreek') for x in ms if x.group(0).lower().startswith(pre)), ms[0])
    grens = [0] + [x.end() for x in re.finditer(r'(?<!\bv)(?<!\bca)(?<!\bnr)[.!?]\s+(?=[A-ZÀ-Ý„"(])', t)] + [len(t)]
    zinnen = list(zip(grens[:-1], grens[1:]))
    b, e = next((a, z) for a, z in zinnen if a <= m.start() < z or z > m.start())
    zin = t[b:e].strip()
    if len(zin) > 300:
        b2 = max(b, t.rfind(' ', 0, max(m.start() - 120, 0)) + 1 if m.start() > 120 else b); e2 = min(e, t.find(' ', min(m.end() + 120, e)) if t.find(' ', min(m.end() + 120, e)) > 0 else e)
        zin = t[b2:e2].strip()
    return zin, m.group(0).lower()


def amk_stukken(p, buiten, pts, bestaand):
    """Tweede route (1.28.0): AMK-steentijdterreinen (soort en periode steentijd) waarvan de omschrijving zelf een donk, rivierduin of stroomrug/kreekrug noemt.
    Begrenzing = het AMK-terrein (AMK 2014, CC BY 4.0). Terreinen die een bestaand gebied raken tellen niet (niet dubbel); aansluitende terreinen worden een gebied."""
    import amk_landelijk as A
    mboom = STRtree(pts)
    bboom = STRtree(bestaand)
    kand = []; stat = collections.Counter()
    for ft, lab, om in A.steentijd_terreinen():
        if not lab: continue
        q = ft['properties']; nr = q['monumentnummer']
        zin, term = zin_met_term(q['omschrijving'])
        if not zin: continue
        if nr in UITGESLOTEN: stat['uitgesloten'] += 1; continue
        g = shape(ft['geometry']).buffer(0)
        if len(bboom.query(g, predicate='intersects')): stat['al_in_gebied'] += 1; continue
        kand.append({'nr': nr, 'geom': g, 'waarde': q['kwaliteitswaarde'], 'zin': zin, 'term': term, 'toponiem': q['toponiem'], 'label': q['txt_label']})
    # aansluitende terreinen samen
    ouder = list(range(len(kand)))
    def zoek(a):
        while ouder[a] != a: ouder[a] = ouder[ouder[a]]; a = ouder[a]
        return a
    kb = STRtree([k['geom'] for k in kand])
    for i, k in enumerate(kand):
        for j in kb.query(k['geom'].buffer(1), predicate='intersects'):
            if int(j) != i: ouder[zoek(i)] = zoek(int(j))
    comp = collections.defaultdict(list)
    for i in range(len(kand)): comp[zoek(i)].append(kand[i])
    stukken = []
    for leden in comp.values():
        geom = unary_union([k['geom'] for k in leden])
        zone = geom.buffer(p['rand'])
        pb = [int(i) for i in mboom.query(zone, predicate='contains')]
        vorm = 'Donk' if any(k['term'].startswith('donk') for k in leden) else 'Rivierduin' if any(k['term'].startswith('rivierduin') for k in leden) else 'Stroomrug'
        stukken.append({'geom': geom, 'meld': [buiten[i] for i in pb], 'n': len(pb), 'loc': len({(buiten[i]['x'], buiten[i]['y']) for i in pb}), 'amk': leden, 'amk_hoog': [],
                        'landvorm': collections.Counter(), 'bedekt_ha': 0.0, 'bouwland_ha': 0.0, 'dekking': collections.Counter(), 'ha': V.ha(geom), 'groot_stuk': False,
                        'amk_vorm': vorm, 'subtype': 'stroomrug' if vorm == 'Stroomrug' else 'rivierduin', 'import': IMPORT_AMK})
    stat['gebieden'] = len(stukken)
    return stukken, stat


def haalt(s, p):
    if len(s['amk']) >= p['amk_min']: return 'amk'
    if s['n'] >= p['min_meld']: return 'meldingen'
    return None


def verdeling(stukken, p):
    t = collections.Counter(min(s['n'], 10) for s in stukken)
    r = ['stukken met bewijs (melding of AMK): %d; meldingen per stuk (>= 10 samen): %s' % (len(stukken), ', '.join(f'{k}: {t[k]}' for k in sorted(t)))]
    ta = collections.Counter(min(len(s['amk']), 5) for s in stukken)
    r.append('AMK-steentijdterreinen per stuk: ' + ', '.join(f'{k}: {ta[k]}' for k in sorted(ta)))
    for mm in (1, 2, 3, 4, 5):
        r.append(f'  >= {mm} meldingen (alleen meldingen): {sum(1 for s in stukken if s["n"] >= mm)}; of >= 1 AMK: {sum(1 for s in stukken if s["n"] >= mm or s["amk"])}')
    r.append('  alleen 1 melding en geen AMK: %d; geen melding wel AMK: %d' % (sum(1 for s in stukken if s['n'] == 1 and not s['amk']), sum(1 for s in stukken if s['n'] == 0)))
    return r


V.LANDVORMEN['B57'] = ('Rivierduin', 'rivierduin')


def naamstuk(s):
    if s.get('amk_vorm'): return s['amk_vorm']
    return 'Donk' if s['bedekt_ha'] >= .5 * s['ha'] else 'Rivierduin'


def vervang(bs, auto, nieuw):
    """vervang de beweringen met dit 'auto'-merk op hun plaats (volgorde blijft gelijk bij herhalen)"""
    i = next((k for k, b in enumerate(bs) if b.get('auto') == auto), len(bs))
    return [b for b in bs[:i] if b.get('auto') != auto] + nieuw + [b for b in bs[i:] if b.get('auto') != auto]


UITLEG = {'Donk': "Een donk is een rivierduin dat onder een laag klei of veen is verdwenen: een zandige hoogte in het natte rivierengebied.",
          'Rivierduin': "Een rivierduin is een duin van zand dat de wind heeft opgeblazen, in het rivierengebied.",
          'Stroomrug': "Een stroomrug is een lange, hoger gelegen rug in het rivierengebied, gevormd door de afzettingen van een oude rivierloop."}


def nieuw_amk(s, oud, nieuw, wgs, p, bronnen, top10):
    """Gebied uit AMK-terreinen (tweede route): begrenzing = het terrein, bewering met het letterlijke citaat uit de AMK-omschrijving"""
    amk = next(b for b in bronnen if b['titel'].startswith('Archeologische Monumenten Kaart (AMK 2014)'))
    vorm = s['amk_vorm']; gem, prov = s['gem']
    nrs = sorted(k['nr'] for k in s['amk'])
    bew = []
    for k in sorted(s['amk'], key=lambda k: k['nr']):
        verw = 'Rivierduin' if k['term'].startswith('rivierduin') else 'Donk' if k['term'].startswith('donk') else 'Stroomrug'
        bew.append({'onderwerp': 'geologie', 'status': 'C', 'betrouwbaarheid': 'middel', 'bronnen': [{'id': amk['id'], 'pagina': f"AMK-{k['nr']}", 'citaat': k['zin']}], 'auto': 'amk-donken',
                    'tekst': f"De omschrijving van AMK-terrein {k['nr']} (RCE, stand 2014) noemt de plek zelf met het woord ‘{k['term']}’: „{k['zin']}”",
                    'onzekerheid': 'Alleen de AMK-omschrijving zegt dit; er is geen aparte kaart of boring bij gevonden. De AMK 2014 is een statisch bestand.'})
    sam = (f"{vorm} volgens de omschrijving van " + (f"het terrein met monumentnummer {nrs[0]}" if len(nrs) == 1 else 'de terreinen met monumentnummer ' + ', '.join(map(str, nrs))) + f" in de Archeologische Monumentenkaart (RCE, stand 2014), {'in ' + gem if gem else 'zonder gemeente'}, ongeveer {V.fmt(s['ha'])} hectare. "
           + UITLEG[vorm] + " De begrenzing is die van het AMK-terrein; de geomorfologische kaart toont hier geen rivierduin. "
           "Het gebied is afgeleid: in het AMK ligt hier een steentijdterrein.")
    props = {'id': s['id'], 'naam': s['naam'], 'categorie': 'cat4', 'subtype': s['subtype'], 'provincie': prov, 'gemeente': gem, 'regio': None, 'registratie': 'voorbeeld', 'import': IMPORT_AMK,
             'punt': [round(c, 5) for c in transform(V.NAAR_WGS, s['rp']).coords[0]], 'oppervlakte_ha': round(s['ha'], 1),
             'locatie': {'nauwkeurigheid': 'begrenzing van het AMK-terrein (Archeologische Monumenten Kaart 2014, RCE), randen vereenvoudigd tot ca. 2 m', 'bronnen': [{'id': amk['id']}], 'gevoelig': False},
             'naam_bron': [{'id': top10['id']}], 'toestand': 'Onbekend.', 'toegankelijkheid': 'Onbekend.', 'samenvatting': sam,
             'beweringen': bew, 'perioden': [], 'tijdlijn': [], 'open_vragen': [], 'afbeeldingen': []}
    if s['id'] in oud:
        q = oud[s['id']]['properties']; oud[s['id']]['geometry'] = V.rond(wgs)
        for k in ('punt', 'oppervlakte_ha', 'locatie', 'provincie', 'gemeente', 'subtype'): q[k] = props[k]
        q['beweringen'] = vervang(q['beweringen'], 'amk-donken', bew)
        if 'fase3' not in q.get('verdieping', []): q['samenvatting'] = sam
    else:
        nieuw.append({'type': 'Feature', 'geometry': V.rond(wgs), 'properties': props})


def schrijf(stukken, meta, p, route):
    import importeer as I
    geb = I.laad('gebieden.geojson'); bronnen = I.laad('bronnen.json'); log = I.laad('wijzigingen.json')
    gmk = next(b for b in bronnen if b['titel'] == V.BRON_GMK['titel'])
    if 'Rivierduinen en donken (1.27.0)' not in gmk['opmerking']:
        gmk['opmerking'] += ' Rivierduinen en donken (1.27.0): landvorm B57 Rivierduin, dus ook de met klei of veen bedekte rivierduinen (dekking yov: al dan niet bedekt met overstromingsmateriaal en/of veen); een aparte landvorm donk bestaat in de kaart niet; zie docs/FASE4.md.'
    top10 = next(b for b in bronnen if b['titel'].startswith('Basisregistratie Topografie: TOP10NL (geografische gebieden en plaatsen)'))
    oud = {f['properties']['id']: f for f in geb['features'] if f['properties'].get('import') in (IMPORT, IMPORT_AMK)}
    oud_rd = {i: transform(V.NAAR_RD, shape(f['geometry'])) for i, f in oud.items() if f['geometry']}
    hoogste = max(int(f['properties']['id'][3:]) for f in geb['features']); gebruikt = set()
    for s in sorted(stukken, key=lambda x: -x['ha']):
        beste, ov = None, 0
        for i, og in oud_rd.items():
            if i in gebruikt or (oud[i]['properties'].get('import') == IMPORT_AMK) != (s.get('import') == IMPORT_AMK): continue
            o = og.intersection(s['geom']).area if og.intersects(s['geom']) else 0
            if o > ov: beste, ov = i, o
        if beste and ov > .3 * s['geom'].area: s['id'] = beste; gebruikt.add(beste)
        else: hoogste += 1; s['id'] = f'GB-{hoogste:04d}'
    vast = {s['id']: oud[s['id']]['properties']['naam'] for s in stukken if s['id'] in oud}
    andere = [f['properties']['naam'] for f in geb['features'] if f['properties'].get('import') not in (IMPORT, IMPORT_AMK)]
    nieuwe = [s for s in stukken if s['id'] not in vast]
    # namen: Donk/Rivierduin als landvormnaam (voor "bij <plaats>" en de onderscheiding); TOP10NL-naam gaat voor
    for s in stukken: s['lvnaam'] = naamstuk(s)
    saved = V.landvormnaam
    V.landvormnaam = lambda s: naamstuk(s)
    V.geef_namen(stukken, andere)   # ook voor bestaande: gemeente en plaats; hun vaste naam komt hieronder terug
    V.landvormnaam = saved
    for s in stukken:
        if s['id'] in vast: s['naam'] = vast[s['id']]
    # kleine donken vlak bij elkaar kunnen na "deel" nog dezelfde naam hebben: dan afstand en richting ten opzichte van de woonplaats (op 50 m), nooit een volgnummer
    from collections import defaultdict
    t = defaultdict(list)
    for s in stukken: t[V.norm(s['naam'])].append(s)
    for nm, fs in t.items():
        if len(fs) < 2 or any(V.norm(x) == nm for x in andere) is False and False: continue
        for s in fs:
            if s['id'] in vast or not s.get('plaats'): continue
            pl = s['plaats'][1]; af = int(round(pl.distance(s['rp']) / 50.0)) * 50
            s['naam'] = f"{s['lvnaam']} ca. {af} m {V.RICHTING[V.hoek(pl.centroid, s['rp'])]} van {s['plaats'][0]}" if af >= 50 else f"{s['lvnaam']} in {s['plaats'][0]}"
    rest = defaultdict(int)
    for s in stukken: rest[V.norm(s['naam'])] += 1
    for x in andere: rest[V.norm(x)] += 1
    dubbel = [k for k, v in rest.items() if v > 1]
    if dubbel: sys.exit('nog dubbele namen: %s' % dubbel)
    nieuw = []
    for s in sorted(stukken, key=lambda x: x['id']):
        wgs = transform(V.NAAR_WGS, s['geom'].simplify(2.0 if s.get('import') == IMPORT_AMK else p['vereenvoudig'], preserve_topology=True))
        if s.get('import') == IMPORT_AMK:
            nieuw_amk(s, oud, nieuw, wgs, p, bronnen, top10); continue
        bed = s['bedekt_ha']
        cov = [f'{V.fmt(o)} ha {oms}' for oms, o in s['dekking'].most_common()]
        bew = [{'onderwerp': 'geologie', 'status': 'C', 'betrouwbaarheid': 'hoog', 'bronnen': [{'id': gmk['id']}], 'auto': 'gmk-donken',
                'tekst': 'De geomorfologische kaart (een kaart van landvormen) toont hier een rivierduin van ' + V.fmt(s['ha']) + ' hectare. Dekking volgens de kaart: ' + ', '.join(cov[:4]) + '.'}]
        if s['bouwland_ha'] >= .5:
            bew.append({'onderwerp': 'landschap', 'status': 'C', 'betrouwbaarheid': 'hoog', 'bronnen': [{'id': gmk['id']}], 'auto': 'gmk-donken',
                        'tekst': f"Op ongeveer {V.fmt(s['bouwland_ha'])} hectare heeft de kaart een oud-bouwlanddek (de bovengrond van oud akkerland)."})
        gem, prov = s['gem']
        uitleg = (' De kaart zegt dat het rivierduin hier bedekt kan zijn met klei of veen (\'al dan niet bedekt met overstromingsmateriaal en/of veen\'); zo\'n bedekt rivierduin heet een donk.' if s['lvnaam'] == 'Donk' else '')
        sam = (f"{s['lvnaam']} van ongeveer {V.fmt(s['ha'])} hectare volgens de geomorfologische kaart, {'in ' + gem if gem else 'zonder gemeente'}. "
               "Een rivierduin is een duin van zand dat de wind heeft opgeblazen (op de kaart een eolische landvorm, in het rivierengebied)."
               + uitleg + " Het gebied is afgeleid: in ARCHIS of in het AMK liggen hier steentijdvondsten of een steentijdterrein.")
        props = {'id': s['id'], 'naam': s['naam'], 'categorie': 'cat4', 'subtype': 'rivierduin', 'provincie': prov, 'gemeente': gem, 'regio': None, 'registratie': 'voorbeeld', 'import': IMPORT,
                 'punt': [round(c, 5) for c in transform(V.NAAR_WGS, s['rp']).coords[0]], 'oppervlakte_ha': round(s['ha'], 1),
                 'locatie': {'nauwkeurigheid': ('begrenzing uit de geomorfologische kaart (landvorm rivierduin), geknipt tot ca. %d m rond de vondsten, randen vereenvoudigd tot ca. %d m' % (p['buffer'], p['vereenvoudig'])
                                                if s['groot_stuk'] else f"begrenzing uit de geomorfologische kaart (landvorm rivierduin), randen vereenvoudigd tot ca. {p['vereenvoudig']:.0f} m"),
                             'bronnen': [{'id': gmk['id']}], 'gevoelig': False},
                 'naam_bron': [{'id': top10['id']}], 'toestand': 'Onbekend.', 'toegankelijkheid': 'Onbekend.', 'samenvatting': sam,
                 'beweringen': bew, 'perioden': [], 'tijdlijn': [], 'open_vragen': [], 'afbeeldingen': []}
        if s['id'] in oud:
            q = oud[s['id']]['properties']; oud[s['id']]['geometry'] = V.rond(wgs)
            for k in ('punt', 'oppervlakte_ha', 'locatie', 'provincie', 'gemeente', 'subtype'): q[k] = props[k]
            q['beweringen'] = vervang(q['beweringen'], 'gmk-donken', bew)
            if 'fase3' not in q.get('verdieping', []): q['samenvatting'] = sam
        else:
            nieuw.append({'type': 'Feature', 'geometry': V.rond(wgs), 'properties': props})
    ver = sorted(i for i in oud if i not in {s['id'] for s in stukken} and oud[i]['properties'].get('import') == IMPORT)
    if ver: print('LET OP: bestaande donk-gebieden die de drempel nu niet meer halen (blijven staan):', ver, file=sys.stderr)
    geb['features'] += nieuw; geb['features'].sort(key=lambda f: f['properties']['id'])
    I.bewaar('gebieden.geojson', geb); I.bewaar('bronnen.json', bronnen)
    os.makedirs(WERK, exist_ok=True)
    kol = ['gebied_id', 'gebied', 'categorie', 'wachtrijstatus', 'meldingnummer', 'rd_x', 'rd_y', 'afstand_m', 'klasse', 'periode', 'vondstsoort', 'doi', 'datafile', 'pagina', 'citaat']
    with open(os.path.join(WERK, 'treffers-donken.csv'), 'w', newline='', encoding='utf-8') as fh:
        w = csv.DictWriter(fh, fieldnames=kol); w.writeheader()
        for s in sorted(stukken, key=lambda x: x['id']):
            rd_g = s['geom'].simplify(2.0 if s.get('import') == IMPORT_AMK else p['vereenvoudig'], preserve_topology=True)   # zoals opgeslagen: afstand tot het getekende vlak
            for m in sorted(s['meld'], key=lambda x: x['nr']):
                r = m['rij']; af = 0 if rd_g.covers(Point(m['x'], m['y'])) else max(1, round(rd_g.distance(Point(m['x'], m['y']))))
                w.writerow({'gebied_id': s['id'], 'gebied': s['naam'], 'categorie': 'cat4', 'wachtrijstatus': '', 'meldingnummer': r['meldingnummer'], 'rd_x': r['rd_x'], 'rd_y': r['rd_y'],
                            'afstand_m': af, 'klasse': r['klasse'], 'periode': r['periode'], 'vondstsoort': r['vondstsoort'], 'doi': r['doi'], 'datafile': r['datafile'], 'pagina': r['pagina'], 'citaat': r['citaat']})
    res = [{'id': s['id'], 'naam': s['naam'], 'provincie': s['gem'][1], 'gemeente': s['gem'][0], 'ha': round(s['ha'], 1), 'meldingen': s['n'], 'plekken': s['loc'], 'amk_steentijd': len(s['amk']),
            'route': route[id(s)], 'bedekt_ha': round(s['bedekt_ha'], 1), 'soort': s['lvnaam'], 'geknipt': s['groot_stuk']} for s in sorted(stukken, key=lambda x: x['id'])]
    json.dump({'parameters': p, 'gebieden': res}, open(os.path.join(WERK, 'resultaat-donken.json'), 'w'), ensure_ascii=False, indent=1)
    if not any(w.get('object') == 'fase 4 stap 2' for w in log):
        log.append({'datum': '2026-12-14', 'door': 'Claude (import fase 4)', 'object': 'fase 4 stap 2',
                    'toelichting': f"Rivierduinen en donken (categorie 4, subtype rivierduin) afgeleid uit de geomorfologische kaart (B57) en ARCHIS/AMK: {len(stukken)} gebieden (zie docs/FASE4.md)."})
        I.bewaar('wijzigingen.json', log)
    if not any(w.get('object') == 'fase 4 stap 2b' for w in log):
        extra = [s for s in stukken if s.get('import') == IMPORT_AMK]
        log.append({'datum': '2026-12-14', 'door': 'Claude (import fase 4)', 'object': 'fase 4 stap 2b',
                    'toelichting': f"Donken, rivierduinen en stroomruggen uit de omschrijving van AMK-terreinen (categorie 4): {len(extra)} extra gebieden met het AMK-terrein als begrenzing (zie docs/FASE4.md)."})
        I.bewaar('wijzigingen.json', log)
    return res


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('stap', choices=['analyse', 'bouw'])
    for k, v in P.items(): ap.add_argument('--' + k.replace('_', '-'), type=type(v), default=v)
    a = ap.parse_args(); p = {k: getattr(a, k) for k in P}
    stukken, gmk, meta, stat, geb = bereken(p)
    print('GMK B57-vlakken:', len(gmk), '; bedekt (klei/veen):', sum(1 for g in gmk if g['bedekt']), '; stukken met bewijs:', len(stukken), dict(stat))
    print('\n'.join(verdeling(stukken, p)))
    route = {id(s): haalt(s, p) for s in stukken}
    gek = [s for s in stukken if route[id(s)]]
    print('gekozen:', len(gek), '; via AMK:', sum(1 for s in gek if route[id(s)] == 'amk'), '; via meldingen:', sum(1 for s in gek if route[id(s)] == 'meldingen'),
          '; meldingen erin:', sum(s['n'] for s in gek), '; AMK erin:', len({t['nr'] for s in gek for t in s['amk']}), '; ha:', round(sum(s['ha'] for s in gek)),
          '; max ha:', round(max((s['ha'] for s in gek), default=0)), '; mediaan:', sorted(s['ha'] for s in gek)[len(gek) // 2] if gek else None)
    # tweede route (1.28.0): AMK-omschrijving noemt zelf donk, rivierduin of stroomrug
    mel = V.lees_meldingen(); _, stu = V.lees_stuifzand(); stu_rand = stu.buffer(100)
    buiten = [m for m in mel if not stu_rand.contains(Point(m['x'], m['y']))]
    pts = [Point(m['x'], m['y']) for m in buiten]
    bestaand = [transform(V.NAAR_RD, shape(f['geometry'])).buffer(0) for f in geb['features'] if f.get('geometry') and f['properties'].get('import') != IMPORT_AMK]
    ast, astat = amk_stukken(p, buiten, pts, bestaand)
    for s in ast: route[id(s)] = 'amk-omschrijving'
    print('tweede route (AMK-omschrijving):', dict(astat), '; subtype stroomrug:', sum(1 for s in ast if s['subtype'] == 'stroomrug'), '; meldingen erbij:', sum(s['n'] for s in ast),
          '; ha:', round(sum(s['ha'] for s in ast)), '; Donk/Rivierduin/Stroomrug:', collections.Counter(s['amk_vorm'] for s in ast))
    if a.stap == 'bouw':
        print(len(schrijf(gek + ast, meta, p, route)), 'gebieden geschreven')


if __name__ == '__main__': main()
