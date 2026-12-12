"""Welke objecten uit een met drenthe_amk_haal.py opgehaalde laag liggen binnen een afstand van de gebiedsvlakken?

  python3 scripts/fase3/amk_nabij.py werk/dans/dr_GBI_WELZ_CULTHIS_AMK_2014_V.json 100 [--wachtrij docs/wachtrij-actief-stuifzand.json --status open]
Het bestand moet RD-coordinaten hebben (zoals drenthe_amk_haal.py ze schrijft).
"""
import argparse, json, os, sys, warnings
warnings.filterwarnings('ignore')
from shapely.geometry import shape
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gezamenlijk as G


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('bestand'); ap.add_argument('afstand', type=float)
    ap.add_argument('--wachtrij', default='docs/wachtrij-actief-stuifzand.json'); ap.add_argument('--status', default='open')
    a = ap.parse_args()
    P = G.vlakken_rd(G.wachtrij_ids(a.wachtrij, a.status))
    for ft in json.load(open(a.bestand))['features']:
        if not ft.get('geometry'): continue
        s = shape(ft['geometry'])
        for i, (n, p) in P.items():
            d = p.distance(s)
            if d <= a.afstand: print(i, n, round(d), {k: v for k, v in ft['properties'].items() if k not in ('PREVIEW', 'EXTRA_TOELICHTING', 'TOELICHTING')})


if __name__ == '__main__':
    main()
