"""Archeologische rijksmonumenten (RCE) en de 'AMK-extra's' (1.31.0).

Bron: Rijksmonumentenregister van de Rijksdienst voor het Cultureel Erfgoed (RCE):
  - begrenzingen: open WFS https://data.geo.cultureelerfgoed.nl/openbaar/wfs, laag openbaar:rijksmonumentcontouren (RD),
    alleen aard_monument = 'archeologisch'; dataset 'Rijksmonumenten' op data.overheid.nl (81129-rijksmonumenten),
    licentie CC BY 4.0, de gegevens worden volgens de metadata elke nacht geactualiseerd (stand = datum van ophalen);
  - omschrijving per monument: https://monumentenregister.cultureelerfgoed.nl/monumenten/<nummer> (registeromschrijving, letterlijk).
Vergelijking met de AMK 2014 (RCE, CC BY 4.0, /root/gisdata/steentijd/amk2014.json) en met de ARCHIS-2-tabel `monumenten`
(DANS Archis versie 2, CC0 1.0) waarin per AMK-terrein het rijksmonumentnummer en de waardeklasse (BM = beschermd) staan.

  python3 scripts/fase3/rijksmonumenten.py haal        -> contouren en registeromschrijvingen in /root/gisdata/steentijd/rijksmonumenten/
  python3 scripts/fase3/rijksmonumenten.py vergelijk   -> werk/rijksmonumenten/vergelijking.csv en data/amk-extra.json
  python3 scripts/fase3/rijksmonumenten.py werkbestand -> werk/fase3/aanvullen/ en werk/fase3/ (steentijd in of <= 100 m van gebieden)

Vergelijkingsregels: zie docs/MELDINGEN.md, 'Archeologische rijksmonumenten en AMK-extra's'.
"""
import argparse, collections, csv, datetime, html, json, os, re, sys, time, urllib.parse, urllib.request, warnings
from concurrent.futures import ThreadPoolExecutor
warnings.filterwarnings('ignore')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gezamenlijk as G

REPO = G.REPO
MAP = '/root/gisdata/steentijd/rijksmonumenten'
UIT = os.path.join(REPO, 'werk', 'rijksmonumenten')
WFS = 'https://data.geo.cultureelerfgoed.nl/openbaar/wfs'
REGISTER = 'https://monumentenregister.cultureelerfgoed.nl/monumenten/'
DATASET = 'https://data.overheid.nl/dataset/81129-rijksmonumenten'
AMK = '/root/gisdata/steentijd/amk2014.json'
ARCHIS2_MNT = '/root/data/archis/archis2/monumenten.csv'
UA = {'User-Agent': 'steentijdatlas-bronnencontrole (open data, laag tempo)'}

IOU_GRENS = 0.8        # begrenzing gewijzigd als de overeenkomst (doorsnede / vereniging) kleiner is dan dit
OVERLAP_NIEUW = 0.2    # zonder nummerkoppeling: AMK-terreinen die minstens dit deel van het rijksmonument bedekken horen erbij
VERVANGEN = 0.5        # vervallen nummer: het AMK-terrein ligt voor minstens dit deel in een ander huidig rijksmonument


def lees(url):
    for p in range(4):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120).read().decode('utf-8', 'replace')
        except Exception as e:
            if p == 3: raise
            time.sleep(2 + 3 * p)


def haal_contouren():
    feats, s = [], 0
    while True:
        q = {'service': 'WFS', 'version': '2.0.0', 'request': 'GetFeature', 'typeNames': 'openbaar:rijksmonumentcontouren', 'outputFormat': 'application/json',
             'sortBy': 'ID', 'count': 1000, 'startIndex': s, 'cql_filter': "aard_monument='archeologisch'"}
        d = json.loads(lees(WFS + '?' + urllib.parse.urlencode(q)))
        feats += d['features']
        if len(d['features']) < 1000: break
        s += 1000
    q = {'service': 'WFS', 'version': '2.0.0', 'request': 'GetFeature', 'typeNames': 'openbaar:rijksmonumentpunten', 'outputFormat': 'application/json',
         'cql_filter': "aard_monument='archeologisch'", 'propertyName': 'rijksmonument_nummer,juridische_status'}
    pt = json.loads(lees(WFS + '?' + urllib.parse.urlencode(q)))['features']
    os.makedirs(MAP, exist_ok=True)
    json.dump({'bron': WFS, 'laag': 'openbaar:rijksmonumentcontouren', 'opgehaald': str(datetime.date.today()), 'features': feats,
               'punten': [f['properties'] for f in pt]}, open(os.path.join(MAP, 'contouren.json'), 'w'))
    print(len(feats), 'archeologische rijksmonumenten met begrenzing;', len(pt), 'met een punt')
    return feats


