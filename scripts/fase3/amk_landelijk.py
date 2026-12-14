"""Landelijke Archeologische Monumentenkaart (AMK 2014, RCE) snijden met de stuifzand- en zandgebieden van de atlas (1.21.0).

Bron: RCE, 'Archeologische Monumenten Kaart (2014)' (AMK 2014), open WFS https://data.geo.cultureelerfgoed.nl/openbaar/wfs,
laag openbaar:Archeologische_Monumentenkaart_2014 (13.010 terreinen, RD). Licentie CC BY 4.0 (data.overheid.nl, dataset
80257-archeologische-monumenten-kaart--2014-; uitgegeven en laatst gewijzigd 18-7-2014). De RCE houdt de AMK sinds 2014 niet meer bij:
het is een statisch bestand. Velden: monumentnummer, toponiem, kwaliteitswaarde, txt_label (soort en periode), omschrijving.
De kopie in Detect (public/data/amk_monumenten_full.topojson, 13.010 terreinen) is dezelfde laag; deze script gebruikt de originele bron.

  python3 scripts/fase3/amk_landelijk.py haal      -> werk/dans/amk2014.json (alle terreinen, RD; kopie ook in /root/gisdata/steentijd/)
  python3 scripts/fase3/amk_landelijk.py snijd     -> werk/amk/steentijd-terreinen.json en werk/amk/treffers.csv
  python3 scripts/fase3/amk_landelijk.py werkbestand [--groep actief|zand|alle]   -> werk/fase3/<GB>.json (nieuw) of werk/fase3/aanvullen/<GB>.json

Steentijdterrein: in txt_label (soort en periode) staat Paleolithicum, Mesolithicum of Neolithicum, of de omschrijving noemt die perioden
of de steentijd. Treffer: het terrein ligt in het vlak van een categorie-1-gebied (actief stuifzand) of een gebied met zichtbaar zand
(docs/wachtrij-zandzichtbaar.json), of op ten hoogste 100 m ervan. Vlakken uit data/gebieden.geojson.
"""
import argparse, csv, json, os, re, sys, urllib.request, warnings
warnings.filterwarnings('ignore')
from shapely.geometry import shape
from shapely.ops import transform
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _gezamenlijk as G

REPO = G.REPO
WFS = 'https://data.geo.cultureelerfgoed.nl/openbaar/wfs'
LAAG = 'openbaar:Archeologische_Monumentenkaart_2014'
DATASET = 'https://data.overheid.nl/dataset/80257-archeologische-monumenten-kaart--2014-'
BESTAND = os.path.join(G.DANS, 'amk2014.json')
UIT = os.path.join(REPO, 'werk', 'amk')
WERK = os.path.join(REPO, 'werk', 'fase3')
PER = re.compile(r'(Paleolithicum|Mesolithicum|Neolithicum)', re.I)
OMSCHR = re.compile(r'\b(pale[oö]li\w*|mes[oö]li\w*|ne[oö]li\w*|steentijd\w*)', re.I)
FAM = {'pale': 'Paleolithicum', 'meso': 'Mesolithicum', 'neol': 'Neolithicum', 'neoli': 'Neolithicum', 'steen': 'Steentijd'}
DATUM = '2026-12-13'
AFSTAND = 100


def haal():
    f, s = [], 0
    while True:
        u = f'{WFS}?service=WFS&version=2.0.0&request=GetFeature&typeNames={LAAG}&outputFormat=application/json&sortBy=ID&count=3000&startIndex={s}'
        d = json.load(urllib.request.urlopen(u, timeout=300)); f += d['features']
        if len(d['features']) < 3000: break
        s += 3000
    os.makedirs(G.DANS, exist_ok=True)
    json.dump({'bron': WFS, 'laag': LAAG, 'opgehaald': DATUM, 'features': f}, open(BESTAND, 'w'))
    print(len(f), 'terreinen ->', BESTAND)


