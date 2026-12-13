"""Bepaal de DANS-verdiepingswachtrij: actieve stuifzanden (cat1) die alleen ARCHIS/AMK-bronnen hebben voor hun archeologie.
  python3 scripts/fase3/dans_verdieping_lijst.py        (maakt docs/wachtrij-dans-verdieping.json als die nog niet bestaat; anders toont hij de stand)
Volgorde: aantal vindplaatsen (ARCHIS-meldingen + AMK-terreinen), daarna oppervlakte."""
import json, os, sys
R = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
L = lambda f: json.load(open(os.path.join(R, 'data', f), encoding='utf-8'))
EIGEN = {'B-045', 'B-046', 'B-156', 'B-157', 'B-159', 'B-160', 'B-162', 'B-158', 'B-161'}
def refs(o, acc):
    if isinstance(o, dict):
        if isinstance(o.get('id'), str) and o['id'].startswith('B-'): acc.add(o['id'])
        for v in o.values(): refs(v, acc)
    elif isinstance(o, list):
        for v in o: refs(v, acc)
def kandidaten():
    g, vp, vo = L('gebieden.geojson'), L('vindplaatsen.geojson')['features'], L('vondsten.json')
    ws = {x['id']: x for x in json.load(open(os.path.join(R, 'docs', 'wachtrij-actief-stuifzand.json'), encoding='utf-8'))['gebieden']}
    vpg, vpid = {}, {}
    for f in vp:
        p = f['properties']; vpg.setdefault(p['gebied_id'], []).append(p); vpid[p['id']] = p['gebied_id']
    vog = {}
    for v in vo: vog.setdefault(vpid.get(v['vindplaats_id']), []).append(v)
    uit = []
    for f in g['features']:
        p = f['properties']
        if p['id'] not in ws or p['categorie'] != 'cat1': continue
        acc = set()
        for x in p['beweringen']:
            if x['onderwerp'] != 'landschap': refs(x, acc)
        refs(p.get('perioden'), acc)
        for v in vpg.get(p['id'], []) + vog.get(p['id'], []): refs(v, acc)
        if ws[p['id']]['status'] != 'uitgewerkt' or not acc <= EIGEN: continue
        uit.append({'id': p['id'], 'naam': p['naam'], 'gemeente': p.get('gemeente'), 'oppervlakte_ha': p.get('oppervlakte_ha'), 'vindplaatsen': len(vpg.get(p['id'], []))})
    return sorted(uit, key=lambda x: (-x['vindplaatsen'], -(x['oppervlakte_ha'] or 0)))
if __name__ == '__main__':
    pad = os.path.join(R, 'docs', 'wachtrij-dans-verdieping.json')
    k = kandidaten()
    if os.path.exists(pad):
        w = json.load(open(pad, encoding='utf-8')); print(len(w['gebieden']), 'in wachtrij;', sum(g['status'] == 'open' for g in w['gebieden']), 'open'); sys.exit()
    for x in k: x.update(status='open', datum=None, notitie=None)
    json.dump({'toelichting': 'DANS-verdiepingswachtrij (Bob 13-12-2026): actieve stuifzanden (cat1) die alleen ARCHIS/AMK-bronnen hebben. Per gebied: DANS doorzoeken op ligging (dans_vak.py) en op naam/plaats, rapporten lezen, aanvullen.py. Volgorde: aantal vindplaatsen (ARCHIS + AMK), daarna oppervlakte. Maken: scripts/fase3/dans_verdieping_lijst.py.', 'bijgewerkt': '2026-12-13', 'gebieden': k}, open(pad, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(len(k))
