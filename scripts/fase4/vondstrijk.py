"""Fase 4, stap 1 (1.26.0): vondstrijke zandgebieden (categorie 4) afleiden uit open data.

Idee: waar de geomorfologische kaart een zandige, hoge landvorm toont (dekzandrug, dekzandkop, stuwwal, ...) en daar
opvallend veel steentijdmeldingen liggen, is dat een vondstrijk zandgebied. Alles objectief, met open bronnen:
  - BRO Geomorfologische Kaart van Nederland 1:50.000, versie V2025-01 (WENR/BRO, PDOK, CC0 1.0): landvormen
  - ARCHIS 1 (2002, CC BY-SA 4.0) en ARCHIS 2 (2002-2015, CC0 1.0): steentijdmeldingen met coordinaat (werk/meldingen/meldingen.csv)
  - AMK 2014 (RCE, CC BY 4.0): steentijdterreinen (extra bewijs)
  - TOP10NL (Kadaster, CC BY 4.0): namen; Bestuurlijke gebieden: gemeente en provincie
Buiten de bestaande stuifzandvlakken (categorie 1, 2 en 3; meldingen binnen 100 m ervan horen bij het stuifzandgebied).

Werking:
  1. Kies de GMK-vlakken met een gekozen landvorm (LANDVORMEN; bij M51/M53 alleen de relatief hooggelegen delen).
  2. Voeg aansluitende vlakken samen en haal de stuifzandvlakken eruit: aaneengesloten stukken.
  3. Een stuk groter dan MAX_HA wordt geknipt tot de omgeving van de meldingen (BUFFER m rond elke melding, binnen het GMK-stuk).
  4. Een stuk is een gebied als het de drempel haalt: >= MIN_MELD meldingen op >= MIN_LOC verschillende plekken, of
     >= 1 AMK-steentijdterrein met zeer hoge waarde en >= AMK_MIN_MELD meldingen, of >= 1 met hoge waarde en >= AMK_MIN_MELD_HOOG meldingen.
  5. Namen: TOP10NL-veld/heuvel/heide/duin-naam als die het gebied dekt, anders "<landvorm> bij <woonplaats>" (geen dubbele namen, geen volgnummers).
  6. Schrijft gebieden in data/gebieden.geojson (import 'fase4-vondstrijk'; ID's blijven bij herhaling) en werk/fase4/treffers.csv
     (meldingen per gebied, voor werkbestand.py --vondstrijk).

  python3 scripts/fase4/vondstrijk.py analyse            verdeling en drempelkeuze, schrijft niets in data/
  python3 scripts/fase4/vondstrijk.py bouw               gebieden schrijven (instelbaar: --min-meld 5 --min-loc 3 --max-ha 500 --buffer 250 ...)
Daarna: werkbestand.py --vondstrijk, citaatcheck.py, importeer.py, amk_landelijk.py werkbestand --groep vondstrijk, aanvullen.py (docs/FASE4.md).
Nodig: pip install shapely pyproj. Brondata: zie docs/FASE2.md (gmk, geogebied.json, plaatsen.json, gemeenten.json) en /root/gisdata/steentijd/amk2014.json.
"""
import argparse, collections, csv, json, os, re, sqlite3, sys, unicodedata, warnings
warnings.filterwarnings('ignore')
from shapely import wkb
from shapely.geometry import shape, mapping, Point
from shapely.ops import transform, unary_union
from shapely.strtree import STRtree
from pyproj import Transformer

HIER = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HIER))
sys.path.insert(0, os.path.join(os.path.dirname(HIER), 'fase3'))
sys.path.insert(0, os.path.join(os.path.dirname(HIER), 'fase2'))
DATA = os.path.join(REPO, 'data')
WERK = os.path.join(REPO, 'werk', 'fase4')
MELD = os.path.join(REPO, 'werk', 'meldingen')
BRON = '/root/gisdata/steentijd'
IMPORT = 'fase4-vondstrijk'
NAAR_WGS = Transformer.from_crs(28992, 4326, always_xy=True).transform
NAAR_RD = Transformer.from_crs(4326, 28992, always_xy=True).transform

