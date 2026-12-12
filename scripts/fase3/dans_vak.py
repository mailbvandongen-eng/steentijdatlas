"""Zoek DANS-datasets (Data Station Archeologie) met een RD-coordinaat in een vak rond een gebiedsvlak.

DANS-datasets hebben een RD-punt (dansSpatialPointX/Y). Dit script zoekt per gebied de datasets waarvan dat punt
in het vlak + marge ligt (standaard 250 m). Uitvoer: werk/dans/near.json (voor dans_pdf_tekst.py).

  python3 scripts/fase3/dans_vak.py                       # alle open gebieden uit docs/wachtrij-actief-stuifzand.json
  python3 scripts/fase3/dans_vak.py --gebieden GB-0122 GB-0126 --marge 250
  python3 scripts/fase3/dans_vak.py --wachtrij docs/wachtrij-zandzichtbaar.json --status open
"""
import argparse, json, os, sys, urllib.parse, urllib.request, warnings
warnings.filterwarnings('ignore')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gezamenlijk as G


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--gebieden', nargs='*'); ap.add_argument('--wachtrij', default='docs/wachtrij-actief-stuifzand.json')
    ap.add_argument('--status', default='open'); ap.add_argument('--marge', type=int, default=250)
    a = ap.parse_args()
    ids = set(a.gebieden) if a.gebieden else G.wachtrij_ids(a.wachtrij, a.status)
    out = {}
    for i, (naam, vlak) in sorted(G.vlakken_rd(ids).items()):
        b = vlak.buffer(a.marge).bounds
        q = f'dansSpatialPointX:[{int(b[0])} TO {int(b[2])}] AND dansSpatialPointY:[{int(b[1])} TO {int(b[3])}]'
        u = 'https://archaeology.datastations.nl/api/search?' + urllib.parse.urlencode({'q': q, 'type': 'dataset', 'per_page': 100})
        d = json.load(urllib.request.urlopen(u, timeout=60))['data']
        out[i] = {'naam': naam, 'n': d['total_count'], 'items': [(x['name'], x['global_id'], (x.get('published_at') or '')[:4]) for x in d['items']]}
        print(i, naam, d['total_count'])
    os.makedirs(G.DANS, exist_ok=True)
    json.dump(out, open(os.path.join(G.DANS, 'near.json'), 'w'), ensure_ascii=False)


if __name__ == '__main__':
    main()
