"""Download een volledige PDOK OGC API Features-collectie naar GeoJSON (met paginering)."""
import json, sys, time, urllib.request
base, out = sys.argv[1], sys.argv[2]
url = base + ('&' if '?' in base else '?') + 'f=json&limit=1000'
feats = []
while url:
    for poging in range(5):
        try:
            with urllib.request.urlopen(url, timeout=120) as r: d = json.load(r); break
        except Exception as e:
            print('opnieuw', e, file=sys.stderr); time.sleep(5 * (poging + 1))
    else: raise SystemExit('mislukt: ' + url)
    feats += d.get('features', [])
    url = next((l['href'] for l in d.get('links', []) if l.get('rel') == 'next'), None)
    print(len(feats), file=sys.stderr, end='\r')
json.dump({'type': 'FeatureCollection', 'features': feats}, open(out, 'w'))
print(out, len(feats))