# ---- landvormen (keuze en onderbouwing: docs/FASE4.md) ----
# code: (naam in de naamgeving, soort)
LANDVORMEN = {
    'B52': ('Dekzandkop', 'dekzand'), 'B53': ('Dekzandrug', 'dekzand'), 'B54': ('Dekzandwelving', 'dekzand'), 'B55': ('Dekzandrug', 'dekzand'),
    'B56': ('Gordeldekzandrug', 'dekzand'), 'L51': ('Dekzandwelving', 'dekzand'), 'L52': ('Gordeldekzandrug', 'dekzand'), 'F51': ('Dekzandplateau', 'dekzand'),
    'H51': ('Gordeldekzandrug', 'dekzand'),
    'B15': ('Smeltwaterheuvel', 'glaciaal'), 'B16': ('Smeltwaterrug', 'glaciaal'),
    'B11': ('Stuwwal', 'stuwwal'), 'H11': ('Stuwwal', 'stuwwal'),
    'M51': ('Hoge dekzandvlakte', 'dekzand'), 'M53': ('Hoge dekzandvlakte', 'dekzand'),
}
ALLEEN_HOOG = {'M51', 'M53'}               # vlaktes: alleen waar de kaart ze relatief hooggelegen noemt
HOOG = {'H', 'GH', 'VH', 'EH'}
OUD_BOUWLAND = re.compile(r'oud-(bouw|land)', re.I)

# ---- drempel en knippen (standaard; instelbaar) ----
P = dict(min_meld=5, min_loc=3, amk_min_meld=2, amk_min_meld_hoog=4, max_ha=500.0, buffer=250.0, rand=100.0, vereenvoudig=8.0, min_ha=1.0, max_cluster_ha=1500.0)


def norm(s):
    return unicodedata.normalize('NFKD', s or '').encode('ascii', 'ignore').decode().lower()


def delen(g):
    return [x for x in (list(g.geoms) if hasattr(g, 'geoms') else [g]) if x.geom_type == 'Polygon' and not x.is_empty]


def ha(g):
    return g.area / 10000


def fmt(x):
    return f'{x:,.0f}'.replace(',', '.') if x >= 10 else f'{x:.1f}'.replace('.', ',')


# ------------------------------------------------------------------ invoer
def lees_gmk():
    c = sqlite3.connect(os.path.join(BRON, 'gmk', 'bro-geomorfologischekaart.gpkg'))
    meta = c.execute('select * from geomorphological_map limit 1').fetchone()
    q = ("select identification, landform_subgroup_code, landform_subgroup_description, additional_surface_cover_code, additional_surface_cover_description, "
         "additional_surface_relief_code, geom from geomorphological_area where landform_subgroup_code in (%s)" % ','.join(repr(k) for k in LANDVORMEN))
    uit = []
    for ident, code, oms, cov, covoms, rel, blob in c.execute(q):
        if code in ALLEEN_HOOG and rel not in HOOG: continue
        env = {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}[(blob[3] >> 1) & 7]
        g = wkb.loads(bytes(blob[8 + env:])).buffer(0)
        if g.is_empty: continue
        uit.append({'id': ident, 'code': code, 'oms': oms, 'cov': cov, 'bouwland': bool(covoms and OUD_BOUWLAND.search(covoms)), 'geom': g})
    return uit, meta


def lees_meldingen():
    """Zelfde keuze als archis_laag.py: alle ARCHIS-1/2-meldingen met een steentijdvondst, zonder kilometerhokken en ronde hokpunten, zonder rapportregels;
    daarvan alleen die met steen, vuursteen of neolithisch aardewerk (de rest, bijv. gewei of hout, wordt in de atlas geen vindplaats en telt niet mee)."""
    a1prec, steen = {}, set()
    for fn, pre in (('ruw-archis1.jsonl', 'A1-'), ('ruw-archis2.jsonl', 'A2-')):
        for l in open(os.path.join(MELD, fn), encoding='utf-8'):
            r = json.loads(l)
            if pre == 'A1-': a1prec[r['id']] = r.get('precisie')
            # alleen meldingen met steen of vuursteen (of neolithisch aardewerk): zoals werkbestand.py, dat hier een vindplaats van maakt
            if any(x['matcode'].startswith('S') or (x['matcode'] == 'KER' and x['begin'].startswith('NEO')) for x in r['art']): steen.add(pre + r['id'])
    uit = []
    for t in csv.DictReader(open(os.path.join(MELD, 'meldingen.csv'), encoding='utf-8')):
        k = t['meldingnummer']
        if k[:3] not in ('A1-', 'A2-') or not t['klasse']: continue
        if k[:3] == 'A1-' and a1prec.get(k[3:]) == '0': continue
        if k not in steen: continue
        uit.append({'nr': k, 'x': float(t['rd_x']), 'y': float(t['rd_y']), 'rij': t})
    return uit


