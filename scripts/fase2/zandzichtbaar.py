"""Welke niet-categorie-1-gebieden hebben zichtbaar open zand op de topografische kaart?

Herhaalbaar. Alleen analyse; schrijft niets naar data/, js/, docs/ of git.
Bron zand: TOP10NL terrein_vlak (PDOK OGC API, typelandgebruik = "zand"), per gebied via bbox opgehaald en gecachet.
Uitsluiting: GMK-kustlandvormen (zoals bouw_hgn1900.py: genese 7 marien, L53, H52, B59, M92) en afgravingen/groeven
(N94 laagte door afgraving, N91 groeve: zandwinningsplassen en -putten).
Meldingen: werk/meldingen/meldingen.csv (klasse gevuld), binnen het vlak of <= 100 m (zoals meldingen.py snijd).

Draaien (vanuit de hoofdmap van de app; uitvoer in werk/zandzichtbaar/, niet in git):
  python3 -I scripts/fase2/zandzichtbaar.py haal [--tijd 500]   # TOP10NL-zand ophalen (hervat)
  python3 -I scripts/fase2/zandzichtbaar.py reken               # snijden, uitsluiten, meldingen, resultaat.csv
  python3 -I scripts/fase2/zandzichtbaar.py wachtrij            # docs/wachtrij-zandzichtbaar.json (nieuwe gebieden: open; bestaande status blijft)
Beschrijving, bronnen en licenties: docs/FASE2.md.
"""
import csv, json, os, sqlite3, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pyproj import Transformer
from shapely import wkb
from shapely.geometry import shape, Point
from shapely.ops import transform, unary_union
from shapely.prepared import prep
from shapely.strtree import STRtree

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
MAP = os.path.join(REPO, 'werk', 'zandzichtbaar')
CACHE = os.path.join(MAP, 'cache')
GMK = '/root/gisdata/steentijd/gmk/bro-geomorfologischekaart.gpkg'
API = 'https://api.pdok.nl/brt/top10nl/ogc/v1/collections/terrein_vlak/items'
DREMPEL_HA = 0.5
AFSTAND = 100
KUST = ('L53', 'H52', 'B59', 'M92')
AFGRAVING = ('N94', 'N91')
tr = Transformer.from_crs('EPSG:4326', 'EPSG:28992', always_xy=True).transform


def gebieden():
    d = json.load(open(os.path.join(REPO, 'data', 'gebieden.geojson'), encoding='utf-8'))
    return [f for f in d['features'] if f['properties'].get('categorie') != 'cat1' and f.get('geometry')]


def haal_een(f):
    gid = f['properties']['id']
    fn = os.path.join(CACHE, gid + '.json')
    if os.path.exists(fn): return gid, 'cache'
    g = shape(f['geometry']); b = g.bounds
    url = f'{API}?f=json&limit=1000&bbox={b[0]:.6f},{b[1]:.6f},{b[2]:.6f},{b[3]:.6f}'
    zand, n, jaren = [], 0, {}
    while url:
        for p in range(5):
            try:
                with urllib.request.urlopen(url, timeout=120) as r: d = json.load(r); break
            except Exception:
                time.sleep(3 * (p + 1))
        else:
            return gid, 'mislukt'
        for x in d.get('features', []):
            n += 1
            if x['properties'].get('typelandgebruik') == 'zand':
                zand.append({'type': 'Feature', 'geometry': x['geometry'],
                             'properties': {'lokaal_id': x['properties'].get('lokaal_id'), 'bronactualiteit': x['properties'].get('bronactualiteit')}})
        url = next((l['href'] for l in d.get('links', []) if l.get('rel') == 'next'), None)
    json.dump({'n_terrein': n, 'zand': zand}, open(fn, 'w'))
    return gid, 'nieuw'


