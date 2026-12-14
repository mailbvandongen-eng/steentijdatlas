"""Fase 4, stap 4 (1.29.0): pingoruïnes en beekdalranden (categorie 4, subtypes 'pingoruine' en 'beekdalrand') afleiden uit open data.

Idee: jagers uit het Laat-Paleolithicum en Mesolithicum zaten graag aan de rand van open water (ven, beek). Alles objectief, met open bronnen:
  - BRO Geomorfologische Kaart van Nederland 1:50.000, versie V2025-01 (WENR/BRO, PDOK, CC0 1.0): landvormen
  - ARCHIS 1 (CC BY-SA 4.0) en ARCHIS 2 (CC0 1.0) steentijdmeldingen, AMK 2014 (CC BY 4.0) steentijdterreinen: bewijs
  - TOP10NL (Kadaster, CC BY 4.0): namen van vennen en beken (waterdeel_vlak, waterdeel_lijn), woonplaatsen; Bestuurlijke gebieden: gemeente en provincie

1. Pingoruïnes en ijstijdvennen. GMK-landvormen N21 Pingoruïne en N11 Doodijsgat (altijd), en N22 Periglaciale laagte en N51 Uitblazingskom
   alleen als de kaart zegt dat de laagte met veen is bedekt of opgevuld (toevoeging v of w: een voormalig ven). Gebied = de laagte plus een rand van RAND_PINGO m
   (standaard 150), zonder wat al in een gebied ligt. Alleen met steentijdbewijs in dat gebied: >= 1 AMK-steentijdterrein, of >= 2 meldingen.
2. Beekdalranden. Het beekdal = GMK R42 Beekdalbodem, R46 Beekdalbodem met meanderruggen en -geulen, M44 Beekoverstromingsvlakte. Gebied = een strook van RAND_BEEK m
   langs het dal, alleen de hoge kant (niet binnen het dal en niet op een andere lage landvorm: alle M-, N- en R-landvormen, behalve de hooggelegen delen van M51/M53),
   geknipt tot BUFFER m rond clusters van steentijdmeldingen en -terreinen (geen hele beken). Drempel zoals stap 1: >= 5 meldingen op >= 3 plekken, of een AMK-terrein
   met zeer hoge waarde en >= 2 meldingen, of met hoge waarde en >= 4 meldingen.
Geen overlap met bestaande gebieden (cat1-4, ook subtypes) en niet binnen 100 m van stuifzand (daar horen de meldingen bij het stuifzand).

  python3 -I scripts/fase4/waterranden.py analyse     verdeling, schrijft niets in data/
  python3 -I scripts/fase4/waterranden.py bouw        gebieden schrijven (--rand-pingo 150 --rand-beek 150 --buffer 250 ...); ID's blijven bij herhalen
Daarna: werkbestand.py --waterranden, citaatcheck.py, importeer.py, amk_landelijk.py werkbestand --groep waterranden, aanvullen.py (docs/FASE4.md).
"""
import argparse, collections, csv, json, math, os, re, sqlite3, sys, urllib.request, warnings
warnings.filterwarnings('ignore')
HIER = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HIER)
import vondstrijk as V
from shapely import wkb
from shapely.geometry import shape, Point, box
from shapely.ops import transform, unary_union
from shapely.strtree import STRtree

IMPORT = 'fase4-waterranden'
BEST = None   # alle bestaande gebieden zoals opgeslagen (RD), gezet door bestaande()
WERK = V.WERK
CACHE = os.path.join(V.BRON, 'waternamen')
P = dict(rand_pingo=150.0, rand_beek=150.0, buffer=250.0, min_meld_pingo=2, amk_min_pingo=1, min_meld=5, min_loc=3, amk_min_meld=2, amk_min_meld_hoog=4,
         vereenvoudig=8.0, min_ha=0.5, max_ha=100.0, stu_rand=100.0)
PINGO = {'N21': 'Pingoruïne', 'N11': 'Doodijsgat', 'N22': 'Periglaciale laagte', 'N51': 'Uitblazingskom'}
PINGO_ALTIJD = {'N21', 'N11'}
VEEN = {'v', 'w'}                       # toevoeging: bedekt of opgevuld met (ten dele afgegraven) veen
DAL = ('R42', 'R46', 'M44')
UITLEG = {'N21': 'Een pingoruïne is een ronde laagte uit de ijstijd: een heuvel van ijs onder de grond is gesmolten. Er staat vaak water of er ligt veen in.',
          'N11': 'Een doodijsgat is een laagte uit de ijstijd: er bleef een brok landijs liggen, dat later smolt.',
          'N22': 'Een periglaciale laagte is een ronde laagte uit de ijstijd waarvan de kaart de herkomst niet vaststelt (pingoruïne of uitblazingskom); de kaart zegt dat er veen in ligt.',
          'N51': 'Een uitblazingskom is een ondiepe laagte die de wind in het zand heeft uitgeblazen; de kaart zegt dat er veen in ligt.'}
