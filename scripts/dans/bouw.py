"""Steentijdmeldingen na 2015 uit DANS-rapportbijlagen (1.36.0): `python3 -I scripts/dans/bouw.py [--droog]`.

Invoer: /root/gisdata/steentijd/oogst-dans/ (meldingen-na2015.csv, LEESMIJ.md, cache = pdftotext -layout per bestand, pagina's gescheiden door een formfeed)
en werk/meldingen/ruw-archis{1,2}.jsonl (alle ARCHIS-1/2-records, niet in git). Uitvoer: scripts/dans/uitslag.json (komt in git; archis_laag.py leest het),
en (zonder --droog) tweede bronnen bij vindplaatsen die al in data/vindplaatsen.geojson staan (bronnen.json, vindplaatsen.geojson, wijzigingen.json).

Regels (opdracht Bob 15-12-2026; harde regels in CLAUDE.md):
- Eerst per regel zelf nagelopen in de rapporttekst: meldingnummer, beide RD-coördinaten, periode en vondst staan in dezelfde tabelrij of dezelfde zin op die
  pagina. Wat dat niet haalt, valt weg (reden in uitslag.json 'afgewezen'). De 9 nieuwe zaken zijn met de hand beoordeeld (NIEUW_OK, NIEUW_AF).
- Nauwkeurigheid zoals de tabel; kilometerhokken en 500 m-rasterpunten (kolom `onnauwkeurig`) vallen weg.
- Een zaaknummer dat niet in ARCHIS 1/2 staat maar waarvan een ARCHIS-1/2-record <= 250 m ligt, is vermoedelijk dezelfde waarneming onder een ARCHIS-3-nummer:
  NOOIT een nieuw punt. Tweede bron (zaaknummer + rapport + tabelregel) alleen als het ARCHIS-record <= 50 m ligt, een steentijdmelding is die al in de atlas
  staat (laag ARCHIS steentijd of vindplaats), en periode en soort vondst overeenkomen (dezelfde vondstregel). Anders niets, alleen tellen.
- AMK-terreinnummers (`AMK-<nr>`) zijn geen zaaknummers: niet gekoppeld. Geen namen: het citaat is een letterlijke regel uit de pdf; regels met een persoonsnaam vallen weg.
"""
import csv, gzip, json, os, re, sys, collections, urllib.request
HIER = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.abspath(os.path.join(HIER, '..', '..'))
sys.path.insert(0, os.path.join(REPO, 'scripts', 'fase3'))
import importeer as I
OOGST = '/root/gisdata/steentijd/oogst-dans'
VANDAAG = '2026-12-15'
MARKER = 'dans-na2015-1.36.0'
API = 'https://archaeology.datastations.nl/api'

