"""Kaartlaag 'ARCHIS steentijd (heel Nederland)' (sinds 1.20.0): data/archis-steentijd.json.

Alle ARCHIS-1- en ARCHIS-2-waarnemingen met een steentijdvondst en een bruikbare coördinaat (zelfde keuze als `meldingen.py snijd`: ARCHIS 2 gaat voor,
kilometerhokken en ronde hokpunten vallen weg), los van de gebieden. Alleen: positie, periode(n), soort vondst, meldingnummer, bron en (als het punt in het vlak van een
gebied ligt) dat gebied. Geen namen van vinders of melders, geen toponiemen, geen beschrijvingen.

Bestand: kolomsgewijs (arrays), lon/lat in 1e-5 graad als verschil met de vorige (gesorteerd op breedtegraad en lengtegraad), periodefilter als bitmasker.
Gebruik (na `meldingen.py archis1`, `archis2`, `snijd`): python3 scripts/fase3/archis_laag.py
"""
import csv, json, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import werkbestand as W
from pyproj import Transformer
from shapely.geometry import shape, Point
from shapely.strtree import STRtree
from shapely.ops import transform as sh_transform

REPO = W.REPO; MAP = W.MAP
PERIODEN = ['mp', 'lp', 'meso', 'neo', 'onb']            # bit 0..4, zelfde id's als data/classificatie.json
MATERIAAL = ['vuursteen', 'steen', 'aardewerk', 'overig']  # bit 0..3
TYPEN = ['afslag', 'kling', 'kern', 'schrabber', 'schaaf', 'spits', 'trapezium', 'steker', 'microliet', 'vuistbijl', 'bijl', 'vuursteen-alg', 'steen-alg', 'aardewerk']  # bit 4.. (na de 4 materiaalbits)


def soort(a):
    m = a['matcode']
    if m == 'SVU': return 0, W.CODE.get(a['algcode'], 'vuursteen-alg')
    if m == 'KER': return 2, 'aardewerk'
    if m.startswith('S'): return 1, 'steen-alg'
    return 3, None


def main():
    wgs = Transformer.from_crs('EPSG:28992', 'EPSG:4326', always_xy=True).transform
    naar_rd = Transformer.from_crs('EPSG:4326', 'EPSG:28992', always_xy=True).transform
    ruw = {}
    for fn, pre in (('ruw-archis1.jsonl', 'A1-'), ('ruw-archis2.jsonl', 'A2-')):
        for l in open(os.path.join(MAP, fn), encoding='utf-8'):
            r = json.loads(l); ruw[pre + r['id']] = r
    rijen = []
    for t in csv.DictReader(open(os.path.join(MAP, 'meldingen.csv'), encoding='utf-8')):
        k = t['meldingnummer']
        if k[:3] not in ('A1-', 'A2-') or not t['klasse']: continue       # rapportregels en uitgesloten hokpunten niet
        r = ruw[k]
        if k[:3] == 'A1-' and r.get('precisie') == '0': continue           # alleen het kilometerhok bekend
        rijen.append((k, r))
    # gebieden met een vlak (RD) voor "ligt in gebied"
    geb = json.load(open(os.path.join(REPO, 'data', 'gebieden.geojson'), encoding='utf-8'))['features']
    vl = [(f['properties']['id'], sh_transform(naar_rd, shape(f['geometry']))) for f in geb if f.get('geometry') and f['geometry']['type'] in ('Polygon', 'MultiPolygon')]
    boom = STRtree([g for _, g in vl])
    pt_tekst, pt_idx, combo, combo_idx, uit = {}, {}, [], {}, []
    n_gebied = 0
    for k, r in rijen:
        lon, lat = wgs(r['x'], r['y'])
        per = 0; pairs = []; mat = 0; typ = 0
        for a in r['art']:
            if W.familie(a['begin']):
                pr, _ = W.periode_van(a['begin'], a['eind'])
                per |= 1 << PERIODEN.index(pr)
                tx = W.periodetekst(a['begin'], a['eind'])
                if tx not in pt_idx: pt_idx[tx] = len(pt_tekst); pt_tekst[tx] = tx
                if pt_idx[tx] not in pairs: pairs.append(pt_idx[tx])
            mb, tp = soort(a)
            mat |= 1 << mb
            if tp: typ |= 1 << (4 + TYPEN.index(tp))
        if not per: per = 1 << PERIODEN.index('onb')                      # vuursteen zonder datering
        pk = '|'.join(map(str, sorted(pairs)))
        if pk not in combo_idx: combo_idx[pk] = len(combo); combo.append(pk)
        p = Point(r['x'], r['y']); gid = -1
        for i in boom.query(p, predicate='intersects'):
            gid = int(vl[int(i)][0][3:]); n_gebied += 1; break
        uit.append((round(lat * 1e5), round(lon * 1e5), int(k[3:]), 1 if k[:3] == 'A2-' else 0, per, combo_idx[pk], mat | typ, gid))
    uit.sort()
    d = lambda i: [x[i] - (uit[j - 1][i] if j else 0) for j, x in enumerate(uit)]
    doc = {'versie': 1, 'n': len(uit), 'perioden': PERIODEN, 'typen': TYPEN, 'periodetekst': list(pt_tekst), 'combinaties': combo,
           'bron': {'A1': {'naam': 'Archis - versie 1 (stand 1 juni 2002)', 'maker': 'Brandt, R.W. & Wiemer, R.', 'doi': W.A1_DOI, 'licentie': 'CC BY-SA 4.0'},
                    'A2': {'naam': 'Archis - versie 2 (2002-2015)', 'maker': 'Rijksdienst voor het Cultureel Erfgoed', 'doi': W.A2_DOI, 'licentie': 'CC0 1.0'}},
           'lat': d(0), 'lon': d(1), 'nr': d(2), 'b': ''.join(str(x[3]) for x in uit), 'p': [x[4] for x in uit], 'c': [x[5] for x in uit], 's': [x[6] for x in uit], 'g': [x[7] for x in uit]}
    with open(os.path.join(REPO, 'data', 'archis-steentijd.json'), 'w', encoding='utf-8') as f: json.dump(doc, f, separators=(',', ':'), ensure_ascii=False)
    print(len(uit), 'meldingen (', sum(x[3] == 0 for x in uit), 'ARCHIS 1,', sum(x[3] == 1 for x in uit), 'ARCHIS 2 ),', n_gebied, 'in een gebied;', len(combo), 'periodecombinaties')


if __name__ == '__main__': main()