def lees_stuifzand():
    g = json.load(open(os.path.join(DATA, 'gebieden.geojson'), encoding='utf-8'))
    vl = [transform(NAAR_RD, shape(f['geometry'])).buffer(0) for f in g['features'] if f['properties']['categorie'] in ('cat1', 'cat2', 'cat3') and f['geometry']]
    return g, unary_union(vl)


def lees_amk():
    import amk_landelijk as A
    uit = []
    for ft, lab, om in A.steentijd_terreinen():
        if not lab: continue          # voor de drempel alleen terreinen met steentijd in soort en periode
        p = ft['properties']
        uit.append({'nr': p['monumentnummer'], 'waarde': p['kwaliteitswaarde'], 'geom': shape(ft['geometry']).buffer(0)})
    return uit


# ------------------------------------------------------------------ stukken en clusters
def bereken(p):
    gmk, meta = lees_gmk()
    mel = lees_meldingen()
    geb, stu = lees_stuifzand()
    amk = lees_amk()
    stu_rand = stu.buffer(p['rand'])
    boom = STRtree([x['geom'] for x in gmk])
    # componenten van aansluitende GMK-vlakken
    ouder = list(range(len(gmk)))
    def zoek(a):
        while ouder[a] != a: ouder[a] = ouder[ouder[a]]; a = ouder[a]
        return a
    a, b = boom.query([x['geom'] for x in gmk], predicate='intersects')
    for i, j in zip(a, b):
        if i < j: ouder[zoek(i)] = zoek(j)
    comp = collections.defaultdict(list)
    for i in range(len(gmk)): comp[zoek(i)].append(i)
    # meldingen buiten het stuifzand (+ rand) per component
    buiten = [m for m in mel if not stu_rand.contains(Point(m['x'], m['y']))]
    pts = [Point(m['x'], m['y']) for m in buiten]
    pi, gi = boom.query(pts, predicate='within')
    per_comp = collections.defaultdict(set)
    for i, j in zip(pi, gi): per_comp[zoek(int(j))].add(int(i))
    amk_boom = STRtree([x['geom'] for x in amk])
    stukken = []
    stat = collections.Counter()
    for c, idx in per_comp.items():
        basis = unary_union([gmk[i]['geom'] for i in comp[c]]).difference(stu)
        for deel in delen(basis):
            if ha(deel) < p['min_ha']: continue
            binnen = [i for i in idx if deel.covers(pts[i])]
            if not binnen: continue
            if ha(deel) <= p['max_ha']:
                eenheden = [(deel, binnen)]
            else:   # te groot: knippen tot de omgeving van de meldingen
                kl = unary_union([pts[i].buffer(p['buffer']) for i in binnen]).intersection(deel)
                eenheden = []
                for k in delen(kl):
                    pb = [i for i in binnen if k.covers(pts[i])]
                    if pb: eenheden.append((k, pb))
                stat['geknipt_uit_groot_stuk'] += 1
            for geom, pb in eenheden:
                if ha(geom) < p['min_ha']: stat['te_klein'] += 1; continue
                # welke GMK-vlakken liggen erin (voor landvorm en bouwland)
                lv = collections.Counter(); bl = 0.0; cv = collections.Counter()
                for gi_ in boom.query(geom, predicate='intersects'):
                    if zoek(int(gi_)) != c: continue
                    o = gmk[int(gi_)]['geom'].intersection(geom).area / 1e4
                    if o <= 0: continue
                    lv[(gmk[int(gi_)]['code'], gmk[int(gi_)]['oms'])] += o
                    if gmk[int(gi_)]['bouwland']: bl += o
                locs = {(buiten[i]['x'], buiten[i]['y']) for i in pb}
                at = [amk[int(k)] for k in amk_boom.query(geom, predicate='intersects') if amk[int(k)]['geom'].intersection(geom).area > 0]
                hoog = [t for t in at if 'hoge' in t['waarde']]
                stukken.append({'geom': geom, 'meld': [buiten[i] for i in pb], 'n': len(pb), 'loc': len(locs), 'amk': at, 'amk_hoog': hoog,
                                'landvorm': lv, 'bouwland_ha': bl, 'ha': ha(geom), 'groot_stuk': ha(deel) > p['max_ha'], 'comp': c})
    return stukken, gmk, meta, stat, geb