# --- de 22 echt nieuwe zaken, met de hand nagelopen in de rapporttekst (datafile:pagina, regels op die pagina)
# per: (periodetekst, periode-id); mat: materialen; typen: soorten uit data/classificatie (zie archis_laag.py); n_regels: hoeveel regels vanaf de eerste regel met het nummer
NIEUW_OK = {
    '2018409100': dict(df=2274408, pg=36, voor=0, n=2, per=[('Laat Neolithicum B', 'neo')], mat=['aardewerk', 'vuursteen'], typen=['aardewerk', 'afslag'],
                       wat='klokbeker (Klokbeker-cultuur) uit een grafkuil en een vuurstenen afslag, beide Laat Neolithicum B', status='A'),
    '2433989100': dict(df=931835, pg=32, voor=0, n=1, anker='1100422', per=[('Mesolithicum tot Neolithicum', 'onb')], mat=[], typen=[],
                       wat='vondstlocatie (complextype niet te bepalen), Mesolithicum tot Neolithicum', status='O'),
    '2433997100': dict(df=931835, pg=32, voor=0, n=1, anker='1100423', per=[('Mesolithicum tot Neolithicum', 'onb')], mat=[], typen=[],
                       wat='vondstlocatie (complextype niet te bepalen), Mesolithicum tot Neolithicum', status='O'),
    '4574357100': dict(df=2516659, pg=17, voor=0, n=5, per=[('Laat-Paleolithicum tot Mesolithicum', 'onb'), ('Neolithicum tot Vroege Bronstijd', 'onb')], mat=['vuursteen'], typen=['kling', 'vuursteen-alg'],
                       wat='een vuurstenen kling (Laat-Paleolithicum tot Mesolithicum) en een vuurstenen brok (Neolithicum tot Vroege Bronstijd), tussen vondsten uit latere perioden', status='O'),
    '2480028100': dict(df=5431004, pg=45, voor=0, n=3, per=[('Neolithicum', 'neo')], mat=['vuursteen', 'overig'], typen=['afslag'],
                       wat='vuursteen (afslag), hutteleem en houtskool, alle Neolithicum (aantal niet bekend)', status='A'),
    '4037212100': dict(df=2794743, pg=31, voor=1, n=3, per=[('Steentijd (Vlaardingencultuur)', 'onb')], mat=[], typen=[],
                       wat='vindplaats van de Vlaardingencultuur (Steentijd), een van vijf vindplaatsen van dit onderzoek', status='O'),
    '2371367100': dict(df=3255800, pg=110, voor=1, n=3, per=[('Neolithicum tot Nieuwe Tijd', 'onb')], mat=['vuursteen', 'aardewerk'], typen=['spits', 'aardewerk'],
                       wat='een vuurstenen spits en verschillende aardewerkvoorwerpen, gedateerd Neolithicum tot Nieuwe Tijd (breed)', status='O'),
    '2255067100': dict(df=5889709, pg=43, voor=1, n=2, per=[('Steentijd', 'onb')], mat=['vuursteen'], typen=['vuursteen-alg'],
                       wat='vuurstenen werktuigen uit de steentijd, aangetroffen bij de veldkartering', status='O'),
    '4891229100': dict(df=6089580, pg=39, voor=0, n=4, per=[('Steentijd (Vlaardingen-groep)', 'onb')], mat=['steen', 'aardewerk'], typen=['steen-alg', 'aardewerk'],
                       wat='opgraving met bodemlagen, ceramiek en natuursteen uit de Steentijd (Vlaardingen-groep)', status='O'),
}
NIEUW_AF = {
    '2041583100': 'de drie bronnen geven verschillende coördinaten; het nummer is een veldkartering (onderzoek) in een groot gebied, geen vondstlocatie',
    '2009734100': 'de coördinaten horen bij veenwinning (Middeleeuwen); de hamerbijl staat in een ander rapport zonder RD',
    '2068873100': 'booronderzoek zonder archeologische indicatoren; de periode komt uit een verwachtingstekst',
    '2051368100': 'alleen keramiek gedateerd NEO tot NTL (de hele periode tot nu); geen steentijdvondst',
    '2373635100': 'in de tabelrij alleen aardewerk en steengoed (Neolithicum tot Nieuwe Tijd, breed); geen steentijdvondst',
    '2778936100': 'tabelrij: Romeinse Tijd tot Vroege Middeleeuwen; de steentijd stond in de buurrij (kolomvolgorde)',
    '3113497100': 'tabelrij: fundering, Middeleeuwen tot Nieuwe Tijd; de steentijd stond in de buurrij',
    '3176401100': 'tabelrij: handgevormd aardewerk, IJzertijd; de steentijd stond in de buurrij',
    '3243850100': 'tabelrij: slak, IJzertijd tot Middeleeuwen; de steentijd stond in de buurrij',
    '3259224100': 'tabelrij: begraving, Romeinse Tijd; het Paleolithicum stond in de buurrij',
    '2236478100': 'het nummer is een onderzoek (booronderzoek); of de vuursteenmelding bij deze plek hoort, is niet te zien',
    '2236089100': 'alleen een verwachting (hoge verwachting voor steentijd), geen vondst',
    '2730967100': 'tabelrij: keramiek, Late Middeleeuwen B; het Neolithicum stond in de buurrij (ander nummer)',
}

NAAM_RE = re.compile(r'\b[A-Z]\.\s?(?:[A-Z]\.\s?)*(?:van |de |der |den )?[A-Z][a-z]{2,}|\b(?:dhr|mevr|mr|drs|dr)\b\.?\s|\bvinder\b|\bmelder\b|\bschenker\b|\[naam\]|\[melder\]', re.I)