def haal(tijd):
    os.makedirs(CACHE, exist_ok=True)
    t0 = time.time(); fs = gebieden(); klaar = 0; mis = 0
    todo = [f for f in fs if not os.path.exists(os.path.join(CACHE, f['properties']['id'] + '.json'))]
    print(len(fs), 'gebieden,', len(todo), 'nog op te halen')
    with ThreadPoolExecutor(4) as ex:
        for i in range(0, len(todo), 8):
            if time.time() - t0 > tijd: break
            for gid, s in ex.map(haal_een, todo[i:i + 8]):
                if s == 'mislukt': mis += 1
                else: klaar += 1
    print('opgehaald', klaar, 'mislukt', mis, 'rest', len(todo) - klaar)


def gmk_maskers():
    c = sqlite3.connect(GMK)
    kust, afg = [], []
    q = 'select landform_subgroup_code, genese_code, geom from geomorphological_area where genese_code=? or landform_subgroup_code in (%s)' % ','.join('?' * (len(KUST) + len(AFGRAVING)))
    for code, gen, blob in c.execute(q, ('7',) + KUST + AFGRAVING):
        env = {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}[(blob[3] >> 1) & 7]
        g = wkb.loads(bytes(blob[8 + env:]))
        (afg if code in AFGRAVING else kust).append(g)
    return unary_union(kust), unary_union(afg)


def reken():
    kust, afg = gmk_maskers(); pk, pa = prep(kust), prep(afg)
    fs = gebieden()
    # meldingen
    mel = []
    for r in csv.DictReader(open(os.path.join(REPO, 'werk', 'meldingen', 'meldingen.csv'), encoding='utf-8')):
        if not r['klasse']: continue
        if r['meldingnummer'].startswith('A1-'):   # ARCHIS 1: precisie 0 = alleen kilometerhok, telt niet
            dl = r['citaat'].split('|')
            if len(dl) > 5 and dl[5] == '0': continue
        mel.append((r['meldingnummer'], float(r['rd_x']), float(r['rd_y']), r['klasse']))
    pts = [Point(x, y) for _, x, y, _ in mel]
    boom = STRtree(pts)
    uit, ontbreekt = [], 0
    for f in fs:
        p = f['properties']; fn = os.path.join(CACHE, p['id'] + '.json')
        if not os.path.exists(fn): ontbreekt += 1; continue
        c = json.load(open(fn))
        geb = transform(tr, shape(f['geometry'])).buffer(0)
        zand = [transform(tr, shape(z['geometry'])).buffer(0) for z in c['zand']]
        zand = [z for z in zand if z.intersects(geb)]
        ha_top = unary_union([z.intersection(geb) for z in zand]).area / 1e4 if zand else 0.0
        if zand:
            u = unary_union([z.intersection(geb) for z in zand])
            ha_kust = u.intersection(kust).area / 1e4 if pk.intersects(u) else 0.0
            u2 = u.difference(kust) if ha_kust else u
            ha_afg = u2.intersection(afg).area / 1e4 if pa.intersects(u2) else 0.0
            u3 = u2.difference(afg) if ha_afg else u2
            ha_zicht = u3.area / 1e4
        else:
            ha_kust = ha_afg = ha_zicht = 0.0
        n_st = n_vu = 0; nrs = []
        cand = boom.query(geb.buffer(AFSTAND))
        for i in cand:
            if geb.distance(pts[i]) <= AFSTAND:
                if mel[i][3] == 'steentijd': n_st += 1
                else: n_vu += 1
                nrs.append(mel[i][0])
        uit.append({'id': p['id'], 'naam': p['naam'], 'categorie': p['categorie'], 'oppervlakte_ha': float(p.get('oppervlakte_ha') or geb.area / 1e4),
                    'ha_zand_top10': ha_top, 'ha_kust': ha_kust, 'ha_afgraving': ha_afg, 'ha_zichtbaar_zand': ha_zicht,
                    'n_steentijd': n_st, 'n_vuursteen_ongedateerd': n_vu,
                    'n_totaal': n_st + n_vu, 'zand_features': len(zand), 'meldingen': ' '.join(nrs[:50])})
    kol = ['gebied_id', 'naam', 'categorie', 'ha_zichtbaar_zand', 'aantal_steentijdmeldingen', 'aantal_vuursteen_ongedateerd',
           'oppervlakte_gebied_ha', 'ha_zand_top10_ruw', 'ha_kust_uitgesloten', 'ha_afgraving_uitgesloten', 'meldingnummers_max50']
    with open(os.path.join(MAP, 'resultaat_alle.csv'), 'w', newline='', encoding='utf-8') as fh:
        w = csv.writer(fh); w.writerow(kol)
        for u in sorted(uit, key=lambda u: u['id']):
            w.writerow([u['id'], u['naam'], u['categorie'], round(u['ha_zichtbaar_zand'], 2), u['n_steentijd'], u['n_vuursteen_ongedateerd'],
                        round(u['oppervlakte_ha'], 1), round(u['ha_zand_top10'], 2), round(u['ha_kust'], 2), round(u['ha_afgraving'], 2), u['meldingnummers'] if 'meldingnummers' in u else u['meldingen']])
    sel = [u for u in uit if u['ha_zichtbaar_zand'] >= DREMPEL_HA]
    sel.sort(key=lambda u: (-u['n_steentijd'], -u['ha_zichtbaar_zand']))
    with open(os.path.join(MAP, 'resultaat.csv'), 'w', newline='', encoding='utf-8') as fh:
        w = csv.writer(fh); w.writerow(['gebied_id', 'naam', 'categorie', 'ha_zichtbaar_zand', 'aantal_steentijdmeldingen', 'aantal_vuursteen_ongedateerd'])
        for u in sel:
            w.writerow([u['id'], u['naam'], u['categorie'], round(u['ha_zichtbaar_zand'], 2), u['n_steentijd'], u['n_vuursteen_ongedateerd']])
    print('gebieden verwerkt', len(uit), 'zonder cache', ontbreekt, 'met zand >=', DREMPEL_HA, 'ha:', len(sel))


