"""Fase 2: landelijke stuifzandinventarisatie.

Leest drie open bronnen en zet ze om naar gebieden in het atlasformaat:
  - Landelijke habitattypenkaarten (BIJ12/NDVH): H2330 zandverstuivingen, H2310 stuifzandheiden, H2320 kraaiheibegroeiingen
  - BRO Geomorfologische Kaart van Nederland 2025 (WUR): L54 stuifzandduinen met vlakten en laagten, M54 stuifzandvlakte
  - TOP10NL (Kadaster): namen van gebieden en plaatsen; Bestuurlijke gebieden (Kadaster): gemeenten

Indeling:
  cat1 actief stuifzand   : minstens 1 ha zandverstuiving (H2330) of actief stuivend duin (GMK, actief proces)
  cat2 gefixeerd stuifzand: begroeid stuifzand (GMK L54/M54, of H2310/H2320) zonder actief deel
  cat3 stuifzandrelict    : stuifzand dat volgens de GMK grotendeels vervlakt is door afgraving of egalisatie

Draaien: python3 scripts/fase2/bouw_stuifzand.py [map met brondata]
De brondata worden niet in de repo bewaard (te groot); zie docs/FASE2.md voor het ophalen.
Het script is herhaalbaar: bestaande ID's blijven behouden door te koppelen op overlap.
"""
import json, os, re, sqlite3, sys, unicodedata
from collections import defaultdict
import pyogrio
from shapely import wkb
from shapely.geometry import shape, mapping, Point
from shapely.ops import unary_union, transform
from shapely.strtree import STRtree
from pyproj import Transformer

ARGS = [a for a in sys.argv[1:] if not a.startswith('--')]
BRON = ARGS[0] if ARGS else '/root/gisdata/steentijd'
REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DATA = os.path.join(REPO, 'data')
IMPORT = 'fase2-stuifzand'
VANDAAG = '2026-12-11'

NAAR_WGS = Transformer.from_crs(28992, 4326, always_xy=True).transform
NAAR_RD = Transformer.from_crs(4326, 28992, always_xy=True).transform

KLONTER = 100      # m: stuifzandvlakken die minder dan 2x deze afstand van elkaar liggen horen bij één gebied
MIN_HA = 3         # kleinere losse vlakjes laten we weg
VEREENVOUDIG = 8   # m: tolerantie bij het vereenvoudigen van de randen

# ---------- bronnen ----------
NIEUWE_BRONNEN = {
    'hab': {
        'type': 'overheid', 'betrouwbaarheid': 'hoog',
        'auteurs': 'BIJ12 / provincies (Natura 2000-beheerplannen)',
        'titel': 'Landelijke habitattypenkaarten Natura 2000 (versie TC, actueel), habitattypen H2310, H2320 en H2330',
        'jaar': 2026, 'uitgave': 'Natuurdata van het Rijk en provincies (NDVH), WFS IMNa_NDVH:ndvh_habitat_tc_2000',
        'url': 'https://geoservices.portaalnatuurenlandschap.nl/geoserver/IMNa_NDVH/wfs?SERVICE=wfs&REQUEST=GetCapabilities',
        'opmerking': 'Opgehaald op 11-12-2026. Per Natura 2000-gebied verschilt de karteringsdatum; die staat per vlak in de kaart (veldsituatie_datum). Gebruiksvoorwaarden: geen beperkingen (Nationaal Georegister).',
    },
    'gmk': {
        'type': 'overheid', 'betrouwbaarheid': 'hoog',
        'auteurs': 'Wageningen Environmental Research',
        'titel': 'BRO Geomorfologische Kaart van Nederland 1:50.000, versie V2025-01',
        'jaar': 2025, 'uitgave': 'Basisregistratie Ondergrond, via PDOK (download bro-geomorfologischekaart.zip)',
        'url': 'https://service.pdok.nl/tno/bro-geomorfologische-kaart/atom/index.xml',
        'opmerking': 'Gebruikte landvormen: L54 (landduinen met bijbehorende vlakten en laagten, uit stuifzand) en M54 (stuifzandvlakte). B58 (landduin) is weggelaten: volgens de legenda is dat meestal een duin uit het Laat-Pleistoceen, geen stuifzand.',
    },
    'gmk-legenda': {
        'type': 'overheid', 'betrouwbaarheid': 'hoog',
        'auteurs': 'Wageningen Environmental Research',
        'titel': 'Toelichting bij de legenda Geomorfologische kaart van Nederland 1:50.000 (2021)',
        'jaar': 2021, 'uitgave': 'Wageningen University & Research',
        'url': 'https://legendageomorfologie.wur.nl/?eenheid=L54',
    },
    'top10': {
        'type': 'overheid', 'betrouwbaarheid': 'hoog',
        'auteurs': 'Kadaster',
        'titel': 'Basisregistratie Topografie: TOP10NL (geografische gebieden en plaatsen)',
        'jaar': 2026, 'uitgave': 'PDOK OGC API Features',
        'url': 'https://api.pdok.nl/brt/top10nl/ogc/v1',
        'opmerking': 'Gebruikt voor de namen van de stuifzandgebieden.',
    },
    'bestuur': {
        'type': 'overheid', 'betrouwbaarheid': 'hoog',
        'auteurs': 'Kadaster',
        'titel': 'Bestuurlijke gebieden: gemeentegrenzen',
        'jaar': 2026, 'uitgave': 'PDOK OGC API Features',
        'url': 'https://api.pdok.nl/kadaster/bestuurlijkegebieden/ogc/v1',
    },
}