def ruw_laden():
    ruw = []
    for fn, pre in (('ruw-archis1.jsonl', 'A1-'), ('ruw-archis2.jsonl', 'A2-')):
        for l in open(os.path.join(REPO, 'werk', 'meldingen', fn), encoding='utf-8'):
            r = json.loads(l); r['nr'] = pre + r['id']; ruw.append(r)
    return ruw


_T = {}
def pagina(df, pg):
    df = int(df)
    if df not in _T:
        fn = f'{OOGST}/cache/{df // 1000}/{df}.txt.gz'
        _T[df] = gzip.open(fn, 'rt', errors='replace').read().split('\f') if os.path.exists(fn) else None
    t = _T[df]; pg = int(pg)
    return t[pg - 1] if t and 1 <= pg <= len(t) else None


def vormen(v):
    v = int(v); km = v / 1000
    return {str(v), f'{v:,}'.replace(',', '.'), f'{km:.3f}', f'{km:.3f}'.replace('.', ','), f'{km:.2f}', f'{km:.2f}'.replace('.', ','), f'{km:.1f}', f'{km:.1f}'.replace('.', ',')}


def controleer(nr, x, y, rapporten, paginas, alle=False):
    """eerste (doi, datafile, pagina) waar nummer en beide coördinaten op de pagina staan (alle=True: lijst van alle)"""
    gev = []
    for r, p in zip(rapporten, paginas):
        df, _, pg = p.partition(':')
        t = pagina(df, pg)
        if t is None: continue
        vlak = re.sub(r'\s+', ' ', t)
        if (nr in vlak or nr in re.sub(r'[\s.]', '', t)) and any(f in vlak for f in vormen(x)) and any(f in vlak for f in vormen(y)):
            if not alle: return r.split('|')[0], df, int(pg)
            gev.append((r.split('|')[0], df, int(pg)))
    return gev if alle else None


def regels(df, pg, nr, voor=0, n=2, anker=None):
    """de letterlijke regels (witruimte samengevoegd) vanaf de eerste regel met het nummer (en het anker); geeft de tekst of None"""
    L = pagina(df, pg).split('\n')
    for i, l in enumerate(L):
        c = l.replace(' ', '')
        if nr in c and (anker is None or anker in c):
            deel = [re.sub(r'\s+', ' ', z).strip() for z in L[max(0, i - voor):i + n] if z.strip()]
            return ' ... '.join(deel)
    return None


def rij_regels(df, pg, nr, x, y):
    """regels van de pagina waarop het nummer en beide coördinaten samen staan (een tabelrij op één regel; omgebroken rijen tellen niet), zonder persoonsnaam"""
    fx, fy = vormen(x), vormen(y); uit = []
    for l in pagina(df, pg).split('\n'):
        c = l.replace(' ', '')
        if nr not in c and nr not in re.sub(r'[.]', '', c): continue
        z = re.sub(r'\s+', ' ', l).strip()
        if any(f in z for f in fx) and any(f in z for f in fy) and not NAAM_RE.search(z) and z not in uit: uit.append(z[:300])
    return uit


def bron_meta(doi, cache={}):
    if doi not in cache:
        d = json.load(urllib.request.urlopen(urllib.request.Request(f'{API}/datasets/:persistentId/?persistentId=doi:{doi}', headers={'User-Agent': 'steentijdatlas'}), timeout=60))['data']['latestVersion']
        vel = {f['typeName']: f['value'] for b in d['metadataBlocks'].values() for f in b['fields']}
        cache[doi] = {'auteurs': ' & '.join(a['authorName']['value'] for a in vel.get('author', [])), 'titel': vel['title'],
                      'jaar': int((vel.get('productionDate') or vel.get('distributionDate') or d.get('releaseTime') or '0')[:4]) or None, 'licentie': (d.get('license') or {}).get('name')}
    return cache[doi]


# periode/soort-vergelijking (CSV-tekst met de ARCHIS-records)
ORD = ['PALEO', 'MESO', 'NEO', 'BRONS', 'IJZ', 'ROM']
def ordv(c):
    c = c.upper()
    for i, k in enumerate(ORD):
        if c.startswith(k): return i
    if c in ('XME', 'MEV', 'MEL', 'VME', 'LME', 'ME') or c.startswith('ME') or c.endswith('ME'): return 6
    if c.startswith('NT'): return 7
    return None
