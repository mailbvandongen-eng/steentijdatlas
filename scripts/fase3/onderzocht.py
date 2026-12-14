"""Kaartlaag 'Onderzocht zonder steentijdmelding' (1.32.0): veldonderzoeken uit ARCHIS 2 (2002-2015) en de regel 'Onderzoek 2002-2015' per gebied.

Bron: DANS 'Archis - versie 2' (RCE, 2002-2015, doi 10.17026/DANS-Z59-VTS9, CC0 1.0), tabellen `onderzoeken` (onderzoeksgebieden met omtrek en type),
`ozk_meldingen` (alleen het jaar van aanvang; per onderzoek hoort een melding) en `waarnemingen` (alleen waarnemingnummer en onderzoeksmeldingnummer `omg_nr`).
Geen namen van uitvoerders, opdrachtgevers of personen: die kolommen worden niet bewaard. Datamodel: ARCHIS-2-metadata (Archis2_downloadbare_bestanden_metadata.pdf,
archis2_dsi2 metadata.pdf): een onderzoeksmelding (`ozk_meldingen`) heeft een of meer onderzoeken (`onderzoeken`, omtrek + type); een waarneming kan naar een
onderzoeksmelding verwijzen (`waarnemingen.omg_nr`).

Regels (docs/MELDINGEN.md):
  - Veldonderzoek = type ABO (booronderzoek), APP (proefputten/proefsleuven), OOK (opgraving) of AKA ((veld)kartering). Bureauonderzoek (BOK, AVE, indirect) is geen zoeken in
    de grond en wordt niet getoond of geteld; ook begeleiding, inspectie, geofysica, onderwater en onbepaald vallen buiten de laag.
  - Jaar = jaar van aanvang van de onderzoeksmelding; alleen 2002 t/m 2015 (de periode van ARCHIS 2).
  - 'Met steentijdmelding': een ARCHIS-1- of ARCHIS-2-melding met een steentijdvondst (het bestand van de laag ARCHIS steentijd) ligt in de omtrek of op <= 100 m ervan
    (ARCHIS geeft geen nauwkeurigheid; de atlas houdt ca. 100 m aan), OF een ARCHIS-2-waarneming met een steentijdvondst verwijst via omg_nr naar de onderzoeksmelding
    (dan tellen alle omtrekken van die melding mee: voorzichtig).
  - Getoond wordt alleen wat daarna zonder steentijdmelding overblijft. 'Niet gemeld' is niet 'niet aanwezig'.
  - Omtrekken vereenvoudigd (tolerantie 5% van de wortel van het oppervlak, 3 tot 25 m), in tegels van 0,5 x 0,25 graad (data/onderzocht/<i>_<j>.json) die de kaart pas ophaalt als ze in beeld komen.
  - Per gebied (property `onderzoek` in gebieden.geojson): aantal veldonderzoeken waarvan de omtrek het gebiedsvlak raakt, en hoeveel daarvan met steentijdmelding.

  python3 -I scripts/fase3/onderzocht.py bouw
"""
import csv, json, math, os, sys, collections, warnings
warnings.filterwarnings('ignore')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gezamenlijk as G
import numpy as np
from pyproj import Transformer
from shapely.geometry import Polygon, Point, shape
from shapely.ops import transform
from shapely.strtree import STRtree

REPO = G.REPO
ARCHIS2 = os.environ.get('ARCHIS2_MAP', '/root/data/archis/archis2')
RUW2 = os.path.join(REPO, 'werk', 'meldingen', 'ruw-archis2.jsonl')
UIT = os.path.join(REPO, 'data', 'onderzocht')
TYPEN = {'ABO': 'boring', 'APP': 'proefsleuf', 'OOK': 'opgraving', 'AKA': 'kartering'}
TYPEVOLGORDE = ['boring', 'proefsleuf', 'opgraving', 'kartering']
J0, J1 = 2002, 2015
AFSTAND = 100
CEL_LON, CEL_LAT, O_LON, O_LAT = 0.5, 0.25, 3.0, 50.5
naar_wgs = Transformer.from_crs(28992, 4326, always_xy=True).transform
naar_rd = Transformer.from_crs(4326, 28992, always_xy=True).transform
csv.field_size_limit(10 ** 9)