GEN = {'N21': 'pingoruïne', 'N11': 'doodijsgat', 'N22': 'periglaciale laagte met veen', 'N51': 'uitblazingskom met veen'}


def lees_gmk(codes):
    c = sqlite3.connect(os.path.join(V.BRON, 'gmk', 'bro-geomorfologischekaart.gpkg'))
    q = ("select identification, landform_subgroup_code, landform_subgroup_description, additional_surface_cover_code, additional_surface_relief_code, geom "
         "from geomorphological_area" + (" where landform_subgroup_code in (%s)" % ','.join(repr(k) for k in codes) if codes else ''))
    uit = []
    for ident, code, oms, cov, rel, blob in c.execute(q):
        env = {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}[(blob[3] >> 1) & 7]
        g = wkb.loads(bytes(blob[8 + env:])).buffer(0)
        if not g.is_empty: uit.append({'id': ident, 'code': code, 'oms': oms, 'cov': cov, 'rel': rel, 'geom': g})
    return uit


def bestaande():
    """alle bestaande gebieden (cat1-4, ook subtypes) als RD-vlak, en het stuifzand (cat1-3) alleen"""
    g = json.load(open(os.path.join(V.DATA, 'gebieden.geojson'), encoding='utf-8'))
    alle = [transform(V.NAAR_RD, shape(f['geometry'])).buffer(0) for f in g['features'] if f['geometry'] and f['geometry']['type'] != 'Point' and f['properties'].get('import') != IMPORT]
    stu = [transform(V.NAAR_RD, shape(f['geometry'])).buffer(0) for f in g['features'] if f['geometry'] and f['properties']['categorie'] in ('cat1', 'cat2', 'cat3') and f['geometry']['type'] != 'Point']
    global BEST
    BEST = unary_union(alle)
    return g, BEST, unary_union(stu)


def amk_buiten(amk, uitgesloten):
    """AMK-terreinen die niet voor de helft of meer al in een bestaand gebied liggen"""
    return [a for a in amk if a['geom'].difference(uitgesloten).area >= .5 * a['geom'].area]


def omschrijf(codes_ha):
    return ', '.join(f"{V.fmt(o)} ha {GEN.get(c, c).lower()}" for c, o in codes_ha.most_common())


# ------------------------------------------------------------------ pingoruïnes
def pingo_stukken(p, gmk_p, buiten, pts, amk, uitgesloten):
    kern_all = unary_union([x['geom'] for x in gmk_p])
    zone = kern_all.buffer(p['rand_pingo']).difference(uitgesloten)
    mboom = STRtree(pts); aboom = STRtree([a['geom'] for a in amk]); gboom = STRtree([x['geom'] for x in gmk_p])
    uit = []
    for deel0 in V.delen(zone):
        if V.ha(deel0) < p['min_ha']: continue
        pb0 = [int(i) for i in mboom.query(deel0, predicate='contains')]
        at0 = [amk[int(k)] for k in aboom.query(deel0, predicate='intersects') if amk[int(k)]['geom'].intersection(deel0).area > 0]
        if not pb0 and not at0: continue
        eenheden = [deel0]
        if V.ha(deel0) > p['max_ha']:   # een dobbenveld aan elkaar: knippen tot de omgeving van de meldingen en terreinen
            kl = unary_union([pts[i].buffer(p['buffer']) for i in pb0] + [t['geom'].buffer(p['buffer']) for t in at0]).intersection(deel0)
            eenheden = [k for k in V.delen(kl) if V.ha(k) >= p['min_ha']]
        for deel in eenheden:
            pb = [i for i in pb0 if deel.contains(pts[i])]
            at = [t for t in at0 if t['geom'].intersection(deel).area > 0]
            if not pb and not at: continue
            kern = collections.Counter(); n_kern = collections.Counter(); water = []
            for i in gboom.query(deel, predicate='intersects'):
                x = gmk_p[int(i)]; o = x['geom'].intersection(deel).area / 1e4
                if o <= 0: continue
                kern[x['code']] += o; n_kern[x['code']] += 1; water.append(x['geom'])
            if not kern: continue
            uit.append({'type': 'pingo', 'geom': deel, 'meld': [buiten[i] for i in pb], 'n': len(pb), 'loc': len({(buiten[i]['x'], buiten[i]['y']) for i in pb}), 'amk': at,
                        'amk_hoog': [t for t in at if 'hoge' in t['waarde']], 'ha': V.ha(deel), 'kern': kern, 'n_kern': n_kern, 'kern_geom': unary_union(water), 'subtype': 'pingoruine',
                        'geknipt': len(eenheden) > 1 or deel is not deel0})
    return uit


