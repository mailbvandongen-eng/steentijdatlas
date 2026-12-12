"""Haal een kaartlaag van de provincie Drenthe (kaartportaal, ArcGIS MapServer laag 0) op als GeoJSON-achtig bestand in RD.

  python3 scripts/fase3/drenthe_amk_haal.py GBI_OGV22_ARCHEO_DRAA_HOLTV_V     (-> werk/dans/dr_<laag>.json)
Gebruikte lagen (map GDB_actueel): GBI_OGV22_ARCHEO_DRAA_HOLTV_V, GBI_OGV22_ARCHEO_GRAFHUNEBED_V, GBI_POV2023_ARCHEOLOGIE_V,
GBI_WELZ_CULTHIS_AMK_2014_V. Daarna: amk_nabij.py. Licentie staat niet op de dienst zelf; zie de bronopmerking in de atlas.
"""
import json, os, sys, urllib.parse, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gezamenlijk as G


def main():
    if len(sys.argv) < 2: sys.exit(__doc__)
    s = sys.argv[1]; uit = []; off = 0
    while True:
        q = urllib.parse.urlencode({'where': '1=1', 'outFields': '*', 'outSR': 28992, 'f': 'json', 'resultOffset': off, 'resultRecordCount': 1000})
        d = json.load(urllib.request.urlopen(f'https://kaartportaal.drenthe.nl/server/rest/services/GDB_actueel/{s}/MapServer/0/query?' + q, timeout=120))
        f = d.get('features', [])
        for x in f:
            r = x['geometry']['rings']
            uit.append({'type': 'Feature', 'properties': x['attributes'], 'geometry': {'type': 'Polygon', 'coordinates': [r[0]] if len(r) == 1 else r}})
        if len(f) < 1000 and not d.get('exceededTransferLimit'): break
        off += len(f)
    os.makedirs(G.DANS, exist_ok=True)
    json.dump({'features': uit}, open(os.path.join(G.DANS, f'dr_{s}.json'), 'w'))
    print(s, len(uit), uit[0]['properties'] if uit else '')


if __name__ == '__main__':
    main()