def wachtrij():
    """Zet alle gebieden uit resultaat.csv in docs/wachtrij-zandzichtbaar.json; status en notitie van bestaande regels blijven."""
    fn = os.path.join(REPO, 'docs', 'wachtrij-zandzichtbaar.json')
    oud = {}
    if os.path.exists(fn):
        w = json.load(open(fn, encoding='utf-8')); oud = {g['id']: g for g in w['gebieden']}
    geb = {f['properties']['id']: f['properties'] for f in json.load(open(os.path.join(REPO, 'data', 'gebieden.geojson'), encoding='utf-8'))['features']}
    lijst = []
    for r in csv.DictReader(open(os.path.join(MAP, 'resultaat.csv'), encoding='utf-8')):
        o = oud.get(r['gebied_id'], {})
        lijst.append({'id': r['gebied_id'], 'naam': r['naam'], 'categorie': r['categorie'], 'gemeente': geb[r['gebied_id']].get('gemeente'),
                      'ha_zichtbaar_zand': float(r['ha_zichtbaar_zand']), 'steentijdmeldingen': int(r['aantal_steentijdmeldingen']),
                      'status': o.get('status', 'open'), **({'datum': o['datum']} if o.get('datum') else {}), **({'notitie': o['notitie']} if o.get('notitie') else {})})
    toel = (f'Wachtrij zichtbaar zand (Bob, 12-12-2026): niet-actieve gebieden met minstens {DREMPEL_HA} ha open zand volgens TOP10NL. '
            'Statussen: uitgewerkt, open. Gebieden zonder ARCHIS-melding (steentijd) kunnen later met de DANS-RD-zoekroute (scripts/fase3/dans_vak.py) worden bekeken. '
            'Opnieuw aanmaken: python3 -I scripts/fase2/zandzichtbaar.py wachtrij.')
    json.dump({'toelichting': toel, 'bijgewerkt': time.strftime('%Y-%m-%d'), 'gebieden': lijst}, open(fn, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(len(lijst), 'gebieden in', fn)


if __name__ == '__main__':
    a = sys.argv[1:]
    if a and a[0] == 'haal': haal(float(a[a.index('--tijd') + 1]) if '--tijd' in a else 500)
    elif a and a[0] == 'reken': reken()
    elif a and a[0] == 'wachtrij': wachtrij()
    else: print(__doc__)