def laad(n):
    with open(os.path.join(DATA, n), encoding='utf-8') as f:
        return json.load(f)


def bewaar(n, d, compact=False):
    with open(os.path.join(DATA, n), 'w', encoding='utf-8') as f:
        if compact:   # groot bestand: één gebied per regel, zonder inspringen (klein én leesbaar in git)
            f.write('{"type":"FeatureCollection","features":[\n')
            f.write(',\n'.join(json.dumps(x, ensure_ascii=False, separators=(',', ':')) for x in d['features']))
            f.write('\n]}')
        else:
            json.dump(d, f, ensure_ascii=False, indent=1)
        f.write('\n')


def norm(s):
    return unicodedata.normalize('NFKD', s or '').encode('ascii', 'ignore').decode().lower()


# ---------- brondata inlezen ----------
def lees_habitat():
    d = json.load(open(os.path.join(BRON, 'hab.json')))
    uit = []
    for f in d['features']:
        p = f['properties']
        g = shape(f['geometry']).buffer(0)
        if g.is_empty:
            continue
        uit.append({'bron': 'hab', 'code': p['legend_code'], 'n2000': p['n2000'], 'geom': g,
                    'actief': p['legend_code'] == 'H2330', 'vergraven': False})
    return uit


def lees_gmk():
    pad = os.path.join(BRON, 'gmk', 'bro-geomorfologischekaart.gpkg')
    c = sqlite3.connect(pad)
    uit = []
    for code, actief, relief, blob in c.execute(
            "select landform_subgroup_code, active_process, additional_surface_relief_code, geom "
            "from geomorphological_area where landform_subgroup_code in ('L54','M54')"):
        # GeoPackage-geometrie: kop van 8 bytes + envelop, daarna WKB
        flags = blob[3]
        env = {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}[(flags >> 1) & 7]
        g = wkb.loads(bytes(blob[8 + env:])).buffer(0)
        if g.is_empty:
            continue
        uit.append({'bron': 'gmk', 'code': code, 'geom': g, 'actief': actief == 'ja', 'vergraven': relief == 'E'})
    return uit


def lees_namen():
    d = json.load(open(os.path.join(BRON, 'geogebied.json')))
    namen = []
    for f in d['features']:
        p = f['properties']
        if not p.get('naamnl') or p['typegeografischgebied'] not in ('heidegebied', 'duingebied', 'streek, veld', 'bosgebied', 'heuvel, berg'):
            continue
        namen.append((p['naamnl'], p['typegeografischgebied'], transform(NAAR_RD, shape(f['geometry'])).buffer(0)))
    plaatsen = []
    for f in json.load(open(os.path.join(BRON, 'plaatsen.json')))['features']:
        p = f['properties']
        if p.get('naamnl') and f['geometry']:
            plaatsen.append((p['naamnl'], transform(NAAR_RD, shape(f['geometry'])).buffer(0), p.get('isbagwoonplaats') == 'ja'))
    gemeenten = [(f['properties']['naam'], f['properties']['ligt_in_provincie_naam'], transform(NAAR_RD, shape(f['geometry'])).buffer(0))
                 for f in json.load(open(os.path.join(BRON, 'gemeenten.json')))['features']]
    return namen, plaatsen, gemeenten