def pingo_haalt(s, p):
    if len(s['amk']) >= p['amk_min_pingo']: return 'amk'
    if s['n'] >= p['min_meld_pingo']: return 'meldingen'
    return None


# ------------------------------------------------------------------ beekdalranden
def beek_stukken(p, buiten, pts, amk, uitgesloten):
    alle = lees_gmk(None)
    dal = unary_union([x['geom'] for x in alle if x['code'] in DAL])
    laag = [x['geom'] for x in alle if x['code'][0] in 'MNR' and not (x['code'] in ('M51', 'M53') and x['rel'] in V.HOOG)]
    nietdal = unary_union(laag + [dal])
    strook = dal.buffer(p['rand_beek']).difference(nietdal).difference(uitgesloten)
    hoog = [x for x in alle if x['code'][0] not in 'MNR' or (x['code'] in ('M51', 'M53') and x['rel'] in V.HOOG)]
    hboom = STRtree([x['geom'] for x in hoog])
    mboom = STRtree(pts); aboom = STRtree([a['geom'] for a in amk])
    pi = [int(i) for i in mboom.query(strook, predicate='contains')]
    at = [amk[int(k)] for k in aboom.query(strook, predicate='intersects') if amk[int(k)]['geom'].intersection(strook).area > 0]
    kl = unary_union([pts[i].buffer(p['buffer']) for i in pi] + [a['geom'].buffer(p['buffer']) for a in at]).intersection(strook)
    pboom = STRtree([pts[i] for i in pi])
    uit = []
    for k in V.delen(kl):
        if V.ha(k) < p['min_ha']: continue
        pk = [pi[int(i)] for i in pboom.query(k, predicate='covers')] if False else [i for i in pi if k.covers(pts[i])]
        ak = [a for a in at if a['geom'].intersection(k).area > 0]
        if not pk and not ak: continue
        lv = collections.Counter()
        for j in hboom.query(k, predicate='intersects'):
            x = hoog[int(j)]; o = x['geom'].intersection(k).area / 1e4
            if o > 0: lv[(x['code'], x['oms'])] += o
        uit.append({'type': 'beek', 'geom': k, 'meld': [buiten[i] for i in pk], 'n': len(pk), 'loc': len({(buiten[i]['x'], buiten[i]['y']) for i in pk}), 'amk': ak,
                    'amk_hoog': [t for t in ak if 'hoge' in t['waarde']], 'ha': V.ha(k), 'landvorm': lv, 'dal': dal, 'subtype': 'beekdalrand'})
    return uit, strook


def beek_haalt(s, p):
    if s['n'] >= p['min_meld'] and s['loc'] >= p['min_loc']: return 'meldingen'
    zeer = [t for t in s['amk_hoog'] if t['waarde'].startswith('zeer')]
    if zeer and s['n'] >= p['amk_min_meld']: return 'amk'
    if s['amk_hoog'] and s['n'] >= p['amk_min_meld_hoog']: return 'amk'
    return None


# ------------------------------------------------------------------ namen (TOP10NL water)
def haal_water(geom_rd, soort):
    """benoemde waterdelen (TOP10NL, PDOK) in de omgeving van geom_rd; cache per begrenzingsvak in /root/gisdata/steentijd/waternamen"""
    os.makedirs(CACHE, exist_ok=True)
    x0, y0, x1, y1 = transform(V.NAAR_WGS, box(*geom_rd.buffer(250).bounds)).bounds
    sleutel = f'{soort}_{x0:.4f}_{y0:.4f}_{x1:.4f}_{y1:.4f}.json'
    fn = os.path.join(CACHE, sleutel)
    if os.path.exists(fn): return json.load(open(fn, encoding='utf-8'))
    url = f'https://api.pdok.nl/brt/top10nl/ogc/v1/collections/{soort}/items?f=json&limit=1000&bbox={x0:.5f},{y0:.5f},{x1:.5f},{y1:.5f}'
    uit = []
    while url:
        d = json.load(urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'steentijdatlas'}), timeout=120))
        for f in d['features']:
            q = f['properties']
            if q.get('naamnl'): uit.append({'naam': q['naamnl'], 'typewater': q.get('typewater'), 'geometry': f['geometry']})
        url = next((l['href'] for l in d.get('links', []) if l.get('rel') == 'next'), None)
    json.dump(uit, open(fn, 'w', encoding='utf-8'), ensure_ascii=False)
    return uit


