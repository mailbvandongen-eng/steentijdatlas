"""Rijksmonumenten en andere beschermde terreinen (RCE, PDOK) binnen een afstand van de gebiedsvlakken.

Bron: PDOK OGC API beschermde-gebieden-cultuurhistorie (rce_inspire_points en rce_inspire_polygons). Uitvoer: werk/dans/rce.json.
Alleen wat de bron zegt; of een monument steentijd is, moet uit de omschrijving blijken.

  python3 scripts/fase3/rce_nabij.py [--afstand 100] [--gebieden GB-0122 ...] [--wachtrij docs/wachtrij-actief-stuifzand.json --status open]
"""
import argparse, json, os, sys, urllib.request, warnings
warnings.filterwarnings('ignore')
from shapely.geometry import shape
from shapely.ops import transform
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gezamenlijk as G


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--gebieden', nargs='*'); ap.add_argument('--wachtrij', default='docs/wachtrij-actief-stuifzand.json')
    ap.add_argument('--status', default='open'); ap.add_argument('--afstand', type=int, default=100)
    a = ap.parse_args()
    ids = set(a.gebieden) if a.gebieden else G.wachtrij_ids(a.wachtrij, a.status)
    res = {}
    for i, (naam, p) in sorted(G.vlakken_rd(ids).items()):
        wg = transform(G.NAAR_WGS, p.buffer(a.afstand + 200)).bounds
        treffers = []
        for col in ('rce_inspire_points', 'rce_inspire_polygons'):
            u = f'https://api.pdok.nl/rce/beschermde-gebieden-cultuurhistorie/ogc/v1/collections/{col}/items?f=json&limit=200&bbox={wg[0]},{wg[1]},{wg[2]},{wg[3]}'
            try: d = json.load(urllib.request.urlopen(u, timeout=60))
            except Exception as e: print(i, 'fout', e); continue
            for ft in d['features']:
                dist = p.distance(transform(G.NAAR_RD, shape(ft['geometry'])))
                if dist <= a.afstand:
                    treffers.append((round(dist), ft['properties']['ci_citation'], ft['properties'].get('text'), ft['properties'].get('siteprotectionclassification', '')[-60:]))
        if treffers: res[i] = treffers; print(i, naam, treffers)
    os.makedirs(G.DANS, exist_ok=True)
    json.dump(res, open(os.path.join(G.DANS, 'rce.json'), 'w'), ensure_ascii=False)


if __name__ == '__main__':
    main()