# ---------- naamgeving en indeling ----------
STUIFWOORD = re.compile(r'zand|duin|stuif|verstuiving', re.I)
MAX_NAAM_HA = 5000   # bredere streeknamen (Veluwe, Kempen, Salland) zijn geen gebiedsnaam
LEEG = Point(0, 0).buffer(0)


def prioriteit(naam, soort):
    if STUIFWOORD.search(naam): return 0
    if soort in ('duingebied', 'heidegebied'): return 1
    if soort == 'streek, veld': return 2
    return 3   # bosgebied, heuvel


def plaatsnaam(geom, plaatsen_idx, plaatsen):
    c = geom.representative_point()
    kand = [plaatsen[i] for i in plaatsen_idx.query(c.buffer(15000))]
    kand = [k for k in kand if k[2]] or kand          # echte woonplaatsen eerst
    beste = min(kand, key=lambda x: x[1].distance(c), default=None)
    return f'Stuifzand bij {beste[0]}' if beste else 'Stuifzand (naamloos)'


def ha(g):
    return g.area / 10000


def delen_van(g):
    return list(g.geoms) if hasattr(g, 'geoms') else [g]


def main():
    print('inlezen…', file=sys.stderr)
    delen = lees_habitat() + lees_gmk()
    namen, plaatsen, gemeenten = lees_namen()
    plaatsen_idx = STRtree([p[1] for p in plaatsen])
    gem_idx = STRtree([g[2] for g in gemeenten])

    lagen = {
        'actief': unary_union([d['geom'] for d in delen if d['actief']]),
        'h2330': unary_union([d['geom'] for d in delen if d['bron'] == 'hab' and d['code'] == 'H2330']),
        'heide': unary_union([d['geom'] for d in delen if d['bron'] == 'hab' and d['code'] in ('H2310', 'H2320')]),
        'gmk': unary_union([d['geom'] for d in delen if d['bron'] == 'gmk']),
        'gmk_actief': unary_union([d['geom'] for d in delen if d['bron'] == 'gmk' and d['actief']]),
        'vergraven': unary_union([d['geom'] for d in delen if d['vergraven']]),
        'l54': unary_union([d['geom'] for d in delen if d['bron'] == 'gmk' and d['code'] == 'L54']),
        'm54': unary_union([d['geom'] for d in delen if d['bron'] == 'gmk' and d['code'] == 'M54']),
    }
    hab_idx = STRtree([d['geom'] for d in delen if d['bron'] == 'hab'])
    hab_n2000 = [d['n2000'] for d in delen if d['bron'] == 'hab']
    alles = unary_union([d['geom'] for d in delen])
    print(f'{len(delen)} stuifzandvlakken, samen {ha(alles):.0f} ha; indelen op naam…', file=sys.stderr)

    # 1. benoemde gebieden uit TOP10NL, in volgorde van voorkeur (lokaal per stuk zand rekenen)
    stukken = [x for x in delen_van(alles) if x.area >= 1]
    s_idx = STRtree(stukken)
    rest = {i: g for i, g in enumerate(stukken)}
    kand = [(prioriteit(n, s), ha(g), n, g) for n, s, g in namen if ha(g) <= MAX_NAAM_HA]
    kand.sort(key=lambda x: (x[0], x[1]))
    benoemd = []
    for _, _, naam, g in kand:
        raak = [int(i) for i in s_idx.query(g, predicate='intersects') if int(i) in rest]
        if not raak: continue
        delen_naam = []
        for i in raak:
            r = rest[i]
            if not r.intersects(g): continue
            d = r.intersection(g)
            d = unary_union([x for x in delen_van(d) if x.geom_type in ('Polygon', 'MultiPolygon')] or [LEEG])
            if d.area > 0: delen_naam.append((i, d))
        deel = unary_union([d for _, d in delen_naam] or [LEEG])
        if ha(deel) < MIN_HA or (ha(deel) < 0.05 * ha(g) and ha(deel) < 10): continue
        benoemd.append([naam, deel])
        for i, _ in delen_naam:
            over = rest[i].difference(g)
            if over.area < 1: del rest[i]
            else: rest[i] = over
    # 2. restanten: aan een benoemd gebied hangen als ze er (bijna) tegenaan liggen, anders zelf klonteren
    b_idx = STRtree([b[1] for b in benoemd])
    los = []
    for r in rest.values():
        for stuk in delen_van(r):
            if stuk.area < 1 or stuk.geom_type != 'Polygon': continue
            dichtbij = [(benoemd[int(i)][1].distance(stuk), int(i)) for i in b_idx.query(stuk.buffer(KLONTER))]
            dichtbij = [x for x in dichtbij if x[0] <= KLONTER]
            if dichtbij:
                j = min(dichtbij)[1]; benoemd[j].append(stuk)
            else:
                los.append(stuk)
    benoemd = [[b[0], unary_union(b[1:])] for b in benoemd]
    klonten = delen_van(unary_union([x.buffer(KLONTER) for x in los])) if los else []
    k_idx = STRtree(klonten)
    groepen = defaultdict(list)
    for stuk in los:
        groepen[int(k_idx.query(stuk.representative_point(), predicate='intersects')[0])].append(stuk)
    onbenoemd = [[None, unary_union(v)] for v in groepen.values()]

    gebieden_auto = []
    for naam, heel in benoemd + onbenoemd:
        if ha(heel) < MIN_HA: continue
        a = {k: ha(v.intersection(heel)) for k, v in lagen.items()}
        a['heel'] = ha(heel)
        if a['actief'] >= 1: cat = 'cat1'
        elif a['vergraven'] >= 0.5 * a['heel']: cat = 'cat3'
        else: cat = 'cat2'
        n2000 = sorted({hab_n2000[i] for i in hab_idx.query(heel, predicate='intersects')})
        rp = heel.representative_point()
        gem = next((gemeenten[i] for i in gem_idx.query(rp, predicate='intersects')), None)
        gebieden_auto.append({'geom': heel, 'cat': cat, 'a': a, 'n2000': n2000, 'gem': gem,
                              'naam': naam or plaatsnaam(heel, plaatsen_idx, plaatsen), 'naambron': 'top10'})
    print(f'{len(gebieden_auto)} gebieden', file=sys.stderr)
    schrijf(gebieden_auto, plaatsen)