def mif_regions(fn):
    """polygonen (lijst van ringen) in de volgorde van het mid-bestand (MapInfo MIF)"""
    uit = []; L = open(fn, encoding='latin-1').read().split('\n'); i = L.index('DATA') + 1
    while i < len(L):
        s = L[i].strip()
        if s.startswith('REGION'):
            k = int(s.split()[1]); ringen = []; i += 1
            for _ in range(k):
                m = int(L[i]); i += 1
                ringen.append([tuple(map(float, L[i + j].split())) for j in range(m)]); i += m
            uit.append(ringen)
        else: i += 1
    return uit


def vlak(ringen):
    ps = [Polygon(r).buffer(0) for r in ringen if len(r) >= 4]
    p = ps[0]
    for q in ps[1:]: p = p.symmetric_difference(q)   # even-odd: een ring in een ring is een gat
    return p


def bouw():
    reg = mif_regions(os.path.join(ARCHIS2, 'onderzoeken.mif'))
    rijen = list(csv.reader(open(os.path.join(ARCHIS2, 'onderzoeken.mid'), encoding='latin-1')))   # FID, id, omg_nr, ozk_type, ...
    assert len(reg) == len(rijen)
    jaar = {}
    for x in csv.DictReader(open(os.path.join(ARCHIS2, 'ozk_meldingen.csv'), encoding='utf-8', errors='replace')):
        jaar[x['nr']] = int(x['datum_aanvang'][:4] or 0)
    sel = [i for i, r in enumerate(rijen) if J0 <= jaar.get(r[2], 0) <= J1 and r[3] in TYPEN]
    tel_alle = collections.Counter(r[3] for r in rijen)
    print('onderzoeken in ARCHIS 2:', len(rijen), dict(tel_alle.most_common(8)))
    print(f'veldonderzoeken {J0}-{J1}:', len(sel), dict(collections.Counter(TYPEN[rijen[i][3]] for i in sel)))
    geo = [vlak(reg[i]) for i in sel]
    # steentijdmeldingen (laag ARCHIS steentijd) en koppeling via omg_nr
    a = json.load(open(os.path.join(REPO, 'data', 'archis-steentijd.json')))
    lat = np.cumsum(a['lat']) / 1e5; lon = np.cumsum(a['lon']) / 1e5
    X, Y = naar_rd(lon, lat)
    punten = [Point(x, y) for x, y in zip(X, Y)]
    boom = STRtree(geo)
    met = set(int(g) for g in boom.query(punten, predicate='dwithin', distance=AFSTAND)[1])
    ruw2 = {json.loads(l)['id'] for l in open(RUW2, encoding='utf-8')}
    omg_met = set()
    for x in csv.DictReader(open(os.path.join(ARCHIS2, 'waarnemingen.csv'), encoding='utf-8', errors='replace')):
        if x['nr'] in ruw2 and x['omg_nr'] not in ('', '-1'): omg_met.add(x['omg_nr'])
    per_omg = collections.defaultdict(list)
    for j, i in enumerate(sel): per_omg[rijen[i][2]].append(j)
    via_omg = {j for o in omg_met for j in per_omg.get(o, [])}
    met |= via_omg
    print('met steentijdmelding:', len(met), '(ruimtelijk of via omg_nr; alleen via omg_nr:', len(via_omg - set(int(g) for g in boom.query(punten, predicate='dwithin', distance=AFSTAND)[1])), ')')
    per_type = {t: [0, 0] for t in TYPEVOLGORDE}
    per_jaar = collections.Counter()
    for j, i in enumerate(sel):
        t = TYPEN[rijen[i][3]]; per_type[t][0] += 1; per_type[t][1] += j in met
    # tegels met de omtrekken zonder steentijdmelding
    tegels = collections.defaultdict(list); n_pol = n_vert = 0; maxext = [0, 0]
    for j, i in enumerate(sel):
        if j in met: continue
        g = geo[j]; t = TYPEVOLGORDE.index(TYPEN[rijen[i][3]]); jr = jaar[rijen[i][2]] - J0
        s = g.simplify(min(25, max(3, 0.05 * math.sqrt(g.area))), preserve_topology=True)
        for p in (s.geoms if s.geom_type == 'MultiPolygon' else [s]):
            c = [naar_wgs(x, y) for x, y in list(p.exterior.coords)[:-1]]
            if len(c) < 3: continue
            lons, lats = [q[0] for q in c], [q[1] for q in c]
            ci, cj = int((sum(lons) / len(c) - O_LON) // CEL_LON), int((sum(lats) / len(c) - O_LAT) // CEL_LAT)
            maxext = [max(maxext[0], max(lons) - min(lons)), max(maxext[1], max(lats) - min(lats))]
            tegels[(ci, cj)].append((t, jr, [(round(x * 1e5), round(y * 1e5)) for x, y in c])); n_pol += 1; n_vert += len(c)
    os.makedirs(UIT, exist_ok=True)
    for f in os.listdir(UIT): os.remove(os.path.join(UIT, f))
    grootte = 0
    for (ci, cj), lijst in sorted(tegels.items()):
        ox, oy = round((O_LON + ci * CEL_LON) * 1e5), round((O_LAT + cj * CEL_LAT) * 1e5)
        a_, n_, v_ = [], [], []
        for t, jr, c in lijst:
            a_.append(t * 16 + jr); n_.append(len(c)); px, py = ox, oy
            for x, y in c: v_ += [x - px, y - py]; px, py = x, y
        js = json.dumps({'o': [ox, oy], 'a': a_, 'n': n_, 'v': v_}, separators=(',', ':'))
        open(os.path.join(UIT, f'{ci}_{cj}.json'), 'w').write(js); grootte += len(js)
    idx = {'versie': 1, 'cel': [CEL_LON, CEL_LAT], 'oorsprong': [O_LON, O_LAT], 'types': TYPEVOLGORDE, 'jaar0': J0, 'jaar1': J1, 'tegels': sorted(f'{i}_{j}' for i, j in tegels),
           'max_omvang': [round(maxext[0], 4), round(maxext[1], 4)],
           'aantallen': {'veldonderzoeken': len(sel), 'met_steentijdmelding': len(met), 'zonder_steentijdmelding': len(sel) - len(met), 'per_type': {t: {'totaal': v[0], 'met': v[1], 'zonder': v[0] - v[1]} for t, v in per_type.items()}},
           'bron': {'naam': 'Archis - versie 2 (RCE, 2002-2015), onderzoeken', 'doi': '10.17026/DANS-Z59-VTS9', 'url': 'https://doi.org/10.17026/DANS-Z59-VTS9', 'licentie': 'CC0 1.0',
                    'afstand_m': AFSTAND, 'vereenvoudigd': 'omtrekken vereenvoudigd tot ca. 3-25 m'}}
    json.dump(idx, open(os.path.join(UIT, 'index.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    print('laag:', n_pol, 'omtrekken in', len(tegels), 'tegels;', n_vert, 'hoekpunten;', round(grootte / 1e6, 2), 'MB; grootste omtrek (graden):', maxext)
    # per gebied
    import importeer as I
    geb = I.laad('gebieden.geojson')
    boom_g = STRtree(geo)
    n_geb = 0; som = [0, 0]
    for f in geb['features']:
        p = f['properties']; p.pop('onderzoek', None)
        if not f.get('geometry') or f['geometry']['type'] == 'Point': continue
        v = transform(naar_rd, shape(f['geometry'])).buffer(0)
        k = [int(q) for q in boom_g.query(v, predicate='intersects')]
        if not k: continue
        m_ = sum(1 for q in k if q in met)
        p['onderzoek'] = {'periode': f'{J0}-{J1}', 'veld': len(k), 'steentijd': m_}
        n_geb += 1; som[0] += len(k); som[1] += m_
    I.bewaar('gebieden.geojson', geb)
    print('gebieden met onderzoek:', n_geb, 'van', len(geb['features']), '; veldonderzoeken (som, omtrekken kunnen in meer gebieden liggen):', som)


if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == 'bouw': bouw()
    else: print(__doc__)