def haalt_drempel(s, p):
    if s['n'] >= p['min_meld'] and s['loc'] >= p['min_loc']: return 'meldingen'
    zeer = [t for t in s['amk_hoog'] if t['waarde'].startswith('zeer')]
    if zeer and s['n'] >= p['amk_min_meld']: return 'amk'
    if s['amk_hoog'] and s['n'] >= p['amk_min_meld_hoog']: return 'amk'
    return None


def verdeling(stukken, p):
    t = collections.Counter(min(s['n'], 15) for s in stukken)
    regels = ['meldingen per stuk (>= 15 samengenomen): ' + ', '.join(f'{k}: {t[k]}' for k in sorted(t))]
    for mm in (3, 4, 5, 6, 8, 10):
        regels.append(f'  min {mm} meldingen en >= {p["min_loc"]} plekken: {sum(1 for s in stukken if s["n"] >= mm and s["loc"] >= p["min_loc"])} stukken; '
                      f'zonder plekkeneis: {sum(1 for s in stukken if s["n"] >= mm)}')
    regels.append(f'  AMK-route (zeer hoge waarde + >= {p["amk_min_meld"]} meldingen, of hoge waarde + >= {p["amk_min_meld_hoog"]}): {sum(1 for s in stukken if haalt_drempel(s, p) == "amk")} extra stukken')
    return regels


# ------------------------------------------------------------------ namen
RICHTING = ['ten oosten', 'ten noordoosten', 'ten noorden', 'ten noordwesten', 'ten westen', 'ten zuidwesten', 'ten zuiden', 'ten zuidoosten']
WINDDEEL = ['oostelijk', 'noordoostelijk', 'noordelijk', 'noordwestelijk', 'westelijk', 'zuidwestelijk', 'zuidelijk', 'zuidoostelijk']