def lidwoord(naam):
    l = naam.lower()
    return 'de ' + naam[3:] if l.startswith('de ') else 'het ' + naam[4:] if l.startswith('het ') else None


KUNSTMATIG = re.compile(r'kanaal|vaart|wijk\b|lossing|\bleij|waterlaat|sloot|gracht|vliet|leiding|ven$|veen$|meer$|plas$|kuilen|blikken|kolk|wiel|\bmaas\b|\brijn\b|\bwaal\b', re.I)   # geen beek: kanaal, sloot, ven of grote rivier


def water_naam(s):
    """(naam, soort) van het benoemde water bij het stuk: bij een pingo het ven dat het kern-vlak raakt, bij een beekdalrand de beek langs de rand"""
    if s['type'] == 'pingo':
        kern = s['kern_geom'].buffer(30)
        kand = collections.Counter(); soort = {}
        for w in haal_water(s['geom'], 'waterdeel_vlak'):
            g = transform(V.NAAR_RD, shape(w['geometry'])).buffer(0)
            if w['typewater'] in ('waterloop',) or not g.intersects(kern): continue
            kand[w['naam']] += g.intersection(kern).area; soort[w['naam']] = w['typewater']
        return (kand.most_common(1)[0][0], soort[kand.most_common(1)[0][0]]) if kand else (None, None)
    zone = s['geom'].buffer(150); dal = s['dal']
    kand = collections.Counter(); soort = {}
    for col in ('waterdeel_lijn', 'waterdeel_vlak'):
        for w in haal_water(s['geom'], col):
            if w['typewater'] != 'waterloop' or KUNSTMATIG.search(w['naam']): continue
            g = transform(V.NAAR_RD, shape(w['geometry'])).buffer(0) if col == 'waterdeel_vlak' else transform(V.NAAR_RD, shape(w['geometry']))
            if not g.intersects(zone): continue
            kand[w['naam']] += g.intersection(zone).length if col == 'waterdeel_lijn' else g.intersection(zone).area ** .5; soort[w['naam']] = w['typewater']
    return (kand.most_common(1)[0][0], soort[kand.most_common(1)[0][0]]) if kand else (None, None)


def geef_namen(stukken, andere):
    namen, plaatsen, gemeenten = V.lees_namen()
    pboom = STRtree([x[1] for x in plaatsen]); gboom = STRtree([g[2] for g in gemeenten])
    for s in stukken:
        rp = s['geom'].representative_point(); s['rp'] = rp
        s['gem'] = next(((gemeenten[int(i)][0], gemeenten[int(i)][1]) for i in gboom.query(rp, predicate='intersects')), None) or \
                   min(((gemeenten[int(i)][0], gemeenten[int(i)][1]) for i in gboom.query(rp.buffer(3000))), key=lambda x: 0, default=(None, None))
        kand = [plaatsen[int(i)] for i in pboom.query(rp.buffer(15000))]
        kand = [k for k in kand if k[2]] or kand
        s['plaats'] = min(kand, key=lambda x: x[1].distance(rp), default=None)
        s['water'], s['water_soort'] = water_naam(s)
        if s['type'] == 'pingo':
            top = s['kern'].most_common(1)[0][0]
            s['lvnaam'] = PINGO[top] + ('s' if s['n_kern'][top] > 1 and top in ('N21', 'N11') else '')
            if s['water']:
                art = lidwoord(s['water'])
                s['naam'] = f"Rand van {art}" if art else f"Rand van {s['water']}"
            else: s['naam'] = f"{s['lvnaam']} bij {s['plaats'][0]}" if s['plaats'] else f"{s['lvnaam']} (naamloos)"
        else:
            s['lvnaam'] = 'Beekdalrand'
            s['naam'] = f"Beekdalrand {s['water']} bij {s['plaats'][0]}" if s['water'] and s['plaats'] else (f"Beekdalrand bij {s['plaats'][0]}" if s['plaats'] else 'Beekdalrand (naamloos)')
    # dubbele namen: afstand en richting ten opzichte van de woonplaats, nooit een volgnummer
    def tel():
        t = collections.Counter(V.norm(x) for x in andere)
        for s in stukken: t[V.norm(s['naam'])] += 1
        return t
    for ronde in range(3):
        t = tel(); groep = collections.defaultdict(list)
        for s in stukken:
            if t[V.norm(s['naam'])] > 1: groep[V.norm(s['naam'])].append(s)
        if not groep: break
        for fs in groep.values():
            for s in fs:
                if not s['plaats']: continue
                pl = s['plaats'][1]; af = int(round(pl.distance(s['rp']) / (50.0 if ronde == 0 else 10.0))) * (50 if ronde == 0 else 10)
                basis = re.sub(r' (bij|in) [^,]+$', '', s['naam']) if ronde == 0 else s['naam'].split(' ca. ')[0]
                if s['type'] == 'pingo' and not s['water']: basis = s['lvnaam']
                if ronde == 0 and s['water'] and s['type'] == 'pingo': basis = s['naam']
                s['naam'] = (f"{basis} ca. {af} m {V.RICHTING[V.hoek(pl.centroid, s['rp'])]} van {s['plaats'][0]}" if af >= 50 else f"{basis} in {s['plaats'][0]}")
    rest = [k for k, v in tel().items() if v > 1]
    if rest: sys.exit('nog dubbele namen: %s' % rest)