def perioden_van(p):
    """(perioden uit het label, perioden uit de omschrijving)"""
    lab = []
    for m in re.findall(r'\(([^()]*)\)', p.get('txt_label') or ''):
        if PER.search(m): lab.append(m)
    om = sorted({FAM.get(m.lower()[:4]) or FAM.get(m.lower()[:5]) or m for m in OMSCHR.findall(p.get('omschrijving') or '')})
    return lab, om


def steentijd_terreinen():
    terr = []
    for ft in json.load(open(BESTAND))['features']:
        p = ft['properties']; lab, om = perioden_van(p)
        if lab or om: terr.append((ft, lab, om))
    return terr


def vlakken():
    """{id: dict(naam, cat, status, uitgewerkt, vlak_rd)} voor categorie 1 en gebieden met zichtbaar zand"""
    g = json.load(open(os.path.join(REPO, 'data', 'gebieden.geojson'), encoding='utf-8'))['features']
    wa = {x['id']: x for x in json.load(open(os.path.join(REPO, 'docs', 'wachtrij-actief-stuifzand.json'), encoding='utf-8'))['gebieden']}
    wz = {x['id']: x for x in json.load(open(os.path.join(REPO, 'docs', 'wachtrij-zandzichtbaar.json'), encoding='utf-8'))['gebieden']}
    uit = {}
    for f in g:
        p = f['properties']; i = p['id']
        groep = 'actief' if p.get('categorie') == 'cat1' else 'zand' if i in wz else 'vondstrijk' if p.get('import') == 'fase4-vondstrijk' else 'donken' if p.get('import') in ('fase4-donken', 'fase4-donken-amk') else 'waterranden' if p.get('import') == 'fase4-waterranden' else None   # vondstrijk: fase 4 (1.26.0)
        if not groep or not f.get('geometry'): continue
        uitgew = 'fase3' in (p.get('verdieping') or [])
        st = (wa.get(i) if groep == 'actief' else wz.get(i) or {}).get('status') if (wa.get(i) if groep == 'actief' else wz.get(i)) else None
        uit[i] = {'naam': p['naam'], 'groep': groep, 'status': st or ('uitgewerkt' if uitgew else 'open'), 'uitgewerkt': uitgew,
                  'vlak': transform(G.NAAR_RD, shape(f['geometry'])).buffer(0), 'ha': p.get('oppervlakte_ha')}
    return uit