def parse_register(t):
    def dd(naam):
        m = re.search(r'<dt[^>]*>\s*' + naam + r'\s*</dt>\s*<dd[^>]*>(.*?)</dd>', t, re.S)
        return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', m.group(1)))).strip() if m else None
    om = re.search(r'<h3>\s*Omschrijving\s*</h3>(.*?)(?:<h2|<h3|\n</div>\s*\n</div>\s*\n\s*</div>)', t, re.S)
    ti = re.search(r'<title>(.*?)\s*\|', t, re.S)
    return {'titel': html.unescape(ti.group(1)).strip() if ti else None, 'omschrijving': re.sub(r'[ \t]+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', re.sub(r'</p>|<br\s*/?>', '\n', om.group(1))))).strip() if om else None, 'inschrijving': dd('Inschrijving register'), 'monumentnummer': dd('Monumentnummer')}


def haal_register(nrs):
    fn = os.path.join(MAP, 'register.json')
    ruw = json.load(open(fn)) if os.path.exists(fn) else {}
    todo = [n for n in nrs if str(n) not in ruw or not ruw[str(n)].get('omschrijving')]
    print('register:', len(todo), 'te halen van', len(nrs))
    def een(n):
        try:
            time.sleep(0.15)
            return n, parse_register(lees(REGISTER + str(n)))
        except Exception as e:
            return n, {'fout': str(e)[:100]}
    t0 = time.time()
    with ThreadPoolExecutor(4) as ex:
        for k, (n, r) in enumerate(ex.map(een, todo)):
            ruw[str(n)] = r
            if k % 200 == 199:
                json.dump(ruw, open(fn, 'w'), ensure_ascii=False); print(k + 1, int(time.time() - t0), 's', flush=True)
            if time.time() - t0 > 540: print('tijd op, hervat met dezelfde opdracht'); break
    json.dump(ruw, open(fn, 'w'), ensure_ascii=False)
    print('klaar:', sum(1 for v in ruw.values() if v.get('omschrijving')), 'met omschrijving;', sum(1 for v in ruw.values() if v.get('fout')), 'fouten')



# ------------------------------------------------------------------ vergelijken met de AMK 2014
CATEGORIEEN = [
    ('nieuw', 'Nieuw na 2014', 'Archeologisch rijksmonument dat in de AMK 2014 niet als terrein bestond.'),
    ('bescherming', 'Bescherming gewijzigd', 'Op deze plek lag in de AMK 2014 een terrein zonder rijksbescherming; nu is het rijksmonument (of voorbeschermd).'),
    ('begrenzing', 'Begrenzing gewijzigd', 'Zelfde rijksmonument, maar de begrenzing wijkt sterk af van het AMK-terrein van 2014.'),
    ('vervallen', 'Vervallen', 'Was in 2014/2015 beschermd rijksmonument; het nummer staat niet meer in het register.'),
]


def nl_ha(m2):
    return (f'{m2 / 1e4:.1f}'.replace('.', ',') + ' ha') if m2 >= 1000 else (f'{round(m2):,}'.replace(',', '.') + ' m²')


def opschonen(t):
    return '\n'.join(re.sub(r'[ \t]+', ' ', r).strip() for r in (t or '').split('\n') if r.strip())


def laad():
    from shapely.geometry import shape
    c = json.load(open(os.path.join(MAP, 'contouren.json')))
    reg = json.load(open(os.path.join(MAP, 'register.json')))
    amk = {f['properties']['monumentnummer']: f for f in json.load(open(AMK))['features']}
    csv.field_size_limit(10 ** 9)
    link, waarde = collections.defaultdict(list), {}
    for x in csv.DictReader(open(ARCHIS2_MNT, encoding='utf-8', errors='replace')):
        waarde[int(x['nr'])] = x['archeologische_waarde']
        if x['rijksmonumentennr']: link[int(x['rijksmonumentennr'])].append(int(x['nr']))
    return c, reg, amk, link, waarde