# ------------------------------------------------------------------ analyse
def bereken(p):
    geb, uitgesloten_g, stu = bestaande()
    uitgesloten = unary_union([uitgesloten_g, stu.buffer(p['stu_rand'])])
    mel = V.lees_meldingen()
    buiten = [m for m in mel if not uitgesloten.contains(Point(m['x'], m['y']))]
    pts = [Point(m['x'], m['y']) for m in buiten]
    amk = amk_buiten(V.lees_amk(), uitgesloten)
    gmk_all = lees_gmk(list(PINGO))
    gmk_p = [x for x in gmk_all if x['code'] in PINGO_ALTIJD or x['cov'] in VEEN]
    stat = collections.Counter(); stat['gmk_pingo_vlakken'] = len(gmk_p); stat['meldingen_buiten_gebieden'] = len(buiten)
    ps = pingo_stukken(p, gmk_p, buiten, pts, amk, uitgesloten)
    bs, strook = beek_stukken(p, buiten, pts, amk, uitgesloten)
    stat['strook_ha'] = round(V.ha(strook))
    return ps, bs, stat, geb, gmk_p


def verdeling(ps, bs, p):
    r = []
    t = collections.Counter(min(s['n'], 10) for s in ps)
    r.append('pingo-stukken met bewijs: %d; meldingen per stuk (>= 10 samen): %s' % (len(ps), ', '.join(f'{k}: {t[k]}' for k in sorted(t))))
    for mm in (1, 2, 3, 5): r.append(f'  >= {mm} meldingen, of >= 1 AMK: {sum(1 for s in ps if s["n"] >= mm or s["amk"])}')
    r.append('  alleen AMK: %d; 1 melding en geen AMK: %d' % (sum(1 for s in ps if s['n'] == 0), sum(1 for s in ps if s['n'] == 1 and not s['amk'])))
    t = collections.Counter(min(s['n'], 15) for s in bs)
    r.append('beekdalrand-clusters met bewijs: %d; meldingen per cluster (>= 15 samen): %s' % (len(bs), ', '.join(f'{k}: {t[k]}' for k in sorted(t))))
    for mm in (3, 4, 5, 6, 8):
        r.append(f'  min {mm} meldingen en >= {p["min_loc"]} plekken: {sum(1 for s in bs if s["n"] >= mm and s["loc"] >= p["min_loc"])}; zonder plekkeneis: {sum(1 for s in bs if s["n"] >= mm)}')
    r.append(f'  AMK-route: {sum(1 for s in bs if beek_haalt(s, p) == "amk")} extra clusters')
    return r


# ------------------------------------------------------------------ schrijven
def vervang(bs, auto, nieuw):
    i = next((k for k, b in enumerate(bs) if b.get('auto') == auto), len(bs))
    return [b for b in bs[:i] if b.get('auto') != auto] + nieuw + [b for b in bs[i:] if b.get('auto') != auto]


