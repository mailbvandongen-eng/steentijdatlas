"""Voorselectie voor de DANS-verdiepingswachtrij: goedkoop, zonder rapporten te lezen.

Per open gebied in docs/wachtrij-dans-verdieping.json: zoek DANS-datasets (Data Station Archeologie) met een RD-punt in de
bounding box van vlak + 100 m (zoals dans_vak.py), haal de metadata op (RD-punt, titel, trefwoorden), reken de afstand van het
punt tot het vlak en tel de datasets binnen het vlak of op <= 100 m (`dans_binnen_100m`). Tel daarvan hoeveel een opgraving,
proefsleuven of veldkartering zijn op basis van titel en trefwoorden (`dans_opgraving`). Gebieden met 0 datasets: status
"DANS-voorselectie <datum>: geen rapporten binnen 100 m" in de notitie (status blijft open? nee: zie --schrijf).

  python3 scripts/fase3/dans_voorselectie.py            # toont de uitkomst
  python3 scripts/fase3/dans_voorselectie.py --schrijf  # schrijft de velden in de wachtrij
Tussenbestand: werk/dans/voorselectie.json (niet in git).
"""
import argparse, json, os, re, subprocess, sys, urllib.parse, urllib.request, warnings
from concurrent.futures import ThreadPoolExecutor
from shapely.geometry import Point
warnings.filterwarnings('ignore')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gezamenlijk as G

API = 'https://archaeology.datastations.nl/api/'
WACHT = 'docs/wachtrij-dans-verdieping.json'
# opgraving, proefsleuven of veldkartering: titel of trefwoord (kleine letters)
OPGRAVING = re.compile(r'opgraving|opgraven|proefsleuf|proefsleuven|proefput|proefputten|veldkartering|oppervlaktekartering|'
                       r'kartering|archeologische begeleiding|begeleiding|archeologisch(e)? onderzoek.*sleuf|vlakdekkend|waarneming')
STERK = re.compile(r'opgraving (is |werd |zijn )?(uitgevoerd|verricht)|opgraving, variant|heeft .{0,60} een opgraving|proefsleuvenonderzoek (is |werd )?(uitgevoerd|verricht)|proefsleuven (zijn|werden) aangelegd|veldkartering|oppervlaktekartering')


def haal(url):
    return json.load(urllib.request.urlopen(url, timeout=60))


_LABELS = {}


def label(uri):
    """Leesbaar ABR-label van een term (titel van de PoolParty-pagina van de RCE)."""
    if uri not in _LABELS:
        try:
            t = subprocess.run(['curl', '-sL', '--max-time', '30', uri], capture_output=True, text=True).stdout   # urllib krijgt hier een lege pagina
            m = re.search(r'<title>(.*?) - PoolParty', t, re.S)
            _LABELS[uri] = m.group(1).strip() if m else ''
        except Exception:
            _LABELS[uri] = ''
    return _LABELS[uri]


def meta(gid):
    d = haal(API + 'datasets/:persistentId/?persistentId=' + urllib.parse.quote(gid))['data']['latestVersion']
    titel, kw, x, y, besch = '', [], None, None, ''
    abr = []
    for b in d['metadataBlocks'].values():
        for f in b['fields']:
            if f['typeName'] == 'title': titel = f['value']
            elif f['typeName'] == 'dsDescription': besch = ' '.join(re.sub(r'<[^>]+>', ' ', v['dsDescriptionValue']['value']) for v in f['value'])
            elif f['typeName'] == 'keyword': kw = [k['keywordValue']['value'] for k in f['value']]
            elif f['typeName'] in ('dansAbrRapportType', 'dansAbrVerwervingswijze'): abr += [label(u) for u in f['value']]
            elif f['typeName'] == 'dansSpatialPoint' and f['value']:
                p = f['value'][0]; x = float(p['dansSpatialPointX']['value']); y = float(p['dansSpatialPointY']['value'])
    return titel, kw + [a for a in abr if a], x, y, besch


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--schrijf', action='store_true'); ap.add_argument('--datum', default='2026-12-13')
    a = ap.parse_args()
    w = json.load(open(os.path.join(G.REPO, WACHT), encoding='utf-8'))
    open_ = {g['id']: g for g in w['gebieden'] if g['status'] == 'open'}
    uit = {}
    cache = {}
    for i, (naam, vlak) in sorted(G.vlakken_rd(set(open_)).items()):
        b = vlak.buffer(100).bounds
        q = f'dansSpatialPointX:[{int(b[0])} TO {int(b[2])}] AND dansSpatialPointY:[{int(b[1])} TO {int(b[3])}]'
        d = haal(API + 'search?' + urllib.parse.urlencode({'q': q, 'type': 'dataset', 'per_page': 100}))['data']
        gids = [x['global_id'] for x in d['items']]
        for g in gids:
            if g not in cache: cache[g] = None
        uit[i] = (naam, vlak, gids, d['total_count'])
    with ThreadPoolExecutor(6) as ex:
        for g, m in zip(list(cache), ex.map(meta, list(cache))): cache[g] = m
    res = {}
    for i, (naam, vlak, gids, tot) in uit.items():
        items = []
        for g in gids:
            titel, kw, x, y, besch = cache[g]
            if x is None: continue
            afst = vlak.distance(Point(x, y))
            if afst > 100: continue
            tekst = (titel + ' ' + ' '.join(kw)).lower()
            # sterke woorden in de beschrijving tellen ook (titels en trefwoorden zeggen vaak alleen 'vindplaats 9-5')
            bs = STERK.search(besch.lower())
            items.append({'doi': g, 'titel': titel, 'trefwoorden': kw, 'afstand_m': round(afst), 'opgraving': bool(OPGRAVING.search(tekst) or bs),
                          'opgraving_bron': 'titel/trefwoord' if OPGRAVING.search(tekst) else ('beschrijving: ' + bs.group(0) if bs else None)})
        res[i] = {'naam': naam, 'totaal_in_vak': tot, 'binnen_100m': len(items), 'opgraving': sum(x['opgraving'] for x in items), 'items': items}
        print(i, naam, 'vak', tot, 'binnen100', len(items), 'opgraving', res[i]['opgraving'])
    os.makedirs(G.DANS, exist_ok=True)
    json.dump(res, open(os.path.join(G.DANS, 'voorselectie.json'), 'w'), ensure_ascii=False, indent=1)
    if a.schrijf:
        for g in w['gebieden']:
            r = res.get(g['id'])
            if not r: continue
            g['dans_binnen_100m'], g['dans_opgraving'] = r['binnen_100m'], r['opgraving']
            if r['binnen_100m'] == 0:
                g['notitie'] = f'DANS-voorselectie {a.datum}: geen rapporten binnen 100 m'
        # open gebieden: eerst dans_opgraving, dan dans_binnen_100m (aflopend); de rest blijft
        op = sorted([g for g in w['gebieden'] if g['status'] == 'open'], key=lambda g: (-g.get('dans_opgraving', 0), -g.get('dans_binnen_100m', 0)))
        rest = [g for g in w['gebieden'] if g['status'] != 'open']
        w['gebieden'] = op + rest
        json.dump(w, open(os.path.join(G.REPO, WACHT), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main()