def snijd():
    terr = steentijd_terreinen(); V = vlakken()
    os.makedirs(UIT, exist_ok=True)
    rij = []
    from shapely.strtree import STRtree
    ids = list(V); boom = STRtree([V[i]['vlak'] for i in ids])
    for ft, lab, om in terr:
        s = shape(ft['geometry']).buffer(0)
        for k in boom.query(s.buffer(AFSTAND + 1)):
            i = ids[k]; v = V[i]
            d = v['vlak'].distance(s)
            if d > AFSTAND: continue
            ov = v['vlak'].intersection(s).area if d == 0 else 0
            p = ft['properties']
            rij.append({'gebied_id': i, 'naam': v['naam'], 'groep': v['groep'], 'status': v['status'], 'uitgewerkt': int(v['uitgewerkt']), 'monumentnummer': p['monumentnummer'],
                        'afstand_m': round(d), 'overlap_m2': round(ov), 'terrein_m2': round(s.area), 'waarde': p['kwaliteitswaarde'], 'label': p['txt_label'],
                        'periode_label': '; '.join(lab), 'periode_omschrijving': ', '.join(om), 'toponiem': p['toponiem']})
    rij.sort(key=lambda r: (r['groep'], r['gebied_id'], r['afstand_m'], r['monumentnummer']))
    with open(os.path.join(UIT, 'treffers.csv'), 'w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=list(rij[0])) if rij else None
        if w: w.writeheader(); w.writerows(rij)
    json.dump([{'monumentnummer': ft['properties']['monumentnummer'], 'label': lab, 'omschrijving': om} for ft, lab, om in terr], open(os.path.join(UIT, 'steentijd-terreinen.json'), 'w'), ensure_ascii=False)
    print('AMK-terreinen:', len(json.load(open(BESTAND))['features']), '; steentijd:', len(terr), '(label:', sum(1 for _, l, _ in terr if l), ', alleen omschrijving:', sum(1 for _, l, _ in terr if not l), ')')
    for grp in ('actief', 'zand', 'vondstrijk', 'donken', 'waterranden'):
        r = [x for x in rij if x['groep'] == grp]
        print(grp, ': treffers', len(r), '; gebieden', len({x['gebied_id'] for x in r}), '; terreinen', len({x['monumentnummer'] for x in r}), '; binnen vlak', sum(1 for x in r if x['afstand_m'] == 0))
    return rij



# ------------------------------------------------------------------ werkbestanden
RANG = ['Paleolithicum', 'Mesolithicum', 'Neolithicum', 'Bronstijd', 'IJzertijd', 'Romeinse tijd', 'Middeleeuwen', 'Nieuwe tijd']
PNAAM = {'lp': 'Laat-Paleolithicum', 'mp': 'Midden-Paleolithicum', 'meso': 'Mesolithicum', 'neo': 'Neolithicum', 'onb': 'Steentijd, niet nader gedateerd'}


def items(label):
    """[(soort, periodetekst)] uit een AMK-label als 'Landbouw (Middeleeuwen), Nederzetting, onbepaald (Neolithicum-Middeleeuwen)'"""
    return [(a.strip(), b.strip()) for a, b in re.findall(r'(?:^|,)\s*([^()]+?)\s*\(([^()]*)\)', label or '')]


def eindpunten(per):
    """('Neolithicum laat-Bronstijd') -> [(rang, kwalificatie)] van begin en eind"""
    uit = []
    for deel in per.split('-'):
        for i, naam in enumerate(RANG):
            if deel.strip().startswith(naam):
                uit.append((i, 'laat' if ' laat' in deel else 'midden' if ' midden' in deel else 'vroeg' if ' vroeg' in deel else ''))
                break
    return uit


def periode_ids(per):
    """(periode-ids van de atlas, smal): smal = het hele bereik ligt in de steentijd"""
    e = eindpunten(per)
    if not e or e[0][0] > 2: return [], False
    b, ein = e[0], e[-1]
    smal = ein[0] <= 2
    ids = []
    for r in range(b[0], min(ein[0], 2) + 1):
        if r == 0:
            q = b[1] if r == b[0] else ''
            ids.append('lp' if q == 'laat' or (r != b[0]) or (ein[0] == 0 and ein[1] == 'laat') else 'mp' if q == 'midden' else 'onb')
        else: ids.append('meso' if r == 1 else 'neo')
    return list(dict.fromkeys(ids)), smal


def zin_van(t, patroon=None):
    zinnen = [re.sub(r'\s+', ' ', z).strip() for z in re.split(r'(?<=[.!?])\s+|\n+', (t or '').strip())]
    zinnen = [z for z in zinnen if z]
    if patroon:
        for z in zinnen:
            if patroon.search(z): return z
        return None
    return zinnen[0] if zinnen else None


def titel(s):
    import string
    return string.capwords((s or '').split(';')[0].strip().lower()) if s else ''


def al_in_atlas(gid):
    """AMK-nummers die al in de atlas staan bij dit gebied (gebiedstekst, vindplaatsen en vondsten)"""
    geb = {f['properties']['id']: f['properties'] for f in json.load(open(os.path.join(REPO, 'data', 'gebieden.geojson'), encoding='utf-8'))['features']}
    vp = [f for f in json.load(open(os.path.join(REPO, 'data', 'vindplaatsen.geojson'), encoding='utf-8'))['features'] if f['properties']['gebied_id'] == gid]
    g_ = dict(geb[gid]); g_['beweringen'] = [b for b in g_.get('beweringen', []) if b.get('auto') != 'amk-donken']   # 1.28.0: de geologiebewering van een AMK-donk noemt het terrein al, maar is geen vindplaats
    txt = json.dumps([g_, vp], ensure_ascii=False)
    nums = set()
    for m in re.finditer(r'AMK(?:-terrein(?:en)?|-monument(?:en)?)?[ :]*((?:\d{1,5}(?:\s*(?:,|en|/|&)\s*)?)+)', txt):
        nums |= set(re.findall(r'\d{1,5}', m.group(1)))
    return nums


def maak_werkbestanden(groep='alle'):
    import importeer as I
    rij = snijd()
    alle = {f['properties']['monumentnummer']: f for f in json.load(open(BESTAND))['features']}
    geb = {f['properties']['id']: f['properties'] for f in json.load(open(os.path.join(REPO, 'data', 'gebieden.geojson'), encoding='utf-8'))['features']}
    zand_ha = {}
    zp = os.path.join(REPO, 'werk', 'zandzichtbaar', 'resultaat.csv')
    if os.path.exists(zp): zand_ha = {r['gebied_id']: float(r['ha_zichtbaar_zand']) for r in csv.DictReader(open(zp, encoding='utf-8'))}
    os.makedirs(os.path.join(WERK, 'aanvullen'), exist_ok=True)
    per_geb = {}
    for x in rij:
        if groep != 'alle' and x['groep'] != groep: continue
        per_geb.setdefault(x['gebied_id'], []).append(x)
    verslag = []
    for gid, lijst in sorted(per_geb.items()):
        p = geb[gid]; bestaand = 'fase3' in (p.get('verdieping') or [])
        bekend = al_in_atlas(gid) if bestaand else set()
        nieuw = [x for x in lijst if str(x['monumentnummer']) not in bekend]
        if not nieuw: verslag.append((gid, p['naam'], 0, len(lijst), 'alles al in de atlas')); continue
        bron = {'tmp_id': 'A1', 'type': 'overheid', 'betrouwbaarheid': 'hoog', 'auteurs': 'Rijksdienst voor het Cultureel Erfgoed',
                'titel': 'Archeologische Monumenten Kaart (AMK 2014): archeologische terreinen', 'jaar': 2014,
                'uitgave': 'RCE, open WFS data.geo.cultureelerfgoed.nl (laag Archeologische_Monumentenkaart_2014), opgehaald 13-12-2026', 'url': DATASET,
                'ingezien': True, 'licentie': 'CC BY 4.0', 'licentieUrl': 'https://creativecommons.org/licenses/by/4.0/deed.nl',
                'bronvermelding': 'Rijksdienst voor het Cultureel Erfgoed, Archeologische Monumenten Kaart (AMK 2014), CC BY 4.0',
                'opmerking': 'Statisch bestand: de RCE houdt de AMK sinds 2014 niet meer bij (stand 18-7-2014). Per terrein staan monumentnummer, toponiem, kwaliteitswaarde, soort en periode en een omschrijving; de begrenzing is een vlak (RD). De atlas toont het middelpunt van het terrein. De pagina in de verwijzing is het monumentnummer (AMK-<nummer>).'}
        bw, per, vp = [], {}, []
        for x in sorted(nieuw, key=lambda z: (z['afstand_m'], z['monumentnummer'])):
            nr = x['monumentnummer']; ft = alle[int(nr)]; a = ft['properties']; s = shape(ft['geometry']).buffer(0)
            lab = [i for i in items(a['txt_label']) if eindpunten(i[1]) and eindpunten(i[1])[0][0] <= 2]
            ids, smal = [], True
            for _, pt in lab:
                i2, sm = periode_ids(pt); ids += i2; smal = smal and sm
            ids = list(dict.fromkeys(ids))
            if not lab:   # periode alleen in de omschrijving genoemd
                ids = list(dict.fromkeys({'Paleolithicum': 'onb', 'Mesolithicum': 'meso', 'Neolithicum': 'neo', 'Steentijd': 'onb'}[w] for w in x['periode_omschrijving'].split(', ') if w in ('Paleolithicum', 'Mesolithicum', 'Neolithicum', 'Steentijd')))
                smal = False
            if not smal: ids = ['onb'] if len(ids) != 1 or not lab else ids
            status = 'A' if (lab and smal) else 'O'
            soorten = list(dict.fromkeys(i[0].split(',')[0].strip().lower() for i in lab)) or ['terrein']
            zin = zin_van(a['omschrijving'])
            if lab:
                cit = a['txt_label'] + ((' ... ' + zin) if zin and len(re.sub(r'\W', '', zin)) >= 25 and len(zin) <= 260 else '')
            else:
                zp_ = zin_van(a['omschrijving'], OMSCHR); cit = zp_
                zin = zp_
            quote = zin if zin and len(zin) <= 260 and len(re.sub(r'\W', '', zin)) >= 20 else None
            if d := x['afstand_m']:
                waar = f"Op ongeveer {d} m van"
            elif int(x['overlap_m2']) > 0: waar = 'In'
            else: waar = 'Aan de rand van'
            if waar == 'In': waar = f"Binnen {p['naam']}" if False else f"In {p['naam']}"
            else: waar = f"{waar} {p['naam']}"
            tp = titel(a['toponiem'])
            lab_txt = '; '.join(f'{i[0]} ({i[1]})' for i in lab) if lab else None
            tekst = (f"{waar} ligt AMK-terrein {nr}{' (' + tp + ')' if tp else ''} van de Archeologische Monumentenkaart (RCE, stand 2014): "
                     f"{lab_txt or a['txt_label']}. Waarde volgens de AMK: {a['kwaliteitswaarde']}."
                     + (f" Omschrijving in de AMK: „{quote}”" if quote else ''))
            ha_t = round(int(x['terrein_m2']) / 10000, 1); ha_o = round(int(x['overlap_m2']) / 10000, 1)
            onz = ('De AMK 2014 is een statisch bestand (de RCE houdt haar sinds 2014 niet meer bij); soort, periode en begrenzing zijn die van de AMK en niet opnieuw gecontroleerd. '
                   + (f"Het terrein is {str(ha_t).replace('.', ',')} ha groot" + (f"; {str(ha_o).replace('.', ',')} ha ligt in dit gebied. " if int(x['overlap_m2']) > 0 else f"; het ligt {'tegen' if not x['afstand_m'] else 'ca. ' + str(x['afstand_m']) + ' m buiten'} het gebiedsvlak (begrenzing uit landelijke kaarten). ")))
            if not lab: onz += 'De steentijd wordt alleen in de omschrijving genoemd, niet in soort en periode van het terrein. '
            elif not smal: onz += f"De AMK dateert dit terrein breed ({'; '.join(i[1] for i in lab)}), niet alleen in de steentijd. "
            bw.append({'onderwerp': 'archeologie', 'status': status, 'betrouwbaarheid': 'middel', 'bronnen': [{'id': 'A1', 'pagina': f'AMK-{nr}'}],
                       'onzekerheid': onz.strip(), 'tekst': tekst, 'citaat': cit})
            for pid in ids:
                e = per.setdefault(pid, {'periode': pid, 'cultuur': None, 'status': status, 'betrouwbaarheid': 'middel' if status == 'A' else 'laag', 'bronnen': [], 'nrs': []})
                e['bronnen'] = [{'id': 'A1'}]; e['nrs'].append(str(nr))   # één verwijzing (de terreinen staan bij de beweringen): houdt het kernbestand klein
                if status == 'A' and e['status'] == 'O': e.update(status='A', betrouwbaarheid='middel')
            # ligging: middelpunt van het terrein, nauwkeurigheid naar de grootte
            x0, y0, x1, y1 = s.bounds; breed, hoog = round(x1 - x0), round(y1 - y0); r = max(breed, hoog) / 2
            c = s.centroid if s.centroid.within(s) else s.representative_point()
            nk = 'ca. 100 m' if r <= 70 else 'ca. 500 m' if r <= 400 else 'ca. 1 km' if r <= 800 else 'alleen gebied'
            rd = [round(c.x), round(c.y)]; la, lo = I.rd2wgs(*rd)
            naam = (tp + ', ' if tp else '') + f"AMK-terrein {nr} ({soorten[0]})"
            v = {'tmp_id': f'T{nr}', 'naam': naam, 'context': 'onbekend', 'locatie_nauwkeurigheid': nk, 'gevoelig': False,
                 'opmerking': f"Terrein van ca. {breed} x {hoog} m (omhullende rechthoek); het punt is het middelpunt." if nk != 'alleen gebied' else f"Groot terrein (ca. {breed} x {hoog} m); geen punt, alleen het gebied."}
            if nk != 'alleen gebied':
                v['coordinaat_rd'] = rd
                v['ligging'] = {'tekst': f"Middelpunt van het AMK-terrein, berekend uit de begrenzing in de AMK 2014 van de RCE; het terrein meet ca. {breed} x {hoog} m.", 'nauwkeurigheid': nk,
                                'bronnen': [{'id': 'A1', 'pagina': f'AMK-{nr}'}], 'citaat': f'POINT({lo} {la})'}
            else:
                v['coordinaat'] = None
                v['ligging'] = {'tekst': f"Groot AMK-terrein (ca. {breed} x {hoog} m); de atlas geeft geen punt. Begrenzing: AMK 2014 van de RCE.", 'nauwkeurigheid': 'alleen gebied',
                                'bronnen': [{'id': 'A1', 'pagina': f'AMK-{nr}'}]}
            vp.append(v)
        for e in per.values():
            n_ = len(e.pop('nrs')); e['opmerking'] = f"Volgens {n_} AMK-terrein{'en' if n_ > 1 else ''} (RCE, stand 2014); zie de beweringen." if e['status'] == 'A' else f"Breed gedateerd of alleen in de omschrijving genoemd; volgens {n_} AMK-terrein{'en' if n_ > 1 else ''} (RCE, stand 2014)."
        N = len(lijst)
        zin_s = f"In de Archeologische Monumentenkaart (AMK, RCE, stand 2014) {'liggen' if N > 1 else 'ligt'} {N} terrein{'en' if N > 1 else ''} met een steentijdperiode in of vlak bij het gebied."
        doc = {'gebied_id': gid, 'bronnen': [bron], 'beweringen': bw, 'perioden': list(per.values()), 'vindplaatsen': vp, 'vondsten': []}
        if bestaand:
            doc['samenvatting_toevoegen'] = zin_s; doc['samenvatting_behoud'] = True   # de zin over ARCHIS blijft staan
            fn = os.path.join(WERK, 'aanvullen', gid + '.json')
        else:
            basis = (p.get('samenvatting') or '')
            for zdl in ('Archeologie is hier nog niet onderzocht voor de atlas.', 'Voor de atlas is in openbare bronnen gezocht naar steentijdvondsten; er is niets gevonden.'):
                basis = basis.replace(zdl, '')
            basis = basis.strip()
            extra = ''
            if x['groep'] == 'zand' and gid in zand_ha and 'ha open, onbegroeid zand' not in basis:
                extra = f"Op de topografische kaart (TOP10NL, stand 4 november 2026) ligt hier ca. {zand_ha[gid]:.1f} ha open, onbegroeid zand.".replace('.', ',', 1) if False else \
                        f"Op de topografische kaart (TOP10NL, stand 4 november 2026) ligt hier ca. {str(round(zand_ha[gid], 1)).replace('.', ',')} ha open, onbegroeid zand."
                tb = 'T1'
                doc['bronnen'].append({'tmp_id': tb, 'type': 'overheid', 'betrouwbaarheid': 'hoog', 'auteurs': 'Kadaster',
                    'titel': 'Basisregistratie Topografie: TOP10NL (terreinvlakken, terreintype zand), stand 4 november 2026', 'jaar': 2026, 'uitgave': 'PDOK OGC API Features, collectie terrein_vlak',
                    'url': 'https://api.pdok.nl/brt/top10nl/ogc/v1/collections/terrein_vlak', 'ingezien': True, 'licentie': 'CC BY 4.0', 'licentieUrl': 'https://creativecommons.org/licenses/by/4.0/deed.nl',
                    'bronvermelding': 'Kadaster, BRT TOP10NL (PDOK), CC BY 4.0'})
                doc['beweringen'].append({'onderwerp': 'landschap', 'status': 'C', 'betrouwbaarheid': 'middel', 'bronnen': [{'id': tb}], 'berekend': True,
                    'tekst': f"De topografische kaart (TOP10NL) toont binnen dit gebied ca. {str(round(zand_ha[gid], 1)).replace('.', ',')} ha open, onbegroeid zand (terreintype zand).",
                    'onzekerheid': 'Berekend door de kaartvlakken van TOP10NL (schaal 1:10.000) met het gebiedsvlak te snijden; afgravingen en kustduinen volgens de geomorfologische kaart zijn weggelaten.'})
            doc['tijdlijn'] = []
            doc['nieuw_gebied'] = {'naam': p['naam'], 'samenvatting': ' '.join(z for z in (basis, extra, zin_s) if z)}
            doc['open_vragen'] = ['Zijn er nieuwere meldingen (na 2015) of rapporten over dit gebied, en welke plekken liggen ' + ('op de landvorm zelf' if x['groep'] in ('vondstrijk', 'donken', 'waterranden') else 'in het stuifzand zelf') + '?']
            fn = os.path.join(WERK, gid + '.json')
        json.dump(doc, open(fn, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        verslag.append((gid, p['naam'], len(vp), N, 'aanvullen' if bestaand else 'nieuw'))
    for v in verslag: print(*v)
    print('werkbestanden:', sum(1 for v in verslag if v[2]), '; terreinen nieuw uitgewerkt:', sum(v[2] for v in verslag))
    json.dump(verslag, open(os.path.join(UIT, 'verslag.json'), 'w'), ensure_ascii=False)


def wachtrij_bijwerken():
    """Wachtrijen: gebieden die een werkbestand kregen (nieuw) worden 'uitgewerkt'; alle andere open/later/doorzocht-niets-gebieden en al uitgewerkte krijgen een notitie 'AMK landelijk <datum>'."""
    verslag = {v[0]: v for v in json.load(open(os.path.join(UIT, 'verslag.json')))}
    treff = {}
    for x in csv.DictReader(open(os.path.join(UIT, 'treffers.csv'), encoding='utf-8')): treff[x['gebied_id']] = treff.get(x['gebied_id'], 0) + 1
    for fnaam in ('wachtrij-actief-stuifzand.json', 'wachtrij-zandzichtbaar.json'):
        fn = os.path.join(REPO, 'docs', fnaam); w = json.load(open(fn, encoding='utf-8')); n = m = 0
        for g in w['gebieden']:
            i = g['id']; v = verslag.get(i)
            if g['status'] in ('open', 'doorzocht-niets', 'later'):
                if v and v[4] == 'nieuw':
                    g.update(status='uitgewerkt', datum=DATUM, notitie=f"AMK landelijk {DATUM}: {v[2]} AMK-terrein{'en' if v[2] > 1 else ''} met steentijdperiode ({'was ' + g['status']}); " + (g.get('notitie') or '')); n += 1
                elif i in treff: g['notitie'] = f"AMK landelijk {DATUM}: {treff[i]} steentijd-AMK-terrein{'en' if treff[i] > 1 else ''} binnen 100 m, al in de atlas of geen nieuwe; " + (g.get('notitie') or ''); m += 1
                else: g['notitie'] = f"AMK landelijk {DATUM}: geen steentijd-AMK-terrein binnen 100 m van het vlak; " + (g.get('notitie') or ''); m += 1
            elif v and v[2]:
                g['notitie'] = f"AMK landelijk {DATUM}: {v[2]} AMK-terrein{'en' if v[2] > 1 else ''} toegevoegd. " + (g.get('notitie') or ''); n += 1
        w['bijgewerkt'] = DATUM
        json.dump(w, open(fn, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print(fnaam, ':', n, 'gewijzigd (uitgewerkt/aangevuld);', m, 'met alleen een notitie')


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('stap', choices=['haal', 'snijd', 'werkbestand', 'wachtrij']); ap.add_argument('--groep', default='alle')
    a = ap.parse_args()
    if a.stap == 'haal': haal()
    elif a.stap == 'snijd': snijd()
    elif a.stap == 'wachtrij': wachtrij_bijwerken()
    else: maak_werkbestanden(a.groep)