def vergelijk():
    from shapely.geometry import shape, mapping
    from shapely.ops import unary_union, transform
    from shapely.strtree import STRtree
    c, reg, amk, link, waarde = laad()
    C = {f['properties']['rijksmonument_nummer']: f for f in c['features']}
    punten = {p['rijksmonument_nummer']: p for p in c['punten']}
    Cg = {n: shape(f['geometry']).buffer(0) for n, f in C.items()}
    Ag = {n: shape(f['geometry']).buffer(0) for n, f in amk.items()}
    ak = list(Ag); boom_a = STRtree([Ag[k] for k in ak])
    ck = list(Cg); boom_c = STRtree([Cg[k] for k in ck])
    in_register = set(C) | set(punten)
    gekoppeld = {n: [a for a in l if a in Ag] for n, l in link.items()}
    # vervallen nummers: gekoppeld in ARCHIS 2, niet meer in het register
    weg = {n: l for n, l in gekoppeld.items() if n not in in_register}
    vervangen = collections.defaultdict(list)   # huidig nummer -> [(oud nummer, AMK-nrs)] als het terrein grotendeels in een ander huidig monument ligt
    vervallen = {}
    for n, l in weg.items():
        u = unary_union([Ag[a] for a in l])
        best = max(((ck[k], Cg[ck[k]].intersection(u).area / u.area) for k in boom_c.query(u)), key=lambda x: x[1], default=(None, 0))
        if best[1] >= VERVANGEN: vervangen[best[0]].append((n, l))
        else: vervallen[n] = l
    uit, rijen, koppeling = [], [], {}
    for n in sorted(C):
        g = Cg[n]; p = C[n]['properties']; r = reg.get(str(n), {})
        L = list(gekoppeld.get(n, [])); oud = []
        for o, l in vervangen.get(n, []): L += l; oud.append(o)
        wijze = 'nummer' if L else None
        lijst = []
        if not L:
            for k in boom_a.query(g):
                a = ak[k]; ov = Ag[a].intersection(g).area
                if ov: lijst.append((a, ov))
            bm = [a for a, ov in lijst if waarde.get(a) == 'BM' and (ov / Ag[a].area >= OVERLAP_NIEUW or ov / g.area >= OVERLAP_NIEUW)]
            if bm: L, wijze = bm, 'ligging'
        cat = txt = None; extra = {}
        if L:
            U = unary_union([Ag[a] for a in L]); iou = U.intersection(g).area / U.union(g).area
            extra = {'iou': round(iou, 2), 'amk_m2': round(U.area), 'nu_m2': round(g.area)}
            if iou < IOU_GRENS:
                cat = 'begrenzing'
                txt = (f"Het rijksmonument is nu {nl_ha(g.area)} groot; het AMK-terrein van 2014 ({'AMK ' + ', '.join(map(str, sorted(L)))}) was {nl_ha(U.area)}. "
                       f"De twee vlakken komen voor {round(iou * 100)}% overeen.")
                if oud: txt += f" Het oude rijksmonumentnummer {', '.join(map(str, oud))} is in het register vervangen."
                if wijze == 'ligging': txt += ' Het nummer is in ARCHIS 2 niet aan het terrein gekoppeld; de koppeling is gemaakt via de ligging (terrein van 2014 met rijksbescherming dat ervoor ligt).'
        else:
            tot = sum(ov for _, ov in lijst)
            groot = [a for a, ov in lijst if ov / Ag[a].area >= 0.5]
            if lijst and (tot / g.area >= OVERLAP_NIEUW or groot):
                cat = 'bescherming'
                nm = sorted({a for a, ov in lijst if ov / Ag[a].area >= 0.5 or ov / g.area >= OVERLAP_NIEUW})
                wd = sorted({amk[a]['properties']['kwaliteitswaarde'] for a in nm})
                txt = (f"In de AMK 2014 lag hier AMK-terrein {', '.join(map(str, nm))} ({'; '.join(wd)}), zonder rijksbescherming. Het is nu rijksmonument{' (voorbeschermd: de aanwijzing loopt)' if p['juridische_status'] == 'voorbeschermd' else ''}.")
                extra = {'amk_m2': round(sum(Ag[a].area for a in nm)), 'nu_m2': round(g.area)}; L = nm
            else:
                cat = 'nieuw'
                txt = f"In de AMK 2014 lag hier geen terrein. Het is nu rijksmonument{' (voorbeschermd: de aanwijzing loopt)' if p['juridische_status'] == 'voorbeschermd' else ''}."
                extra = {'nu_m2': round(g.area)}
        if L: koppeling[n] = {'amk': sorted(L), 'w': (wijze or ('overlap' if cat == 'bescherming' else ''))}
        rijen.append({'nummer': n, 'categorie': cat or 'ongewijzigd', 'status': p['juridische_status'], 'amk': ' '.join(map(str, sorted(L))), 'koppeling': wijze or '', 'iou': extra.get('iou', ''), 'ha_nu': round(g.area / 1e4, 2),
                      'ha_amk': round(extra['amk_m2'] / 1e4, 2) if 'amk_m2' in extra else '', 'titel': r.get('titel') or ''})
        if cat:
            om = opschonen(r.get('omschrijving'))
            uit.append({'n': n, 'c': cat, 't': r.get('titel') or '', 'o': '' if om.lower().startswith('tekst volgt') else om, 'w': txt, 'a': sorted(L), 'st': p['juridische_status'], 'g': geo(g)})
    for n, l in sorted(vervallen.items()):
        u = unary_union([Ag[a] for a in l]); a0 = amk[l[0]]['properties']
        om = opschonen(a0.get('omschrijving'))
        wd = sorted({amk[a]['properties']['kwaliteitswaarde'] for a in l})
        txt = (f"In 2014/2015 was dit beschermd rijksmonument {n} (AMK-terrein {', '.join(map(str, sorted(l)))}, ARCHIS 2: beschermd monument). "
               f"Het nummer staat niet meer in het Rijksmonumentenregister van de RCE; de bron geeft geen reden. Het terrein ligt niet grotendeels in een ander rijksmonument.")
        uit.append({'n': n, 'c': 'vervallen', 't': (a0.get('toponiem') or '').split(';')[0].strip().title(), 'o': om, 'w': txt, 'a': sorted(l), 'st': 'vervallen', 'g': geo(u)})
        rijen.append({'nummer': n, 'categorie': 'vervallen', 'status': '', 'amk': ' '.join(map(str, sorted(l))), 'koppeling': 'nummer', 'iou': '', 'ha_nu': '', 'ha_amk': round(u.area / 1e4, 2), 'titel': a0.get('toponiem') or ''})
    os.makedirs(UIT, exist_ok=True)
    json.dump(koppeling, open(os.path.join(UIT, 'koppeling.json'), 'w'))
    with open(os.path.join(UIT, 'vergelijking.csv'), 'w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=list(rijen[0])); w.writeheader(); w.writerows(rijen)
    tel = collections.Counter(r['categorie'] for r in rijen)
    voorb = sum(1 for n in C if C[n]['properties']['juridische_status'] == 'voorbeschermd')
    d = {'bron': {'naam': 'Rijksmonumentenregister (RCE), archeologische rijksmonumenten met begrenzing', 'url': DATASET, 'wfs': WFS, 'register': REGISTER,
                  'licentie': 'CC BY 4.0', 'licentieUrl': 'https://creativecommons.org/licenses/by/4.0/deed.nl', 'stand': c['opgehaald'],
                  'vergeleken_met': 'AMK 2014 (RCE, CC BY 4.0) en ARCHIS 2 (DANS, CC0 1.0; tabel monumenten)',
                  'amk': 'https://data.overheid.nl/dataset/80257-archeologische-monumenten-kaart--2014-'},
         'aantallen': {'rijksmonumenten': len(C), 'voorbeschermd': voorb, **{k: tel.get(k, 0) for k, _, _ in CATEGORIEEN}, 'ongewijzigd': tel.get('ongewijzigd', 0)},
         'categorieen': [{'id': k, 'naam': nm, 'uitleg': ul} for k, nm, ul in CATEGORIEEN], 'items': uit}
    json.dump(d, open(os.path.join(REPO, 'data', 'amk-extra.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    print('rijksmonumenten:', len(C), '(voorbeschermd', voorb, ');', dict(tel), '; zonder begrenzing, alleen punt:', len(set(punten) - set(C)))
    print('vervangen nummers:', sum(len(v) for v in vervangen.values()), '; vervallen:', len(vervallen))


def geo(g, tol=1.5):
    from shapely.geometry import mapping
    from shapely.ops import transform
    g = g.simplify(tol, preserve_topology=True)
    g = transform(G.NAAR_WGS, g)
    m = mapping(g)
    def rond(c): return [round(c[0], 5), round(c[1], 5)] if isinstance(c[0], float) else [rond(x) for x in c]
    return {'type': m['type'], 'coordinates': rond(m['coordinates'])}




# ------------------------------------------------------------------ steentijd in de registeromschrijving: werkbestanden
STEEN = re.compile(r'\b(vroeg|midden|laat)?-?\s*(pale[oö]lit\w*|mes[oö]lit\w*|ne[oö]lit\w*|steentijd\w*)', re.I)
ANDERE = re.compile(r'\b(bronstijd\w*|ijzertijd\w*|romeins\w*|middeleeuw\w*|nieuwe tijd|late prehistorie|brons)\b', re.I)
AFSTAND = 100


def perioden_uit(t):
    """(lijst periode-ids, smal) uit een registeromschrijving; smal = alleen steentijdperioden genoemd"""
    ids = []
    for m in STEEN.finditer(t):
        w = m.group(2).lower()
        if w.startswith('pale'):
            q = (m.group(1) or '').lower()
            ids.append('lp' if q == 'laat' else 'mp' if q == 'midden' else 'onb')
        elif w.startswith('meso'): ids.append('meso')
        elif w.startswith('neo'): ids.append('neo')
        else: ids.append('onb')
    return list(dict.fromkeys(ids)), not ANDERE.search(t)


def zinnen(t):
    return [z.strip() for z in re.split(r'(?<=[.!?])\s+|\n+', t or '') if z.strip()]


def citaat_van(t, maxlen=240):
    """letterlijk deel van de omschrijving: de eerste zinnen (samen <= maxlen) en altijd de zin(nen) met de steentijdperiode"""
    z = zinnen(t); uit = []
    for x in z:
        if len(' '.join(uit + [x])) <= maxlen: uit.append(x)
        else: break
    if not any(STEEN.search(x) for x in uit):
        k = next((x for x in z if STEEN.search(x)), None)
        if k: uit = [k[:maxlen]]
    return ' '.join(uit)


def maak_werkbestanden():
    import importeer as I, amk_landelijk as AL
    from shapely.geometry import shape
    from shapely.strtree import STRtree
    c = json.load(open(os.path.join(MAP, 'contouren.json')))
    reg = json.load(open(os.path.join(MAP, 'register.json')))
    kop = json.load(open(os.path.join(UIT, 'koppeling.json')))
    V = AL.vlakken(); ids = list(V); boom = STRtree([V[i]['vlak'] for i in ids])
    gebieden = {f['properties']['id']: f['properties'] for f in json.load(open(os.path.join(REPO, 'data', 'gebieden.geojson'), encoding='utf-8'))['features']}
    vps = json.load(open(os.path.join(REPO, 'data', 'vindplaatsen.geojson'), encoding='utf-8'))['features']
    stand = c['opgehaald']; sd = '-'.join(reversed(stand.split('-')))
    per_geb = collections.defaultdict(list)
    for f in c['features']:
        nr = f['properties']['rijksmonument_nummer']; om = opschonen(reg[str(nr)].get('omschrijving'))
        if not STEEN.search(om): continue
        g = shape(f['geometry']).buffer(0)
        for k in boom.query(g.buffer(AFSTAND + 1)):
            gid = ids[k]; d = V[gid]['vlak'].distance(g)
            if d > AFSTAND: continue
            ov = V[gid]['vlak'].intersection(g).area if d == 0 else 0
            per_geb[gid].append({'nr': nr, 'g': g, 'afstand': round(d), 'overlap': round(ov), 'om': om, 'titel': reg[str(nr)].get('titel') or '', 'amk': kop.get(str(nr), {}).get('amk', []), 'w': kop.get(str(nr), {}).get('w', ''), 'status': f['properties']['juridische_status']})
    bron = {'tmp_id': 'R1', 'type': 'overheid', 'betrouwbaarheid': 'hoog', 'auteurs': 'Rijksdienst voor het Cultureel Erfgoed',
            'titel': 'Rijksmonumentenregister: archeologische rijksmonumenten (begrenzing en registeromschrijving)', 'jaar': int(stand[:4]),
            'uitgave': f'RCE, open WFS data.geo.cultureelerfgoed.nl (laag rijksmonumentcontouren) en monumentenregister.cultureelerfgoed.nl, opgehaald {sd}', 'url': DATASET,
            'ingezien': True, 'licentie': 'CC BY 4.0', 'licentieUrl': 'https://creativecommons.org/licenses/by/4.0/deed.nl',
            'bronvermelding': 'Rijksdienst voor het Cultureel Erfgoed, Rijksmonumentenregister (archeologische rijksmonumenten), CC BY 4.0',
            'opmerking': f'Het register wordt volgens de metadata elke nacht bijgewerkt; de stand is die van {sd}. De pagina in de verwijzing is het rijksmonumentnummer (RM-<nummer>); de omschrijving is die van het register (monumentenregister.cultureelerfgoed.nl/monumenten/<nummer>).'}
    os.makedirs(os.path.join(UIT, 'verslag'), exist_ok=True)
    nieuw = bij = 0
    verslag = []
    for gid, lijst in sorted(per_geb.items()):
        p = gebieden[gid]
        geb_tekst = [b for b in p.get('beweringen', [])]
        eigen_vp = [v for v in vps if v['properties']['gebied_id'] == gid]
        bw, upd, vp, per = [], [], [], {}
        for x in sorted(lijst, key=lambda z: (z['afstand'], z['nr'])):
            nr = x['nr']; cit = citaat_van(x['om']); ids_, smal = perioden_uit(x['om'])
            # bestaande AMK-bewering/-vindplaats voor een gekoppeld terrein?
            bestaand = [a for a in x['amk'] if any(r.get('pagina') == f'AMK-{a}' for b in geb_tekst for r in b.get('bronnen', []))]
            if bestaand:
                a = bestaand[0]
                zelfde = x['w'] in ('nummer', 'ligging')
                tekst = (f" {'Dit AMK-terrein is ook' if zelfde else 'Dit AMK-terrein overlapt'} rijksmonument {nr} in het Rijksmonumentenregister van de RCE (stand {sd}). Omschrijving in het register: „{cit}”")
                upd.append({'amk': [str(a) for a in bestaand], 'rijksmonument': nr, 'tekst': tekst, 'bron': {'id': 'R1', 'pagina': f'RM-{nr}'}, 'citaat': cit,
                            'opmerking': f"{'Ook' if zelfde else 'Overlapt'} rijksmonument {nr} (Rijksmonumentenregister, RCE, stand {sd})."}); bij += 1
                continue
            status = 'A' if (ids_ and smal) else 'O'
            if d := x['afstand']: waar = f"Op ongeveer {d} m van {p['naam']}"
            elif x['overlap'] > 0: waar = f"In {p['naam']}"
            else: waar = f"Aan de rand van {p['naam']}"
            tp = titel(x['titel'])
            tekst = (f"{waar} ligt rijksmonument {nr}{' (' + tp + ')' if tp else ''} van het Rijksmonumentenregister (RCE, stand {sd}). Omschrijving in het register: „{cit}”")
            s = x['g']; x0, y0, x1, y1 = s.bounds; breed, hoog = round(x1 - x0), round(y1 - y0); r = max(breed, hoog) / 2
            cc = s.centroid if s.centroid.within(s) else s.representative_point()
            nk = 'ca. 100 m' if r <= 70 else 'ca. 500 m' if r <= 400 else 'ca. 1 km' if r <= 800 else 'alleen gebied'
            rd = [round(cc.x), round(cc.y)]; la, lo = I.rd2wgs(*rd)
            onz = (f"Soort, periode en begrenzing zijn die van het register ({sd}) en niet opnieuw gecontroleerd; het register is geen vondstenregistratie. "
                   + ("" if smal else f"De omschrijving noemt ook andere perioden dan de steentijd (breed gedateerd). ")
                   + (f"Het terrein is {nl_ha(s.area)} groot" + (f"; {nl_ha(x['overlap'])} ligt in dit gebied." if x['overlap'] else f"; het ligt {'tegen' if not d else 'ca. ' + str(d) + ' m buiten'} het gebiedsvlak (begrenzing uit landelijke kaarten).")))
            if x['status'] == 'voorbeschermd': onz += ' Het monument is voorbeschermd (de aanwijzing loopt).'
            bw.append({'onderwerp': 'archeologie', 'status': status, 'betrouwbaarheid': 'middel', 'bronnen': [{'id': 'R1', 'pagina': f'RM-{nr}'}], 'onzekerheid': onz.strip(), 'tekst': tekst, 'citaat': cit})
            for pid in ids_ or ['onb']:
                e = per.setdefault(pid, {'periode': pid, 'cultuur': None, 'status': status, 'betrouwbaarheid': 'middel' if status == 'A' else 'laag', 'bronnen': [{'id': 'R1'}], 'nrs': []})
                e['nrs'].append(str(nr))
                if status == 'A' and e['status'] == 'O': e.update(status='A', betrouwbaarheid='middel')
            naam = (tp + ', ' if tp else '') + f'rijksmonument {nr}'
            v = {'tmp_id': f'R{nr}', 'naam': naam, 'context': 'onbekend', 'locatie_nauwkeurigheid': nk, 'gevoelig': False,
                 'opmerking': (f"Terrein van ca. {breed} x {hoog} m (omhullende rechthoek); het punt is het middelpunt." if nk != 'alleen gebied' else f"Groot terrein (ca. {breed} x {hoog} m); geen punt, alleen het gebied.")
                 + (f" Volgens ARCHIS 2 hoort het bij AMK-terrein {', '.join(map(str, x['amk']))}." if x['amk'] else ' Geen AMK-terrein in 2014 (nieuw sinds de AMK).')}
            if nk != 'alleen gebied':
                v['coordinaat_rd'] = rd
                v['ligging'] = {'tekst': f"Middelpunt van het rijksmonument, berekend uit de begrenzing in het register van de RCE; het terrein meet ca. {breed} x {hoog} m.", 'nauwkeurigheid': nk,
                                'bronnen': [{'id': 'R1', 'pagina': f'RM-{nr}'}], 'citaat': f'POINT({lo} {la})'}
            else:
                v['coordinaat'] = None
                v['ligging'] = {'tekst': f"Groot rijksmonument (ca. {breed} x {hoog} m); de atlas geeft geen punt. Begrenzing: Rijksmonumentenregister van de RCE.", 'nauwkeurigheid': 'alleen gebied', 'bronnen': [{'id': 'R1', 'pagina': f'RM-{nr}'}]}
            vp.append(v); nieuw += 1
        for e in per.values():
            n_ = len(e.pop('nrs'))
            e['opmerking'] = (f"Volgens {n_} rijksmonument{'en' if n_ > 1 else ''} (RCE, stand {sd}); zie de beweringen." if e['status'] == 'A'
                              else f"Breed gedateerd of alleen globaal genoemd; volgens {n_} rijksmonument{'en' if n_ > 1 else ''} (RCE, stand {sd}).")
        N = len(lijst)
        zin = f"In het Rijksmonumentenregister (RCE, stand {sd}) {'liggen' if N > 1 else 'ligt'} {N} archeologisch{'e' if N > 1 else ''} rijksmonument{'en' if N > 1 else ''} met een steentijdperiode in de omschrijving in of vlak bij het gebied."
        doc = {'gebied_id': gid, 'bronnen': [bron], 'beweringen': bw, 'perioden': list(per.values()), 'vindplaatsen': vp, 'vondsten': [], 'bewering_bijwerken': upd,
               'samenvatting_toevoegen': zin, 'samenvatting_behoud': True}
        json.dump(doc, open(os.path.join(WERK, 'aanvullen', gid + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        verslag.append((gid, p['naam'], len(vp), len(upd), N))
    json.dump(verslag, open(os.path.join(UIT, 'verslag.json'), 'w'), ensure_ascii=False)
    print('gebieden:', len(verslag), '; nieuwe vindplaatsen:', nieuw, '; bestaande AMK-bewering/vindplaats bijgewerkt:', bij, '; monument-gebiedparen:', sum(v[4] for v in verslag))
    for v in verslag:
        if v[2]: print(' nieuw:', v)


def titel(s):
    import string
    return string.capwords((s or '').split(';')[0].strip().lower()) if s else ''


WERK = os.path.join(REPO, 'werk', 'fase3')


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('stap', choices=['haal', 'vergelijk', 'werkbestand']); a = ap.parse_args()
    if a.stap == 'haal':
        if not os.path.exists(os.path.join(MAP, 'contouren.json')) or '--nieuw' in sys.argv: f = haal_contouren()
        else: f = json.load(open(os.path.join(MAP, 'contouren.json')))['features']
        haal_register(sorted(x['properties']['rijksmonument_nummer'] for x in f))
    elif a.stap == 'vergelijk': vergelijk()
    else: maak_werkbestanden()