def hoek(van, naar):
    import math
    return int(((math.degrees(math.atan2(naar.y - van.y, naar.x - van.x)) % 360 + 22.5) % 360) // 45)


def lees_namen():
    soorten = {'streek, veld': 1, 'heuvel, berg': 0, 'heidegebied': 2, 'duingebied': 2, 'bosgebied': 3}
    namen = []
    for f in json.load(open(os.path.join(BRON, 'geogebied.json')))['features']:
        q = f['properties']
        if not q.get('naamnl') or q['typegeografischgebied'] not in soorten: continue
        g = transform(NAAR_RD, shape(f['geometry'])).buffer(0)
        if ha(g) <= 5000: namen.append((q['naamnl'], soorten[q['typegeografischgebied']], g))
    plaatsen = []
    for f in json.load(open(os.path.join(BRON, 'plaatsen.json')))['features']:
        q = f['properties']
        if q.get('naamnl') and f['geometry']: plaatsen.append((q['naamnl'], transform(NAAR_RD, shape(f['geometry'])).buffer(0), q.get('isbagwoonplaats') == 'ja'))
    gem = [(f['properties']['naam'], f['properties']['ligt_in_provincie_naam'], transform(NAAR_RD, shape(f['geometry'])).buffer(0))
           for f in json.load(open(os.path.join(BRON, 'gemeenten.json')))['features']]
    return namen, plaatsen, gem


def landvormnaam(s):
    """naam van de belangrijkste landvorm (naar oppervlak), met samenvoeging van soorten"""
    tel = collections.Counter()
    for (code, _), o in s['landvorm'].items(): tel[LANDVORMEN[code][0]] += o
    return tel.most_common(1)[0][0]


def geef_namen(stukken, bestaande):
    namen, plaatsen, gemeenten = lees_namen()
    nboom = STRtree([n[2] for n in namen]); pboom = STRtree([x[1] for x in plaatsen]); gboom = STRtree([g[2] for g in gemeenten])
    for s in stukken:
        g = s['geom']; rp = g.representative_point()
        s['gem'] = next(((gemeenten[int(i)][0], gemeenten[int(i)][1]) for i in gboom.query(rp, predicate='intersects')), None) or \
                   min(((gemeenten[int(i)][0], gemeenten[int(i)][1]) for i in gboom.query(rp.buffer(3000))), key=lambda x: 0, default=(None, None))
        beste = None
        for i in nboom.query(g, predicate='intersects'):
            nm, prio, ng = namen[int(i)]
            o = g.intersection(ng).area
            fu, fn = o / g.area, o / ng.area
            if not (fu >= .5 or (fn >= .8 and o >= .4 * g.area)): continue
            sleutel = (o, -prio)
            if beste is None or sleutel > beste[0]: beste = (sleutel, nm)
        s['top10'] = beste[1] if beste else None
        kand = [plaatsen[int(i)] for i in pboom.query(rp.buffer(15000))]
        kand = [k for k in kand if k[2]] or kand
        s['plaats'] = min(kand, key=lambda x: x[1].distance(rp), default=None)
        s['lvnaam'] = landvormnaam(s)
        s['naam'] = s['top10'] or (f"{s['lvnaam']} bij {s['plaats'][0]}" if s['plaats'] else f"{s['lvnaam']} (naamloos)")
        s['rp'] = rp

    def tel():
        t = collections.Counter(norm(x) for x in bestaande)
        for s in stukken: t[norm(s['naam'])] += 1
        return t
    def met_deel(fs, basis):
        if len(fs) == 2:
            a, b = fs
            if abs(a['rp'].y - b['rp'].y) >= abs(a['rp'].x - b['rp'].x): w = ('noordelijk', 'zuidelijk') if a['rp'].y > b['rp'].y else ('zuidelijk', 'noordelijk')
            else: w = ('oostelijk', 'westelijk') if a['rp'].x > b['rp'].x else ('westelijk', 'oostelijk')
            a['naam'] = f'{basis}, {w[0]} deel'; b['naam'] = f'{basis}, {w[1]} deel'; return
        mx = sum(f['rp'].x for f in fs) / len(fs); my = sum(f['rp'].y for f in fs) / len(fs); m = Point(mx, my)
        for f in fs: f['naam'] = f'{basis}, {WINDDEEL[hoek(m, f["rp"])]} deel'
    # 1. dubbele namen
    t = tel(); groep = collections.defaultdict(list)
    for s in stukken:
        if t[norm(s['naam'])] > 1: groep[s['naam']].append(s)
    for basis, fs in groep.items():
        if fs[0]['top10']:        # echte naam: gemeente erachter als het in meer gemeenten voorkomt, anders het deel
            per = collections.defaultdict(list)
            for s in fs: per[s['gem'][0]].append(s)
            for gm, gf in per.items():
                naam = f'{basis} ({gm})' if (len(per) > 1 and gm) or norm(basis) in {norm(x) for x in bestaande} else basis
                if len(gf) == 1: gf[0]['naam'] = naam
                else: met_deel(gf, naam)
            continue
        lv = fs[0]['lvnaam']; x = fs[0]['plaats'][0] if fs[0]['plaats'] else None
        if not x: continue
        info = {}
        for s in fs:
            pl = s['plaats'][1]
            info[id(s)] = (None, 0) if pl.contains(s['rp']) else (hoek(pl.centroid, s['rp']), pl.distance(s['rp']))
        tr = collections.Counter(r for r, _ in info.values())
        for s in fs:
            r, af = info[id(s)]
            if r is None: s['naam'] = f'{lv} in {x}' if tr[None] == 1 else s['naam']
            elif tr[r] == 1: s['naam'] = f'{lv} {RICHTING[r]} van {x}'
            else:
                km = max(1, round(af / 1000))
                s['naam'] = f'{lv} ca. {km} km {RICHTING[r]} van {x}' if af >= 750 else f'{lv} direct {RICHTING[r]} van {x}'
    # 2. nog dubbel: de dichtstbijzijnde andere woonplaats erbij
    t = tel()
    for s in stukken:
        m = re.match(r'^(.+?) (?:bij|in|.*van) (.+)$', s['naam'])
        if t[norm(s['naam'])] > 1 and m and not s['top10']:
            k = [plaatsen[int(i)] for i in pboom.query(s['rp'].buffer(15000))]
            k = [c for c in k if c[2] and c[0] != s['plaats'][0]]
            ander = min(k, key=lambda c: c[1].distance(s['rp']), default=None)
            if ander: s['naam'] = f"{s['lvnaam']} tussen {s['plaats'][0]} en {ander[0]}"
    # 3. wat dan nog dubbel is: deel
    t = tel(); groep = collections.defaultdict(list)
    for s in stukken:
        if t[norm(s['naam'])] > 1: groep[s['naam']].append(s)
    for basis, fs in groep.items():
        if len(fs) > 1: met_deel(fs, basis)
    rest = [k for k, v in tel().items() if v > 1]
    if rest: print('LET OP, nog dubbele namen:', rest, file=sys.stderr)


# ------------------------------------------------------------------ schrijven
def rond(geom):
    def r(o):
        if isinstance(o, (list, tuple)):
            if o and isinstance(o[0], float): return [round(o[0], 5), round(o[1], 5)]
            return [r(x) for x in o]
        return o
    m = mapping(geom)
    return {'type': m['type'], 'coordinates': r(m['coordinates'])}


BRON_GMK = {
    'type': 'overheid', 'betrouwbaarheid': 'hoog', 'auteurs': 'Wageningen Environmental Research',
    'titel': 'BRO Geomorfologische Kaart van Nederland 1:50.000, versie V2025-01', 'jaar': 2025,
    'uitgave': 'Basisregistratie Ondergrond, via PDOK (download bro-geomorfologischekaart.zip)', 'url': 'https://service.pdok.nl/tno/bro-geomorfologische-kaart/atom/index.xml',
    'licentie': 'CC0 1.0', 'licentieUrl': 'https://creativecommons.org/publicdomain/zero/1.0/deed.nl',
    'bronvermelding': 'Wageningen Environmental Research, BRO Geomorfologische Kaart (GMM) 1:50.000, versie V2025-01 (geometrie-identificatie GEOM50000-V2025-1, versie januari 2024), via PDOK, CC0 1.0',
    'opmerking': 'Licentie en versie volgens de PDOK-downloadservice (rights: CC0 1.0; bijgewerkt 28-10-2025) en de tabel geomorphological_map in het bestand. Stuifzand (1.1.0): landvormen L54 (landduinen met bijbehorende vlakten en laagten, uit stuifzand) en M54 (stuifzandvlakte); B58 (landduin) is weggelaten: volgens de legenda is dat meestal een duin uit het Laat-Pleistoceen, geen stuifzand. Vondstrijke zandgebieden (1.26.0): dekzandrug, dekzandkop, dekzandwelving, geulranddekzandrug, gordeldekzandrug (B52-B56), complexen van (gordel)dekzandwelvingen (L51, L52), dekzandplateau (F51), gordeldekzandglooiing (H51), smeltwaterheuvel en -rug (B15, B16), stuwwal en stuwwalglooiing (B11, H11) en de relatief hooggelegen delen van dekzandvlaktes (M51, M53); zie docs/FASE4.md.',
}


def schrijf(stukken, gmk_meta, p, drempel, args):
    sys.path.insert(0, os.path.join(os.path.dirname(HIER), 'fase3'))
    import importeer as I
    geb = I.laad('gebieden.geojson'); bronnen = I.laad('bronnen.json'); log = I.laad('wijzigingen.json')
    # bronnen: GMK bijwerken (licentie) en TOP10NL terugvinden
    gmk = next(b for b in bronnen if b['titel'] == BRON_GMK['titel']); gmk.update({k: v for k, v in BRON_GMK.items()})
    top10 = next(b for b in bronnen if b['titel'].startswith('Basisregistratie Topografie: TOP10NL (geografische gebieden en plaatsen)'))
    oud = {f['properties']['id']: f for f in geb['features'] if f['properties'].get('import') == IMPORT}
    oud_rd = {i: transform(NAAR_RD, shape(f['geometry'])) for i, f in oud.items() if f['geometry']}
    hoogste = max(int(f['properties']['id'][3:]) for f in geb['features'])
    nieuw = []
    gebruikt = set()
    for s in sorted(stukken, key=lambda x: -x['ha']):
        beste, ov = None, 0
        for i, og in oud_rd.items():
            if i in gebruikt: continue
            o = og.intersection(s['geom']).area if og.intersects(s['geom']) else 0
            if o > ov: beste, ov = i, o
        if beste and ov > .3 * s['geom'].area: gid = beste; gebruikt.add(beste)
        else: hoogste += 1; gid = f'GB-{hoogste:04d}'
        s['id'] = gid
    # namen: een bestaand gebied houdt zijn naam
    vast = {s['id']: oud[s['id']]['properties']['naam'] for s in stukken if s['id'] in oud}
    andere = [f['properties']['naam'] for f in geb['features'] if f['properties'].get('import') != IMPORT or f['properties']['id'] not in vast]
    nieuwe = [s for s in stukken if s['id'] not in vast]
    geef_namen(nieuwe, [n for n in andere if True] + list(vast.values()))
    for s in stukken:
        if s['id'] in vast: s['naam'] = vast[s['id']]
    for s in sorted(stukken, key=lambda x: x['id']):
        geom_wgs = transform(NAAR_WGS, s['geom'].simplify(p['vereenvoudig'], preserve_topology=True))
        lv = collections.Counter()
        for (code, oms), o in s['landvorm'].items(): lv[oms.lower()] += o
        delen_t = [f'{fmt(o)} ha {oms}' for oms, o in lv.most_common()]
        bew = [{'onderwerp': 'geologie', 'status': 'C', 'betrouwbaarheid': 'hoog', 'bronnen': [{'id': gmk['id']}], 'auto': 'gmk-vondstrijk',
                'tekst': 'De geomorfologische kaart (een kaart van landvormen) toont hier ' + ', '.join(delen_t[:5]) + (f' en {len(delen_t) - 5} andere landvormen' if len(delen_t) > 5 else '') + '.'}]
        if s['bouwland_ha'] >= .5:
            bew.append({'onderwerp': 'landschap', 'status': 'C', 'betrouwbaarheid': 'hoog', 'bronnen': [{'id': gmk['id']}], 'auto': 'gmk-vondstrijk',
                        'tekst': f"Op ongeveer {fmt(s['bouwland_ha'])} hectare heeft de kaart een oud-bouwlanddek (de bovengrond van oud akkerland)."})
        gem, prov = s['gem']
        sam = (f"{s['lvnaam']}{' bij ' + s['plaats'][0] if False else ''} van ongeveer {fmt(s['ha'])} hectare volgens de geomorfologische kaart, {'in ' + gem if gem else 'zonder gemeente'}. "
               "Het gebied is afgeleid: de kaart toont hier een zandige, hoge landvorm en in ARCHIS liggen hier meerdere steentijdmeldingen.")
        props = {'id': s['id'], 'naam': s['naam'], 'categorie': 'cat4', 'provincie': prov, 'gemeente': gem, 'regio': None, 'registratie': 'voorbeeld', 'import': IMPORT,
                 'punt': [round(c, 5) for c in transform(NAAR_WGS, s['rp']).coords[0]], 'oppervlakte_ha': round(s['ha'], 1),
                 'locatie': {'nauwkeurigheid': ('begrenzing uit de geomorfologische kaart (landvormen), geknipt tot ca. %d m rond de meldingen, randen vereenvoudigd tot ca. %d m' % (p['buffer'], p['vereenvoudig'])
                                                if s['groot_stuk'] else f"begrenzing uit de geomorfologische kaart (landvormen), randen vereenvoudigd tot ca. {p['vereenvoudig']:.0f} m"),
                             'bronnen': [{'id': gmk['id']}], 'gevoelig': False},
                 'naam_bron': [{'id': top10['id']}], 'toestand': 'Onbekend.', 'toegankelijkheid': 'Onbekend.', 'samenvatting': sam,
                 'beweringen': bew, 'perioden': [], 'tijdlijn': [], 'open_vragen': [], 'afbeeldingen': []}
        if not s['top10']: props['naam_bron'] = [{'id': top10['id']}]
        if s['id'] in oud:
            f = oud[s['id']]; q = f['properties']
            f['geometry'] = rond(geom_wgs)
            for k in ('punt', 'oppervlakte_ha', 'locatie', 'provincie', 'gemeente'): q[k] = props[k]
            q['beweringen'] = [b for b in q['beweringen'] if b.get('auto') != 'gmk-vondstrijk'] + bew
            if 'fase3' not in q.get('verdieping', []): q['samenvatting'] = sam
        else:
            nieuw.append({'type': 'Feature', 'geometry': rond(geom_wgs), 'properties': props})
    verouderd = sorted(i for i in oud if i not in {s['id'] for s in stukken})
    if verouderd: print('LET OP: bestaande cat4-gebieden die de drempel nu niet meer halen (blijven staan):', verouderd, file=sys.stderr)
    geb['features'] = [f for f in geb['features']] + nieuw
    geb['features'].sort(key=lambda f: f['properties']['id'])
    I.bewaar('gebieden.geojson', geb); I.bewaar('bronnen.json', bronnen)
    # treffers voor werkbestand.py --vondstrijk
    os.makedirs(WERK, exist_ok=True)
    kol = ['gebied_id', 'gebied', 'categorie', 'wachtrijstatus', 'meldingnummer', 'rd_x', 'rd_y', 'afstand_m', 'klasse', 'periode', 'vondstsoort', 'doi', 'datafile', 'pagina', 'citaat']
    with open(os.path.join(WERK, 'treffers.csv'), 'w', newline='', encoding='utf-8') as fh:
        w = csv.DictWriter(fh, fieldnames=kol); w.writeheader()
        for s in sorted(stukken, key=lambda x: x['id']):
            for m in sorted(s['meld'], key=lambda x: x['nr']):
                r = m['rij']
                w.writerow({'gebied_id': s['id'], 'gebied': s['naam'], 'categorie': 'cat4', 'wachtrijstatus': '', 'meldingnummer': r['meldingnummer'], 'rd_x': r['rd_x'], 'rd_y': r['rd_y'],
                            'afstand_m': 0, 'klasse': r['klasse'], 'periode': r['periode'], 'vondstsoort': r['vondstsoort'], 'doi': r['doi'], 'datafile': r['datafile'], 'pagina': r['pagina'], 'citaat': r['citaat']})
    res = [{'id': s['id'], 'naam': s['naam'], 'provincie': s['gem'][1], 'gemeente': s['gem'][0], 'ha': round(s['ha'], 1), 'meldingen': s['n'], 'plekken': s['loc'], 'amk_steentijd': len(s['amk']),
            'amk_hoog': len(s['amk_hoog']), 'route': drempel[id(s)], 'landvorm': s['lvnaam'], 'geknipt': s['groot_stuk']} for s in sorted(stukken, key=lambda x: x['id'])]
    json.dump({'parameters': p, 'gmk': {'versie': gmk_meta[0], 'omschrijving': gmk_meta[1]}, 'gebieden': res}, open(os.path.join(WERK, 'resultaat.json'), 'w'), ensure_ascii=False, indent=1)
    if not any(w.get('object') == 'fase 4 stap 1' for w in log):
        log.append({'datum': '2026-12-13', 'door': 'Claude (import fase 4)', 'object': 'fase 4 stap 1',
                    'toelichting': f"Vondstrijke zandgebieden (categorie 4) afgeleid uit de geomorfologische kaart en de ARCHIS-steentijdmeldingen: {len(stukken)} gebieden (zie docs/FASE4.md)."})
        I.bewaar('wijzigingen.json', log)
    return res


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('stap', choices=['analyse', 'bouw'])
    for k, v in P.items(): ap.add_argument('--' + k.replace('_', '-'), type=type(v), default=v)
    a = ap.parse_args()
    p = {k: getattr(a, k) for k in P}
    stukken, gmk, meta, stat, geb = bereken(p)
    print('GMK:', meta[0], '-', meta[1], '; stukken met meldingen:', len(stukken), dict(stat))
    print('\n'.join(verdeling(stukken, p)))
    drempel = {id(s): haalt_drempel(s, p) for s in stukken}
    gekozen = [s for s in stukken if drempel[id(s)]]
    print('gekozen:', len(gekozen), '; via meldingen:', sum(1 for s in gekozen if drempel[id(s)] == 'meldingen'), '; via AMK:', sum(1 for s in gekozen if drempel[id(s)] == 'amk'),
          '; meldingen erin:', sum(s['n'] for s in gekozen), '; AMK-steentijdterreinen erin:', len({t['nr'] for s in gekozen for t in s['amk']}), '; geknipt:', sum(1 for s in gekozen if s['groot_stuk']))
    gr = sorted(gekozen, key=lambda s: -s['ha'])
    print('groter dan', p['max_cluster_ha'], 'ha:', sum(1 for s in gekozen if s['ha'] > p['max_cluster_ha']), '; mediaan ha:', sorted(s['ha'] for s in gekozen)[len(gekozen) // 2], '; max ha:', round(gr[0]['ha']) if gr else None)
    if a.stap == 'bouw':
        geef_ids = None
        res = schrijf(gekozen, meta, p, drempel, a)
        print(len(res), 'gebieden geschreven; zie werk/fase4/resultaat.json')


if __name__ == '__main__':
    main()