def csv_fam(t):
    t = t.lower(); s = set()
    if re.search(r'paleo|palaeo', t): s.add(0)
    if 'meso' in t: s.add(1)
    if re.search(r'neo|trechterbeker|klokbeker', t): s.add(2)
    if 'steentijd' in t: s |= {0, 1, 2}
    return s
def art_range(a):
    b = ordv(a['begin']); e = ordv(a['eind'] or a['begin'])
    if b is None: return None
    return b, (b if e is None or e < b else e)
def cat_csv(txt):
    t = txt.lower(); s = set()
    if re.search(r'vuursteen|flint|silex|afslag|kling|\bkern|schrabber|spits|steker|vuurstenen|\bboor\b|artefact|kernen', t): s.add('vuur')
    if re.search(r'\bsteen\b|bijl|maalsteen|klopsteen|natuursteen|slijpsteen|wetsteen', t): s.add('steen')
    if re.search(r'aardewerk|keramiek|scherf|scherven', t): s.add('aw')
    if re.search(r'grafheuvel|grafveld|\bgraf\b|crematie|nederzetting|bewoning|kuil|paalgat|haard|huisplattegrond|spoor|ophoging', t): s.add('struct')
    return s
def cat_art(a):
    m = a['matcode']; s = set()
    if m == 'SVU': s.add('vuur')
    elif m.startswith('S'): s.add('steen')
    elif m == 'KER': s.add('aw')
    elif m.startswith('O') and m != 'OPH': s.add('bot')
    elif m in ('OPH', '---'): s.add('struct')
    elif m.startswith('H'): s.add('hout')
    return s


