"""Fase 3: zet bij gebieden die doorzocht zijn zonder resultaat een open vraag in de atlas.

Leest docs/wachtrij-actief-stuifzand.json (status 'doorzocht-niets'). Herhaalbaar: een gebied krijgt de vraag maar één keer.
Geen vondsten in openbare bronnen betekent: nog niet onderzocht of niet gepubliceerd, niet: er is niets.
"""
import json, os
REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
W = json.load(open(os.path.join(REPO, 'docs', 'wachtrij-actief-stuifzand.json'), encoding='utf-8'))
p = os.path.join(REPO, 'data', 'gebieden.geojson')
geb = json.load(open(p, encoding='utf-8'))
op = {f['properties']['id']: f['properties'] for f in geb['features']}
n = 0
for r in W['gebieden']:
    if r['status'] != 'doorzocht-niets': continue
    vraag = f"Geen steentijdvondsten gevonden in openbare bronnen (doorzocht {r['datum'][8:10]}-{r['datum'][5:7]}-{r['datum'][:4]})."
    vr = op[r['id']].setdefault('open_vragen', [])
    if not any(v.startswith('Geen steentijdvondsten gevonden in openbare bronnen') for v in vr):
        vr.append(vraag); n += 1
    sv = op[r['id']].get('samenvatting') or ''
    op[r['id']]['samenvatting'] = sv.replace('Archeologie is hier nog niet onderzocht voor de atlas.',
                                             'Voor de atlas is in openbare bronnen gezocht naar steentijdvondsten; er is niets gevonden.')
with open(p, 'w', encoding='utf-8') as f:
    f.write('{"type":"FeatureCollection","features":[\n')
    f.write(',\n'.join(json.dumps(x, ensure_ascii=False, separators=(',', ':')) for x in geb['features']))
    f.write('\n]}')
print(n, 'gebieden kregen een open vraag')