def schrijf(stukken, p, route):
    import importeer as I
    geb = I.laad('gebieden.geojson'); bronnen = I.laad('bronnen.json'); log = I.laad('wijzigingen.json')
    gmk = next(b for b in bronnen if b['titel'] == V.BRON_GMK['titel'])
    if 'Pingoruïnes en beekdalranden (1.29.0)' not in gmk['opmerking']:
        gmk['opmerking'] += (' Pingoruïnes en beekdalranden (1.29.0): landvormen N21 Pingoruïne, N11 Doodijsgat, N22 Periglaciale laagte en N51 Uitblazingskom (de laatste twee alleen met toevoeging v of w: '
                             'bedekt of opgevuld met veen) en voor het beekdal R42 Beekdalbodem, R46 Beekdalbodem met meanderruggen en -geulen en M44 Beekoverstromingsvlakte; zie docs/FASE4.md.')
    top10 = next(b for b in bronnen if b['titel'].startswith('Basisregistratie Topografie: TOP10NL (geografische gebieden en plaatsen)'))
    if 'waterdelen' not in top10['opmerking']:
        top10['opmerking'] += ' Sinds 1.29.0 ook de benoemde waterdelen (collecties waterdeel_vlak en waterdeel_lijn) voor de namen van vennen en beken bij de pingoruïnes en beekdalranden.'
    oud = {f['properties']['id']: f for f in geb['features'] if f['properties'].get('import') == IMPORT}
    oud_rd = {i: transform(V.NAAR_RD, shape(f['geometry'])) for i, f in oud.items() if f['geometry']}
    hoogste = max(int(f['properties']['id'][3:]) for f in geb['features']); gebruikt = set()
    for s in sorted(stukken, key=lambda x: -x['ha']):
        beste, ov = None, 0
        for i, og in oud_rd.items():
            if i in gebruikt or (oud[i]['properties']['subtype'] != s['subtype']): continue
            o = og.intersection(s['geom']).area if og.intersects(s['geom']) else 0
            if o > ov: beste, ov = i, o
        if beste and ov > .3 * s['geom'].area: s['id'] = beste; gebruikt.add(beste)
        else: hoogste += 1; s['id'] = f'GB-{hoogste:04d}'
    vast = {s['id']: oud[s['id']]['properties']['naam'] for s in stukken if s['id'] in oud}
    andere = [f['properties']['naam'] for f in geb['features'] if f['properties'].get('import') != IMPORT]
    geef_namen(stukken, andere)
    for s in stukken:
        if s['id'] in vast: s['naam'] = vast[s['id']]
    nieuw = []
    for s in sorted(stukken, key=lambda x: x['id']):
        # vereenvoudigen kan een rand een paar meter verschuiven: daarna nogmaals de bestaande gebieden eraf (met 1,5 m marge voor het afronden op 5 decimalen), dus nooit overlap
        vl = s['geom'].simplify(p['vereenvoudig'], preserve_topology=True).difference(BEST.buffer(1.5))
        delen = [x for x in V.delen(vl) if V.ha(x) >= 0.05]
        s['geom_opgeslagen'] = unary_union(delen)
        wgs = transform(V.NAAR_WGS, s['geom_opgeslagen'])
        gem, prov = s['gem']
        waterbew = []
        if s['water']:
            waterbew = [{'onderwerp': 'landschap', 'status': 'C', 'betrouwbaarheid': 'hoog', 'bronnen': [{'id': top10['id']}], 'auto': 'top10-water',
                         'tekst': f"De topografische kaart (TOP10NL) noemt hier een water met de naam ‘{s['water']}’ (soort volgens TOP10NL: {s['water_soort']})."}]
        if s['type'] == 'pingo':
            aant = sum(s['n_kern'].values()); tot = V.fmt(sum(s['kern'].values()))
            wat = (f"allemaal {GEN[next(iter(s['kern']))]}" if len(s['kern']) == 1 else omschrijf(s['kern']))
            bew = [{'onderwerp': 'geologie', 'status': 'C', 'betrouwbaarheid': 'hoog', 'bronnen': [{'id': gmk['id']}], 'auto': 'gmk-waterranden',
                    'tekst': f"De geomorfologische kaart (een kaart van landvormen) toont hier {'een laagte van ' + tot + ' hectare' if aant == 1 else str(aant) + ' laagten van samen ' + tot + ' hectare'}: {wat}."}]
            uitleg = ' '.join(UITLEG[c] for c, _ in s['kern'].most_common())
            sam = (f"{s['naam']}: een gebied van ongeveer {V.fmt(s['ha'])} hectare rond {'een ' + GEN[next(iter(s['kern']))] if aant == 1 else 'laagten (' + ', '.join(GEN[c] for c, _ in s['kern'].most_common()) + ')'} volgens de geomorfologische kaart, {'in ' + gem if gem else 'zonder gemeente'}. "
                   f"Het gebied bestaat uit de laagte zelf ({tot} hectare) en een rand van {p['rand_pingo']:.0f} meter eromheen. " + uitleg + " "
                   + (f"De topografische kaart noemt het water ‘{s['water']}’. " if s['water'] else '')
                   + "Het gebied is afgeleid: in ARCHIS of in het AMK liggen binnen de rand steentijdvondsten of een steentijdterrein.")
            nauw = f"begrenzing: de laagte uit de geomorfologische kaart plus een rand van {p['rand_pingo']:.0f} m (gekozen waarde, geen brongegeven), randen vereenvoudigd tot ca. {p['vereenvoudig']:.0f} m"
        else:
            lv = collections.Counter({oms.lower(): o for (c, oms), o in s['landvorm'].items()})
            dl = [f'{V.fmt(o)} ha {oms}' for oms, o in lv.most_common(4)]
            bew = [{'onderwerp': 'geologie', 'status': 'C', 'betrouwbaarheid': 'hoog', 'bronnen': [{'id': gmk['id']}], 'auto': 'gmk-waterranden',
                    'tekst': f"De geomorfologische kaart (een kaart van landvormen) toont hier langs een beekdal (beekdalbodem of beekoverstromingsvlakte) een strook van {V.fmt(s['ha'])} hectare aan de hoge kant, met " + (', '.join(dl) if dl else 'andere hooggelegen landvormen') + '.'}]
            sam = (f"{s['naam']}: een strook van ongeveer {V.fmt(s['ha'])} hectare aan de hoge kant van de rand van een beekdal, {'in ' + gem if gem else 'zonder gemeente'}. "
                   f"Volgens de geomorfologische kaart ligt de strook direct naast de beekdalbodem op hoger gelegen grond (hoogstens {p['rand_beek']:.0f} meter van het dal). "
                   + (f"De topografische kaart noemt de beek ‘{s['water']}’. " if s['water'] else '')
                   + "Het gebied is afgeleid: in ARCHIS of in het AMK liggen hier meerdere steentijdvondsten of een steentijdterrein.")
            nauw = f"strook van ca. {p['rand_beek']:.0f} m (gekozen waarde, geen brongegeven) aan de hoge kant van het beekdal uit de geomorfologische kaart, geknipt tot ca. {p['buffer']:.0f} m rond de meldingen, randen vereenvoudigd tot ca. {p['vereenvoudig']:.0f} m"
        bew += waterbew
        props = {'id': s['id'], 'naam': s['naam'], 'categorie': 'cat4', 'subtype': s['subtype'], 'provincie': prov, 'gemeente': gem, 'regio': None, 'registratie': 'voorbeeld', 'import': IMPORT,
                 'punt': [round(c, 5) for c in transform(V.NAAR_WGS, s['rp']).coords[0]], 'oppervlakte_ha': round(s['ha'], 1),
                 'locatie': {'nauwkeurigheid': nauw, 'bronnen': [{'id': gmk['id']}], 'gevoelig': False},
                 'naam_bron': [{'id': top10['id']}], 'toestand': 'Onbekend.', 'toegankelijkheid': 'Onbekend.', 'samenvatting': sam,
                 'beweringen': bew, 'perioden': [], 'tijdlijn': [], 'open_vragen': [], 'afbeeldingen': []}
        if s['id'] in oud:
            q = oud[s['id']]['properties']; oud[s['id']]['geometry'] = V.rond(wgs)
            for k in ('punt', 'oppervlakte_ha', 'locatie', 'provincie', 'gemeente', 'subtype'): q[k] = props[k]
            q['beweringen'] = vervang(vervang(q['beweringen'], 'gmk-waterranden', bew[:1]), 'top10-water', waterbew)
            if 'fase3' not in q.get('verdieping', []): q['samenvatting'] = sam
        else: nieuw.append({'type': 'Feature', 'geometry': V.rond(wgs), 'properties': props})
    ver = sorted(i for i in oud if i not in {s['id'] for s in stukken})
    if ver: print('LET OP: bestaande waterrand-gebieden die de drempel nu niet meer halen (blijven staan):', ver, file=sys.stderr)
    geb['features'] += nieuw; geb['features'].sort(key=lambda f: f['properties']['id'])
    I.bewaar('gebieden.geojson', geb); I.bewaar('bronnen.json', bronnen)
    os.makedirs(WERK, exist_ok=True)
    kol = ['gebied_id', 'gebied', 'categorie', 'wachtrijstatus', 'meldingnummer', 'rd_x', 'rd_y', 'afstand_m', 'klasse', 'periode', 'vondstsoort', 'doi', 'datafile', 'pagina', 'citaat']
    with open(os.path.join(WERK, 'treffers-waterranden.csv'), 'w', newline='', encoding='utf-8') as fh:
        w = csv.DictWriter(fh, fieldnames=kol); w.writeheader()
        for s in sorted(stukken, key=lambda x: x['id']):
            rd_g = s['geom_opgeslagen']
            for m in sorted(s['meld'], key=lambda x: x['nr']):
                r = m['rij']; af = 0 if rd_g.covers(Point(m['x'], m['y'])) else max(1, round(rd_g.distance(Point(m['x'], m['y']))))
                w.writerow({'gebied_id': s['id'], 'gebied': s['naam'], 'categorie': 'cat4', 'wachtrijstatus': '', 'meldingnummer': r['meldingnummer'], 'rd_x': r['rd_x'], 'rd_y': r['rd_y'],
                            'afstand_m': af, 'klasse': r['klasse'], 'periode': r['periode'], 'vondstsoort': r['vondstsoort'], 'doi': r['doi'], 'datafile': r['datafile'], 'pagina': r['pagina'], 'citaat': r['citaat']})
    res = [{'id': s['id'], 'naam': s['naam'], 'subtype': s['subtype'], 'provincie': s['gem'][1], 'gemeente': s['gem'][0], 'ha': round(s['ha'], 1), 'meldingen': s['n'], 'plekken': s['loc'],
            'amk_steentijd': len(s['amk']), 'route': route[id(s)], 'water': s['water']} for s in sorted(stukken, key=lambda x: x['id'])]
    json.dump({'parameters': p, 'gebieden': res}, open(os.path.join(WERK, 'resultaat-waterranden.json'), 'w'), ensure_ascii=False, indent=1)
    if not any(w.get('object') == 'fase 4 stap 4' for w in log):
        log.append({'datum': '2026-12-14', 'door': 'Claude (import fase 4)', 'object': 'fase 4 stap 4',
                    'toelichting': f"Pingoruïnes en beekdalranden (categorie 4, subtypes pingoruine en beekdalrand) afgeleid uit de geomorfologische kaart en ARCHIS/AMK: {len(stukken)} gebieden (zie docs/FASE4.md)."})
        I.bewaar('wijzigingen.json', log)
    return res


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('stap', choices=['analyse', 'bouw'])
    for k, v in P.items(): ap.add_argument('--' + k.replace('_', '-'), type=type(v), default=v)
    a = ap.parse_args(); p = {k: getattr(a, k) for k in P}
    ps, bs, stat, geb, gmk_p = bereken(p)
    print('pingo-vlakken:', stat['gmk_pingo_vlakken'], dict(collections.Counter(x['code'] for x in gmk_p)), '; meldingen buiten bestaande gebieden:', stat['meldingen_buiten_gebieden'], '; beekstrook ha:', stat['strook_ha'])
    print('\n'.join(verdeling(ps, bs, p)))
    route = {}
    gek = []
    for s in ps:
        r = pingo_haalt(s, p)
        if r: route[id(s)] = r; gek.append(s)
    for s in bs:
        r = beek_haalt(s, p)
        if r: route[id(s)] = r; gek.append(s)
    for t, naam in (('pingo', 'pingoruïnes'), ('beek', 'beekdalranden')):
        g = [s for s in gek if s['type'] == t]
        print(f'gekozen {naam}:', len(g), '; via AMK:', sum(1 for s in g if route[id(s)] == 'amk'), '; via meldingen:', sum(1 for s in g if route[id(s)] == 'meldingen'), '; meldingen erin:', sum(s['n'] for s in g),
              '; AMK erin:', len({x['nr'] for s in g for x in s['amk']}), '; ha:', round(sum(s['ha'] for s in g)), '; max ha:', round(max((s['ha'] for s in g), default=0)),
              '; mediaan:', round(sorted(s['ha'] for s in g)[len(g) // 2], 1) if g else None)
    if a.stap == 'bouw':
        print(len(schrijf(gek, p, route)), 'gebieden geschreven')


if __name__ == '__main__': main()