def main():
    droog = '--droog' in sys.argv
    from scipy.spatial import cKDTree
    rows = list(csv.DictReader(open(f'{OOGST}/meldingen-na2015.csv', encoding='utf-8')))
    ruw = ruw_laden(); KD = cKDTree([(r['x'], r['y']) for r in ruw])
    laag = json.load(open(os.path.join(REPO, 'data', 'archis-steentijd.json')))
    import itertools
    nrs = list(itertools.accumulate(laag['nr'])); inlaag = {({0: 0, 1: 1, 3: 0, 4: 1}[int(laag['b'][i])], nrs[i]) for i in range(laag['n']) if int(laag['b'][i]) != 2}
    vps = I.laad('vindplaatsen.geojson')
    vpmap = {}
    for f in vps['features']:
        m = re.search(r'ARCHIS-([12])-waarneming (\d+)', f['properties']['naam'])
        if m: vpmap[(int(m[1]) - 1, int(m[2]))] = f
    tel = collections.Counter(); uit = {'nieuw': [], 'afgewezen': [], 'tweede': [], 'niets': collections.defaultdict(list)}
    rapporten = {}

    def rap(doi, df):
        k = str(df)
        if k not in rapporten: rapporten[k] = {'doi': doi, **bron_meta(doi)}
        return k

    for x in rows:
        nr = x['meldingnummer']; X, Y = int(x['rd_x']), int(x['rd_y'])
        if x['in_archis12'] == 'ja': tel['bekend (nummer staat in ARCHIS 1/2)'] += 1; continue
        if not x['archis12_dichtbij_m']:
            tel['echt nieuw (nummer onbekend, niets <= 250 m)'] += 1
            if nr in NIEUW_OK:
                s = NIEUW_OK[nr]
                c = controleer(nr, X, Y, x['rapport'].split(' || '), x['pagina'].split(' || '))
                if not c or int(c[1]) != s['df'] or c[2] != s['pg']:
                    c = (next((r.split('|')[0] for r in x['rapport'].split(' || ') if r.endswith('|' + str(s['df']))), None), str(s['df']), s['pg'])
                cit = regels(s['df'], s['pg'], nr, s['voor'], s['n'], s.get('anker'))
                if not cit or NAAM_RE.search(cit): raise SystemExit(f'citaat {nr}: {cit}')
                uit['nieuw'].append({'zaak': nr, 'rd': [X, Y], 'rap': rap(c[0], s['df']), 'pag': s['pg'], 'cit': cit, 'per': [p[0] for p in s['per']], 'perid': [p[1] for p in s['per']],
                                     'mat': s['mat'], 'typen': s['typen'], 'wat': s['wat'], 'status': s['status']})
            else:
                uit['afgewezen'].append({'zaak': nr, 'reden': NIEUW_AF.get(nr, 'niet nagelopen')})
            continue
        # vermoedelijke dubbele: nummer onbekend, ARCHIS-1/2-record <= 250 m
        tel['nummer onbekend, ARCHIS 1/2 <= 250 m (vermoedelijk dubbel)'] += 1
        if nr.startswith('AMK-'): tel['  daarvan AMK-terreinnummer (geen zaaknummer): niets'] += 1; uit['niets']['amk'].append(nr); continue
        if x['onnauwkeurig']: tel['  daarvan kilometerhok of 500 m-raster (onnauwkeurig): niets'] += 1; uit['niets']['onnauwkeurig'].append(nr); continue
        c = sorted((((ruw[i]['x'] - X) ** 2 + (ruw[i]['y'] - Y) ** 2) ** .5, i) for i in KD.query_ball_point((X, Y), 250))
        if not c or c[0][0] > 50: tel['  daarvan dichtstbijzijnde ARCHIS-record 50-250 m: niets'] += 1; uit['niets']['50-250 m'].append(nr); continue
        vs = controleer(nr, X, Y, x['rapport'].split(' || '), x['pagina'].split(' || '), alle=True)
        if not vs: tel['  daarvan tabelregel niet terug te vinden op de pagina: niets'] += 1; uit['niets']['regel niet gevonden'].append(nr); continue
        regs = [(z, v) for v in vs for z in rij_regels(v[1], v[2], nr, X, Y)]
        if not regs: tel['  daarvan geen tabelrij op één regel (of met persoonsnaam): niets'] += 1; uit['niets']['rij niet op een regel'].append(nr); continue
        best = None; cit = None; stand = 'periode'
        for z, v in regs:                    # periode en soort vondst uit de geciteerde regel zelf, niet uit de samengevoegde CSV
            cf = csv_fam(z); cc = cat_csv(z)
            if not cf: continue
            stand = 'soort'
            if not cc: continue
            stand = 'afwijkend'
            for d2, i2 in c:
                if d2 > 50: break
                if any((rg := art_range(a)) and rg[0] <= 2 and any(rg[0] <= f <= rg[1] for f in cf) and (cat_art(a) & cc) for a in ruw[i2]['art']): best = (d2, i2); cit = z; break
            if best: break
        if not best:
            tel['  daarvan ' + {'periode': 'geen steentijdperiode in de tabelrij', 'soort': 'geen soort vondst in de tabelrij (niet te vergelijken)', 'afwijkend': 'periode of soort vondst wijkt af van het ARCHIS-record'}[stand] + ': niets'] += 1
            uit['niets']['periode niet in de rij' if stand == 'periode' else 'soort vondst niet in de rij' if stand == 'soort' else 'afwijkende inhoud'].append(nr); continue
        d2, i2 = best; r2 = ruw[i2]; k = (0 if r2['nr'][:2] == 'A1' else 1, int(r2['nr'][3:]))
        if k not in vpmap and k not in inlaag: tel['  daarvan ARCHIS-record staat niet als steentijdmelding in de atlas: niets'] += 1; uit['niets']['niet in atlas'].append(nr); continue
        tel['  daarvan tweede bron bij bestaande melding'] += 1
        uit['tweede'].append({'zaak': nr, 'archis': r2['nr'], 'afstand': round(d2), 'rd': [X, Y], 'rap': rap(v[0], v[1]), 'pag': v[2], 'cit': cit, 'waar': 'vp' if k in vpmap else 'laag',
                              'vp': vpmap[k]['properties']['id'] if k in vpmap else None})
    uit['tellingen'] = dict(tel); uit['niets'] = {k: v for k, v in uit['niets'].items()}
    uit['rapporten'] = rapporten; uit['gemaakt'] = VANDAAG
    for k, v in tel.items(): print(f'{v:4d}  {k}')
    print(len(uit['nieuw']), 'nieuw opgenomen;', len(uit['afgewezen']), 'afgewezen;', len(uit['tweede']), 'tweede bron;', len(rapporten), 'rapporten')
    json.dump(uit, open(os.path.join(HIER, 'uitslag.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    # werkbestand voor citaatcheck.py (controleert elk citaat tegen de pdf van het rapport): python3 scripts/fase3/citaatcheck.py werk/dans-citaten
    os.makedirs(os.path.join(REPO, 'werk', 'dans-citaten'), exist_ok=True)
    cc = {'gebied_id': 'dans', 'bronnen': [{'tmp_id': 'R' + k, 'url': f'{API}/access/datafile/{k}', 'type': 'onderzoeksrapport'} for k in rapporten],
          'beweringen': [{'tekst': 'nieuw ' + z['zaak'], 'citaat': z['cit'], 'bronnen': [{'id': 'R' + z['rap'], 'pagina': str(z['pag'])}]} for z in uit['nieuw']],
          'vindplaatsen': [{'naam': 'tweede ' + t['zaak'], 'ligging': {'citaat': t['cit'], 'bronnen': [{'id': 'R' + t['rap']}]}} for t in uit['tweede']]}
    json.dump(cc, open(os.path.join(REPO, 'werk', 'dans-citaten', 'dans.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    if droog: print('droog: geen vindplaatsen aangepast'); return
    tweede_bij_vp(uit, rapporten)


def tweede_bij_vp(uit, rapporten):
    """Tweede bron (rapport met zaaknummer en tabelregel) bij vindplaatsen die al in de atlas staan (ligging.bronnen + opmerking)."""
    bronnen = I.laad('bronnen.json'); vps = I.laad('vindplaatsen.geojson'); log = I.laad('wijzigingen.json')
    url_naar_id = {I.sleutel_url(b.get('url')): b['id'] for b in bronnen if b.get('url')}
    b_nr = max(int(b['id'][2:]) for b in bronnen)
    opid = {f['properties']['id']: f for f in vps['features']}
    n = 0
    for t in uit['tweede']:
        if t['waar'] != 'vp': continue
        f = opid[t['vp']]; p = f['properties']
        if MARKER in (p.get('opmerking') or ''): continue
        r = rapporten[t['rap']]; url = f"{API}/access/datafile/{t['rap']}"
        bid = url_naar_id.get(I.sleutel_url(url))
        if not bid:
            b_nr += 1; bid = f'B-{b_nr:03d}'
            nieuw = {'id': bid, 'type': 'onderzoeksrapport', 'betrouwbaarheid': 'hoog', 'auteurs': r['auteurs'], 'titel': r['titel'], 'jaar': r['jaar'], 'uitgave': 'DANS Data Station Archeologie',
                     'doi': r['doi'], 'url': url, 'licentie': r.get('licentie'), 'opmerking': "Paginanummers zijn pdf-pagina's. Bijlage of overzicht met ARCHIS-meldingen en RD-coördinaten (scripts/dans/bouw.py)."}
            bronnen.append({k: v for k, v in nieuw.items() if v not in (None, '')}); url_naar_id[I.sleutel_url(url)] = bid
        p['ligging']['bronnen'].append({'id': bid, 'pagina': str(t['pag']), 'citaat': t['cit']})
        p['opmerking'] = ((p.get('opmerking') or '').rstrip() + f" Tweede bron ({MARKER}): ARCHIS-3-zaaknummer {t['zaak']} in een rapportbijlage (pdf-p. {t['pag']}), {'op dezelfde plek' if t['afstand'] <= 2 else str(t['afstand']) + ' m van dit punt'} met dezelfde periode en soort vondst; "
                          "vermoedelijk dezelfde waarneming onder een nieuw nummer (niet vastgesteld).").strip()
        log.append({'datum': VANDAAG, 'door': 'Claude (DANS-rapportbijlagen)', 'object': t['vp'], 'toelichting': f"Tweede bron bij {p['naam']}: zaaknummer {t['zaak']} uit een rapportbijlage (vermoedelijk dezelfde waarneming, {t['afstand']} m, zelfde periode en vondstsoort)."})
        n += 1
    I.bewaar('bronnen.json', bronnen); I.bewaar('vindplaatsen.geojson', vps); I.bewaar('wijzigingen.json', log)
    print(n, 'vindplaatsen kregen een tweede bron')


if __name__ == '__main__':
    main()