RICHTING = ['ten oosten', 'ten noordoosten', 'ten noorden', 'ten noordwesten',
            'ten westen', 'ten zuidwesten', 'ten zuiden', 'ten zuidoosten']
WINDDEEL = ['oostelijk', 'noordoostelijk', 'noordelijk', 'noordwestelijk',
            'westelijk', 'zuidwestelijk', 'zuidelijk', 'zuidoostelijk']


def _hoek(van, naar):
    import math
    return int(((math.degrees(math.atan2(naar.y - van.y, naar.x - van.x)) % 360 + 22.5) % 360) // 45)


def unieke_namen(feats, plaatsen, p_idx):
    """Namen leesbaar en uniek maken, zonder volgnummers en zonder "Stuifzand bij Vught (Vught)".
    Dezelfde regel als bouw_hgn1900.py:
    - "Stuifzand bij X" dat vaker voorkomt: de ligging ten opzichte van X, berekend uit de kaart
      ("Stuifzand ten noorden van X", "Stuifzand in X", zo nodig "ca. 3 km ten noorden van X"),
      daarna "tussen X en Y" en ten slotte "noordelijk/zuidelijk deel".
    - Een echte TOP10NL-naam die in meer gemeenten voorkomt, krijgt de gemeente erachter ("Molenheide (Laarbeek)");
      in dezelfde gemeente krijgt hij het deel ("Lommerheide, noordelijk deel")."""
    def pt(f):
        return transform(NAAR_RD, shape(f['geometry'])).representative_point()
    def plaats_van(naam, punt):
        k = [plaatsen[i] for i in p_idx.query(punt.buffer(15000)) if plaatsen[i][0] == naam]
        return min(k, key=lambda x: x[1].distance(punt), default=None)
    def tel():
        t = defaultdict(int)
        for f in feats: t[norm(f['properties']['naam'])] += 1
        return t
    def met_deel(fs, basis):
        # onderlinge ligging binnen een groep: windrichting t.o.v. het midden van de groep
        pts = {id(f): pt(f) for f in fs}
        mx = sum(q.x for q in pts.values()) / len(pts); my = sum(q.y for q in pts.values()) / len(pts)
        if len(fs) == 2:
            a, b = fs; pa, pb = pts[id(a)], pts[id(b)]
            if abs(pa.y - pb.y) >= abs(pa.x - pb.x):
                woorden = ('noordelijk', 'zuidelijk') if pa.y > pb.y else ('zuidelijk', 'noordelijk')
            else:
                woorden = ('oostelijk', 'westelijk') if pa.x > pb.x else ('westelijk', 'oostelijk')
            a['properties']['naam'] = f'{basis}, {woorden[0]} deel'; b['properties']['naam'] = f'{basis}, {woorden[1]} deel'
            return
        from shapely.geometry import Point as P
        m = P(mx, my)
        for f in fs:
            f['properties']['naam'] = f'{basis}, {WINDDEEL[_hoek(m, pts[id(f)])]} deel'

    # 1. basisnaam: de oude "(gemeente)"-toevoeging eraf
    for f in feats:
        p = f['properties']
        g = p.get('gemeente')
        if g and p['naam'].endswith(f' ({g})'):
            p['naam'] = p['naam'][: -len(f' ({g})')]
    t = tel()
    groep = defaultdict(list)
    for f in feats:
        if t[norm(f['properties']['naam'])] > 1: groep[f['properties']['naam']].append(f)

    for basis, fs in groep.items():
        m = re.match(r'Stuifzand bij (.+)$', basis)
        if not m:
            # echte naam: verschillende gemeenten -> gemeente erachter, zelfde gemeente -> deel
            per_gem = defaultdict(list)
            for f in fs: per_gem[f['properties'].get('gemeente')].append(f)
            for gem, gfs in per_gem.items():
                naam = f'{basis} ({gem})' if len(per_gem) > 1 and gem else basis
                if len(gfs) == 1: gfs[0]['properties']['naam'] = naam
                else: met_deel(gfs, naam)
            continue
        x = m[1]
        info = {}
        for f in fs:
            q = pt(f); pl = plaats_van(x, q)
            if not pl or pl[1].contains(q): info[id(f)] = (None, 0)
            else: info[id(f)] = (_hoek(pl[1].centroid, q), pl[1].distance(q))
        tr = defaultdict(int)
        for r, a in info.values(): tr[r] += 1
        for f in fs:
            r, a = info[id(f)]
            if r is None: naam = f'Stuifzand in {x}' if tr[None] == 1 else basis
            elif tr[r] == 1: naam = f'Stuifzand {RICHTING[r]} van {x}'
            else:
                km = max(1, round(a / 1000))
                naam = f'Stuifzand ca. {km} km {RICHTING[r]} van {x}' if a >= 750 else f'Stuifzand direct {RICHTING[r]} van {x}'
            f['properties']['naam'] = naam
    # 2. nog dubbel bij "bij/van X": de dichtstbijzijnde andere woonplaats erbij
    t = tel()
    for f in feats:
        p = f['properties']
        m = re.match(r'Stuifzand (?:bij|in|.*van) (.+)$', p['naam'])
        if t[norm(p['naam'])] > 1 and m:
            q = pt(f)
            k = [plaatsen[i] for i in p_idx.query(q.buffer(15000))]
            k = [c for c in k if c[2] and c[0] != m[1]]
            ander = min(k, key=lambda c: c[1].distance(q), default=None)
            if ander: p['naam'] = f'Stuifzand tussen {m[1]} en {ander[0]}'
    # 3. wat dan nog dubbel is: deel van de groep
    t = tel()
    groep = defaultdict(list)
    for f in feats:
        if t[norm(f['properties']['naam'])] > 1: groep[f['properties']['naam']].append(f)
    for basis, fs in groep.items(): met_deel(fs, basis)
    rest = [k for k, v in tel().items() if v > 1]
    if rest: print('LET OP, nog dubbele namen:', rest, file=sys.stderr)


def alleen_namen():
    """Alleen de namen van de bestaande fase 2-gebieden opnieuw afleiden (ID's, vlakken en gegevens blijven)."""
    _, plaatsen, _ = lees_namen()
    geb = laad('gebieden.geojson')
    auto = [f for f in geb['features'] if f['properties'].get('import') == IMPORT and f['geometry']]
    oud = {f['properties']['id']: f['properties']['naam'] for f in auto}
    unieke_namen(auto, plaatsen, STRtree([q[1] for q in plaatsen]))
    gewijzigd = [(i, oud[i], f['properties']['naam']) for f in auto for i in [f['properties']['id']] if oud[i] != f['properties']['naam']]
    bewaar('gebieden.geojson', geb, compact=True)
    print(json.dumps({'gewijzigd': len(gewijzigd), 'voorbeelden': gewijzigd[:25]}, ensure_ascii=False, indent=1))


def rond(geom):
    def r(o):
        if isinstance(o, (list, tuple)):
            if o and isinstance(o[0], float):
                return [round(o[0], 5), round(o[1], 5)]
            return [r(x) for x in o]
        return o
    m = mapping(geom)
    return {'type': m['type'], 'coordinates': r(m['coordinates'])}


def fmt_ha(x):
    return f'{x:,.0f}'.replace(',', '.') if x >= 10 else f'{x:.1f}'.replace('.', ',')


def beschrijf(g, b):
    """Beweringen, samenvatting en toestand, uitsluitend uit de kaartgegevens."""
    a = g['a']
    bew = []
    if a['h2330'] > 0:
        bew.append({'onderwerp': 'landschap', 'status': 'C', 'betrouwbaarheid': 'hoog',
                    'tekst': f"Volgens de habitattypenkaart ligt hier ongeveer {fmt_ha(a['h2330'])} hectare zandverstuiving (habitattype H2330): open zand met mossen en korstmossen dat nog kan stuiven.",
                    'bronnen': [{'id': b['hab']}]})
    if a['heide'] > 0:
        bew.append({'onderwerp': 'landschap', 'status': 'C', 'betrouwbaarheid': 'hoog',
                    'tekst': f"Ongeveer {fmt_ha(a['heide'])} hectare is gekarteerd als stuifzandheide of kraaiheibegroeiing (H2310, H2320): heide die op stuifzand is gegroeid.",
                    'bronnen': [{'id': b['hab']}]})
    if a['gmk'] > 0:
        delen = []
        if a['l54'] > 0: delen.append(f"{fmt_ha(a['l54'])} ha stuifzandduinen met vlakten en laagten")
        if a['m54'] > 0: delen.append(f"{fmt_ha(a['m54'])} ha stuifzandvlakte")
        bew.append({'onderwerp': 'geologie', 'status': 'C', 'betrouwbaarheid': 'hoog',
                    'tekst': 'De geomorfologische kaart (een kaart van landvormen) toont hier ' + ' en '.join(delen) + '.',
                    'bronnen': [{'id': b['gmk']}]})
        bew.append({'onderwerp': 'ontstaan', 'status': 'C', 'betrouwbaarheid': 'hoog',
                    'tekst': 'Stuifzandduinen zijn door de wind uit stuifzand opgeworpen heuvels, met uitgestoven laagten en vlakten ertussen. Waar het zand vlak is uitgeblazen, ligt vaak een dun grindlaagje dat verder stuiven tegenhoudt.',
                    'bronnen': [{'id': b['gmk-legenda']}]})
    if a['gmk_actief'] > 0:
        bew.append({'onderwerp': 'landschap', 'status': 'C', 'betrouwbaarheid': 'hoog',
                    'tekst': f"Ongeveer {fmt_ha(a['gmk_actief'])} hectare staat op de geomorfologische kaart als actief stuivend, onbegroeid duin.",
                    'bronnen': [{'id': b['gmk']}]})
    if a['vergraven'] > 0:
        bew.append({'onderwerp': 'toestand', 'status': 'C', 'betrouwbaarheid': 'hoog',
                    'tekst': f"Ongeveer {fmt_ha(a['vergraven'])} hectare stuifzand is vervlakt door afgraving of egalisatie.",
                    'bronnen': [{'id': b['gmk']}]})
    if g['cat'] == 'cat1':
        toestand = 'Deels open, stuivend zand' + (', deels begroeid.' if a['heel'] - a['actief'] > 1 else '.')
    elif g['cat'] == 'cat3':
        toestand = 'Grotendeels afgegraven of geëgaliseerd.'
    else:
        toestand = 'Vastgelegd door begroeiing (bos, heide of gras).'
    soort = {'cat1': 'Stuifzandgebied met open, stuivend zand', 'cat2': 'Begroeid stuifzandgebied',
             'cat3': 'Grotendeels vergraven stuifzandgebied'}[g['cat']]
    samenvatting = f"{soort} van ongeveer {fmt_ha(a['heel'])} hectare, afgeleid uit landelijke kaarten. Archeologie is hier nog niet onderzocht voor de atlas."
    return bew, samenvatting, toestand


def schrijf(auto, plaatsen):
    geb = laad('gebieden.geojson')
    bronnen = laad('bronnen.json')
    # bronnen toevoegen of terugvinden (op titel)
    b = {}
    volgnr = max(int(x['id'][2:]) for x in bronnen)
    for k, def_ in NIEUWE_BRONNEN.items():
        bestaand = next((x for x in bronnen if x['titel'] == def_['titel']), None)
        if bestaand:
            bestaand.update(def_); b[k] = bestaand['id']
        else:
            volgnr += 1
            nieuw = {'id': f'B-{volgnr:03d}', **def_}
            bronnen.append(nieuw); b[k] = nieuw['id']

    feats = geb['features']
    # handmatige gebieden (geen import) die op een klont liggen: krijgen de begrenzing, houden hun eigen tekst
    handmatig = [f for f in feats if f['properties'].get('import') != IMPORT]
    oud_auto = {f['properties']['id']: f for f in feats if f['properties'].get('import') == IMPORT}
    oud_idx_geoms = [(i, transform(NAAR_RD, shape(f['geometry']))) for i, f in oud_auto.items()]
    hoogste = max(int(f['properties']['id'][3:]) for f in feats)
    volg = max(hoogste, 99)

    nieuw_auto = []
    gekoppeld_hand = set()
    auto_namen = {norm(g['naam']) for g in auto}
    for g in sorted(auto, key=lambda x: (-x['a']['heel'])):
        geom_rd = g['geom']
        geom_wgs = transform(NAAR_WGS, geom_rd.simplify(VEREENVOUDIG, preserve_topology=True))
        bew, samenvatting, toestand = beschrijf(g, b)
        # handmatig gebied met een punt binnen deze klont?
        stuif = [f for f in handmatig if f['properties']['categorie'] in ('cat1', 'cat2', 'cat3') and f['properties']['id'] not in gekoppeld_hand
                 and not f['properties']['locatie'].get('gevoelig')]
        # eerst op naam koppelen, dan pas op ligging (alleen als de naam nergens als stuifzandgebied voorkomt)
        hand = next((f for f in stuif if norm(f['properties'].get('top10_naam') or f['properties']['naam']) == norm(g['naam'])), None) or next(
            (f for f in stuif if norm(f['properties']['naam']) not in auto_namen and f['geometry'] and f['geometry']['type'] == 'Point'
             and geom_rd.buffer(KLONTER).contains(transform(NAAR_RD, shape(f['geometry'])))), None)
        if hand:
            p = hand['properties']
            gekoppeld_hand.add(p['id'])
            hand['geometry'] = rond(geom_wgs)
            p['punt'] = [round(c, 5) for c in transform(NAAR_WGS, geom_rd.representative_point()).coords[0]]
            p['locatie']['nauwkeurigheid'] = f"begrenzing uit landelijke kaarten (habitattypen en landvormen), randen vereenvoudigd tot ca. {VEREENVOUDIG} m"
            p['locatie']['bronnen'] = [{'id': b['hab']}, {'id': b['gmk']}]
            p['oppervlakte_ha'] = round(g['a']['heel'], 1)
            # oude automatisch toegevoegde beweringen vervangen, handwerk behouden
            p['beweringen'] = [x for x in p['beweringen'] if not x.get('auto')] + [{**x, 'auto': True} for x in bew]
            p['open_vragen'] = [q for q in p.get('open_vragen', []) if 'Natura 2000-habitatkaart' not in q]
            continue
        # bestaand automatisch gebied terugvinden op overlap (vaste ID's)
        best, ov = None, 0
        for i, og in oud_idx_geoms:
            o = og.intersection(geom_rd).area if og.intersects(geom_rd) else 0
            if o > ov:
                best, ov = i, o
        if best and ov > 0.3 * geom_rd.area:
            gid = best
            oud_idx_geoms = [x for x in oud_idx_geoms if x[0] != best]
        else:
            volg += 1
            gid = f'GB-{volg:04d}'
        gem = g['gem']
        nieuw_auto.append({'type': 'Feature', 'geometry': rond(geom_wgs), 'properties': {
            'id': gid, 'naam': g['naam'], 'categorie': g['cat'],
            'provincie': gem[1] if gem else None, 'gemeente': gem[0] if gem else None,
            'regio': ('Natura 2000: ' + ', '.join(re.sub(r'^\d+-', '', n) for n in g['n2000'])) if g['n2000'] else None,
            'registratie': 'afgeleid', 'import': IMPORT,
            'punt': [round(c, 5) for c in transform(NAAR_WGS, geom_rd.representative_point()).coords[0]],
            'oppervlakte_ha': round(g['a']['heel'], 1),
            'locatie': {'nauwkeurigheid': f"begrenzing uit landelijke kaarten (habitattypen en landvormen), randen vereenvoudigd tot ca. {VEREENVOUDIG} m",
                        'bronnen': [{'id': b['hab']}] * (g['a']['h2330'] + g['a']['heide'] > 0) + [{'id': b['gmk']}] * (g['a']['gmk'] > 0), 'gevoelig': False},
            'naam_bron': [{'id': b['top10']}] if g['naambron'] else [],
            'toestand': toestand, 'toegankelijkheid': None, 'samenvatting': samenvatting,
            'beweringen': [{**x, 'auto': True} for x in bew], 'perioden': [], 'tijdlijn': [],
            'open_vragen': [], 'afbeeldingen': []}})
    # dubbele namen onderscheiden (zie unieke_namen)
    unieke_namen(nieuw_auto, plaatsen, STRtree([q[1] for q in plaatsen]))
    geb['features'] = handmatig + sorted(nieuw_auto, key=lambda f: f['properties']['id'])
    bewaar('gebieden.geojson', geb, compact=True)
    log = laad('wijzigingen.json')
    if not any(w.get('object') == 'fase 2' and w['datum'] == VANDAAG for w in log):
        log.append({'datum': VANDAAG, 'door': 'Claude (import fase 2)', 'object': 'fase 2',
                    'toelichting': f"Landelijke stuifzandinventarisatie: {len(nieuw_auto)} gebieden afgeleid uit de habitattypenkaart (H2310/H2320/H2330) en de Geomorfologische Kaart (L54/M54); namen uit TOP10NL. Bestaande gebieden {', '.join(sorted(gekoppeld_hand))} kregen een echte begrenzing."})
        bewaar('wijzigingen.json', log)
    bewaar('bronnen.json', bronnen)
    s = defaultdict(int)
    for f in nieuw_auto: s[f['properties']['categorie']] += 1
    print(json.dumps({'automatisch': len(nieuw_auto), 'per_categorie': s, 'gekoppeld_aan_bestaand': sorted(gekoppeld_hand),
                      'bronnen': b}, ensure_ascii=False))


if __name__ == '__main__':
    alleen_namen() if '--alleen-namen' in sys.argv else main()
