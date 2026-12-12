"""Fase 3: ARCHIS-vondstmeldingen uit open DANS-rapporten ruimtelijk snijden met de gebiedsvlakken (versie 1.17.0).

Waarom: zoeken op naam mist veel (zie CHANGELOG 1.16.0). Bureau- en landschapsrapporten hebben bijlagen met
ARCHIS-meldingen of -waarnemingen mét RD-coordinaten, periode en vondstsoort. Dit script haalt zulke tabellen uit
open pdf's en snijdt ze met alle categorie-1-gebieden en de al uitgewerkte gebieden (binnen het vlak of <= 100 m).

Stappen (elk herhaalbaar; alles staat in werk/meldingen/, niet in git):
  zoek    DANS-API (archaeology.datastations.nl/api/search) -> werk/meldingen/kandidaten.json
  haal    pdf ophalen (tijdelijk in werk/meldingen/pdf/), tabelregels eruit halen (pdftotext -layout),
          pdf daarna weggooien (--bewaar houdt hem), manifest.json onthoudt wat al gedaan is
  archis1 de open ARCHIS-1-database (DANS Archis - versie 1, 2002) inlezen: steentijdwaarnemingen met RD-coordinaten
  archis2 de open ARCHIS-2-database (DANS Archis - versie 2, RCE, 2002-2015, CC0) inlezen: tabellen waarnemingen, vondsten en plaatsen
  snijd   meldingen.csv ontdubbelen op meldingnummer en snijden -> treffers.csv
  alles   zoek + haal + snijd

Gebruik:
  python3 scripts/fase3/meldingen.py zoek
  python3 scripts/fase3/meldingen.py haal --max 200 --tijd 1800
  python3 scripts/fase3/meldingen.py archis1
  python3 scripts/fase3/meldingen.py archis2
  python3 scripts/fase3/meldingen.py snijd
  python3 scripts/fase3/meldingen.py haal --bestand 996921 --max 1   (een bepaald datafile)
  python3 scripts/fase3/meldingen.py haal --doi 10.17026/DANS-ZRD-NRFE   (alle pdf's van een dataset)

Een tabelregel is: meldingnummer, RD-x, RD-y (zes cijfers, RD-bereik) op een regel, met voortzetting op de volgende regels
(wrapped cellen). Elke regel krijgt bron (DOI, datafile, rapport), pagina en de letterlijke regel als citaat.
Een rapport zonder zulke regels wordt in het manifest gemarkeerd (0 regels), dat is geen bewijs dat er niets ligt.
Steentijd = periodecode PALEO*/MESO*/NEO* of een woord als paleolithicum/mesolithicum/neolithicum/steentijd, of
ongedateerde vuursteen (geen periodecode in de regel). Niets wordt afgeleid: alleen wat in de tabelregel staat.
"""
import argparse, csv, json, os, re, subprocess, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
MAP = os.path.join(REPO, 'werk', 'meldingen')
PDF = os.path.join(MAP, 'pdf')
API = 'https://archaeology.datastations.nl/api'
UA = {'User-Agent': 'steentijdatlas-bronnenonderzoek/1.0 (open-data-project)'}
MAX_MB = 150
MIN_KB = 400

REGIOS = ['Drenthe', 'Veluwe', 'Gelderland', 'Overijssel', 'Noord-Brabant', 'Limburg', 'Utrecht', 'Gooi', 'Friesland', 'Groningen', 'Utrechtse Heuvelrug', 'Kempen', 'Peel']
TERMEN = ['bijlage ARCHIS waarnemingen vondstmeldingen', 'bureauonderzoek', 'landschap archeologie cultuurhistorie', 'archeologische verwachtings- en beleidskaart',
          'archeologische waardenkaart', 'onderzoeksgebieden aardkundige cultuurhistorische archeologische waarden', 'karterend onderzoek', 'natuurterrein archeologie inventarisatie']
# rapporten waarvan de titel op een gebiedsbrede inventarisatie wijst, gaan eerst (gewicht)
SLEUTEL = [(re.compile(r'onderzoeksgebieden'), 12), (re.compile(r'beleidskaart|verwachtingskaart|waardenkaart|verwachtings'), 5), (re.compile(r'aardkundig|cultuurhistorisch|landschap'), 4),
           (re.compile(r'natuur|heide|stuif|duin|zand|veld|bos|terrein|oefen|park'), 2), (re.compile(r'bureauonderzoek|waarneming|vondstmelding|inventarisatie|kartering|bijlage'), 1)]


def score(v):
    t = (v['rapport'] + ' ' + v['naam']).lower()
    return sum(w * len(r.findall(t)) for r, w in SLEUTEL)


def get(url, tries=3):
    for i in range(tries):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40).read()
        except Exception:
            if i == tries - 1: raise
            time.sleep(2 + 3 * i)


def laad_json(fn, std):
    p = os.path.join(MAP, fn)
    return json.load(open(p, encoding='utf-8')) if os.path.exists(p) else std


def bewaar_json(fn, d):
    os.makedirs(MAP, exist_ok=True)
    tmp = os.path.join(MAP, fn + '.tmp')
    json.dump(d, open(tmp, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    os.replace(tmp, os.path.join(MAP, fn))


# ---------------------------------------------------------------- zoek
EXTRA = ['Onderzoeksgebieden Beekdalen bureauonderzoek aardkundige cultuurhistorische archeologische waarden', 'Onderzoeksgebieden bureauonderzoek Drenthe RAAP',
         'Onderzoeksgebieden Mantingerzand Mantingerbos Oude Diep', 'Onderzoeksgebieden Tusschenwater', 'Onderzoeksgebieden Veluwe', 'Onderzoeksgebieden Overijssel',
         'Onderzoeksgebieden Noord-Brabant natuur', 'Onderzoeksgebieden Limburg natuur', 'Onderzoeksgebieden Utrechtse Heuvelrug', 'Onderzoeksgebieden Gooi',
         'Landschapsvisie Drenthe cultuurhistorische inventarisatie', 'cultuurhistorische inventarisatie landschap archeologie', 'archeologische inventarisatie natuurterrein',
         'Staatsbosbeheer archeologie bureauonderzoek', 'Natuurmonumenten archeologie inventarisatie', 'Het Drentse Landschap archeologie', 'Defensie oefenterrein archeologie inventarisatie',
         'Natura 2000 archeologie cultuurhistorie', 'Nationaal Park archeologie inventarisatie', 'archeologische beleidskaart', 'Archeologische Monumentenkaart actualisatie',
         'steentijd vindplaatsen inventarisatie', 'mesolithische vindplaatsen overzicht', 'Laat-Paleolithicum vindplaatsen overzicht', 'jachtkampen steentijd kartering',
         'archeologisch onderzoek landgoed bureauonderzoek', 'bosbouw archeologie bureauonderzoek', 'ruilverkaveling archeologie inventarisatie', 'landinrichting archeologie bureauonderzoek',
         'leidingtracé Drenthe bureauonderzoek bijlage', 'leidingtracé Veluwe bureauonderzoek bijlage', 'windpark Drenthe archeologie bureauonderzoek', 'zonnepark Drenthe archeologie bureauonderzoek']


def vragen():
    """Zoekvragen: regio x term, gemeente x term en gebiedsnamen van de categorie-1-gebieden."""
    geb = json.load(open(os.path.join(REPO, 'data', 'gebieden.geojson'), encoding='utf-8'))
    c1 = [f['properties'] for f in geb['features'] if f['properties'].get('categorie') == 'cat1']
    gem = sorted({g.strip() for p in c1 for g in re.split(r'[,/]', str(p.get('gemeente') or '')) if g.strip() and g.strip() != 'None'})
    gem = [re.sub(r'\s*\(.*\)', '', g) for g in gem]
    q = []
    for r in REGIOS:
        for t in TERMEN: q.append(f'{r} {t}')
    for g in gem:
        for t in ('bureauonderzoek', 'bijlage ARCHIS waarnemingen vondstmeldingen', 'landschap archeologie'): q.append(f'{g} {t}')
    for p in c1:
        n = re.sub(r'\s*\(.*\)', '', p['naam'])
        q.append(n)
    return list(dict.fromkeys(EXTRA + q))


def zoek(args):
    kand = laad_json('kandidaten.json', {})
    gedaan = set(laad_json('zoekvragen.json', []))
    n_nieuw = 0
    for q in vragen():
        if q in gedaan: continue
        for start in range(0, args.paginas * 100, 100):
            url = f'{API}/search?q={urllib.parse.quote(q)}&type=file&per_page=100&start={start}'
            try:
                d = json.loads(get(url))['data']
            except Exception as e:
                print('fout', q, e); break
            for i in d['items']:
                if i.get('file_content_type') != 'application/pdf' or i.get('restricted'): continue
                kb = i['size_in_bytes'] / 1024
                if kb < MIN_KB or kb > MAX_MB * 1024: continue
                fid = str(i['file_id'])
                if fid not in kand:
                    kand[fid] = {'file_id': fid, 'naam': i['name'], 'kb': round(kb), 'rapport': i['dataset_name'],
                                 'doi': i['dataset_persistent_id'].replace('doi:', ''), 'jaar': (i.get('published_at') or '')[:4],
                                 'vraag': q}
                    n_nieuw += 1
            if start + 100 >= d['total_count'] or not d['items']: break
        gedaan.add(q)
        bewaar_json('kandidaten.json', kand); bewaar_json('zoekvragen.json', sorted(gedaan))
    print(f'{len(kand)} kandidaten (+{n_nieuw} nieuw)')


# ---------------------------------------------------------------- tabelregels
RD_X = (10000, 280000); RD_Y = (300000, 625000)
NUM = r'\d{5,7}(?:[.,]\d{1,3})?'
RIJ_A = re.compile(r'^\s{0,8}(\d{4,11})\s+(' + NUM + r')\s+(' + NUM + r')(?=\s|$)(.*)$')
RIJ_B = re.compile(r'^\s{0,8}(\d{4,11})\b(.{0,150}?)(?<!\d)(\d{5,6})\s*[/,;]?\s*(\d{6})(?=\s|$)(.*)$')
CODE = re.compile(r'\b(?:PALEO|MESO|NEO)[A-Z]{0,4}\b')
WOORD = re.compile(r'pal(?:a|ae)o?lithic|meso\s?lithic|neo\s?lithic|steentijd|trechterbeker|klokbeker|enkelgraf|hamburg|federmesser|ahrensburg|swifterbant|vlaardingen|michelsberg|hunebed|megaliet', re.I)
VUURSTEEN = re.compile(r'vuursteen|silex|flint', re.I)
PERCODE = re.compile(r'\b[A-Z]{3,8}\s?-\s?[A-Z]{2,8}\b')


def getal(s):
    return float(s.replace(',', '.'))


def parse_tekst(tekst):
    """Geeft lijst regels {id, x, y, rest, cellen, citaat, pagina} uit pdftotext -layout."""
    rijen = []
    for pnr, pagina in enumerate(tekst.split('\f'), 1):
        lijnen = pagina.split('\n')
        i = 0
        while i < len(lijnen):
            L = lijnen[i]
            m = RIJ_A.match(L)
            x = y = None
            if m:
                x, y, rest = getal(m.group(2)), getal(m.group(3)), m.group(4)
            else:
                m2 = RIJ_B.match(L)
                if m2: x, y, rest = float(m2.group(3)), float(m2.group(4)), m2.group(2) + '  ' + m2.group(5)
            if x is not None and RD_X[0] <= x <= RD_X[1] and RD_Y[0] <= y <= RD_Y[1]:
                nr = m.group(1) if m else m2.group(1)
                # voortzetting: ingesprongen regels direct eronder
                reg = [L]; j = i + 1
                while j < len(lijnen) and len(reg) < 14 and lijnen[j].strip() and re.match(r'^\s{8,}\S', lijnen[j]) and not RIJ_A.match(lijnen[j]):
                    reg.append(lijnen[j]); j += 1
                # cellen op kolompositie van de eerste regel
                starts = [mm.start() for mm in re.finditer(r'(?<=\s{2})\S|^\S', L)]
                starts = [s for s in starts if s == 0 or L[s - 2:s] == '  '] or [0]
                cellen = []
                for k, s in enumerate(starts):
                    e = starts[k + 1] if k + 1 < len(starts) else None
                    delen = [(r[s:e] if e else r[s:]).strip() for r in reg]
                    cellen.append(' '.join(d for d in delen if d))
                volledig = ' '.join(re.sub(r'\s+', ' ', r.strip()) for r in reg)
                rijen.append({'id': nr, 'x': x, 'y': y, 'cellen': cellen, 'rest': re.sub(r'\s+', ' ', ' '.join(r.strip() for r in reg)),
                              'citaat': ' | '.join(cellen) if len(cellen) > 1 else volledig, 'pagina': pnr})
                i = j
            else:
                i += 1
    return rijen


def steentijd(rij):
    """Klasse van de regel: 'steentijd' (periodecode of woord), 'vuursteen-ongedateerd' of None."""
    t = rij['rest']
    if CODE.search(t) or WOORD.search(t): return 'steentijd'
    if VUURSTEEN.search(t) and not PERCODE.search(t): return 'vuursteen-ongedateerd'
    return None


def periodes(t):
    return '; '.join(dict.fromkeys(re.sub(r'\s', '', c) for c in PERCODE.findall(t)))


def haal_een(fid, k, bewaar):
    os.makedirs(PDF, exist_ok=True)
    fn = os.path.join(PDF, fid + '.pdf')
    try:
        if not os.path.exists(fn) or os.path.getsize(fn) == 0:
            r = subprocess.run(['curl', '-sfL', '--max-time', '240', '--retry', '1', '-A', UA['User-Agent'], '-o', fn + '.deel', f'{API}/access/datafile/{fid}'], timeout=300)
            if r.returncode != 0: raise RuntimeError(f'curl {r.returncode}')
            os.replace(fn + '.deel', fn)
        t = subprocess.run(['pdftotext', '-q', '-layout', fn, '-'], capture_output=True, text=True, timeout=300).stdout
    except Exception as e:
        return fid, None, str(e)[:100]
    finally:
        for z in (fn, fn + '.deel'):
            if not bewaar and os.path.exists(z): os.remove(z)
    rijen = parse_tekst(t)
    for r in rijen: r['klasse'] = steentijd(r)
    return fid, rijen, None


def voeg_doi_toe(kand, dois):
    """Alle open pdf's van de opgegeven DANS-datasets (doi) als kandidaat opnemen."""
    for doi in dois:
        d = json.loads(get(f'{API}/datasets/:persistentId/?persistentId=doi:{doi}'))['data']
        titel = d['latestVersion']['metadataBlocks']['citation']['fields'][0]['value']
        for f in d['latestVersion']['files']:
            df = f['dataFile']
            if f.get('restricted') or df.get('contentType') != 'application/pdf': continue
            kand.setdefault(str(df['id']), {'file_id': str(df['id']), 'naam': df['filename'], 'kb': round(df['filesize'] / 1024), 'rapport': titel,
                                            'doi': doi, 'jaar': (d['latestVersion'].get('releaseTime') or '')[:4], 'vraag': 'doi'})
    bewaar_json('kandidaten.json', kand)


def haal(args):
    kand = laad_json('kandidaten.json', {})
    if args.doi: voeg_doi_toe(kand, args.doi)
    man = laad_json('manifest.json', {})
    out = os.path.join(MAP, 'ruw.jsonl')
    if args.doi: lijst = [v for v in kand.values() if v['doi'] in args.doi]
    elif args.bestand: lijst = [kand[f] for f in args.bestand if f in kand] or [{'file_id': f, 'naam': '', 'kb': 0, 'rapport': '', 'doi': '', 'jaar': ''} for f in args.bestand]
    else:
        lijst = [v for f, v in kand.items() if f not in man]
        lijst.sort(key=lambda v: (-score(v), v['kb']))
    lijst = lijst[:args.max]
    t0 = time.time(); n = 0; nm = 0
    from concurrent.futures import as_completed
    ex = ThreadPoolExecutor(args.threads)
    futs = {ex.submit(haal_een, v['file_id'], v, args.bewaar): v for v in lijst}
    try:
        for f in as_completed(futs, timeout=max(30, args.tijd)):
            v = futs[f]
            try: fid, rijen, fout = f.result()
            except Exception as e: fid, rijen, fout = v['file_id'], None, str(e)[:100]
            n += 1
            if rijen is None:
                man[fid] = {'status': 'fout', 'fout': fout}; continue
            with open(out, 'a', encoding='utf-8') as o:
                for r in rijen:
                    r.update({'datafile': fid, 'doi': v['doi'], 'rapport': v['rapport'], 'bestand': v['naam'], 'jaar': v['jaar']})
                    o.write(json.dumps(r, ensure_ascii=False) + '\n')
            nm += len(rijen)
            man[fid] = {'status': 'ok', 'regels': len(rijen), 'steentijd': sum(1 for r in rijen if r['klasse']), 'rapport': v['rapport'][:100]}
            if n % 10 == 0: bewaar_json('manifest.json', man)
    except Exception as e:
        print('tijdslimiet of fout:', type(e).__name__)
    ex.shutdown(wait=False, cancel_futures=True)
    bewaar_json('manifest.json', man)
    print(f'{n} rapporten verwerkt, {nm} tabelregels; manifest: {len(man)} rapporten')


# ---------------------------------------------------------------- archis1
# De open DANS-dataset "Archis - versie 1" (Brandt & Wiemer 2002, doi 10.17026/DANS-ZAT-AZ7M) bevat de nationale ARCHIS-1-database
# (stand 1-6-2002) als pipe-gescheiden tekstbestanden: waarnemingen met RD-coordinaten en artefacten met ABR-codes. Open, zonder inlog.
# Wij lezen alleen waarnemingsnummer, kaartblad, coordinaten, precisie, toponiem en de artefactregels; namen van vinders en melders
# in dezelfde bestanden worden niet gelezen en komen nergens terecht.
A1_DOI = '10.17026/DANS-ZAT-AZ7M'
A1_BESTANDEN = {'waarneming': 1246095, 'artefacten': 1246065, 'lokatie': 1246096, 'algemeen': 1246100, 'periode': 1246090, 'matcat': 1246137, 'cultuur': 1246067, 'complextype': 1246078}
STEEN = re.compile(r'^(PALEO|MESO|NEO)')


def a1_lees(naam):
    d = os.path.join(MAP, 'archis1'); os.makedirs(d, exist_ok=True)
    fn = os.path.join(d, f'{A1_BESTANDEN[naam]}.txt')
    if not os.path.exists(fn) or os.path.getsize(fn) == 0:
        r = subprocess.run(['curl', '-sfL', '--max-time', '300', '-o', fn, f'{API}/access/datafile/{A1_BESTANDEN[naam]}'], timeout=330)
        if r.returncode != 0: raise RuntimeError('download ' + naam)
    return [l.rstrip('\n').rstrip('|').split('|') for l in open(fn, encoding='latin-1')]


def archis1(args):
    """ARCHIS-1-waarnemingen met steentijdartefacten -> werk/meldingen/ruw-archis1.jsonl (zelfde regelvorm als ruw.jsonl)."""
    ref = {n: {r[0]: r for r in a1_lees(n)} for n in ('algemeen', 'periode', 'matcat', 'cultuur')}
    lok = {(int(r[0]), int(r[1])): r for r in a1_lees('lokatie')}
    art = {}
    for r in a1_lees('artefacten'):
        if STEEN.match(r[8]) or (r[4] == 'SVU' and r[8] == 'XXX'): art.setdefault(r[0], []).append(r)
    n = 0
    out = open(os.path.join(MAP, 'ruw-archis1.jsonl'), 'w', encoding='utf-8')
    for w in a1_lees('waarneming'):
        nr = w[0]
        if nr not in art: continue
        x, y, prec = int(w[3]), int(w[4]), w[5]
        l = lok.get((x, y))
        gem, plaats = (l[4].title(), l[3].title()) if l else ('', '')
        its, cit_items, steen, struct = [], {}, False, []
        for a in sorted(art[nr], key=lambda a: int(a[1])):
            mat = ref['matcat'].get(a[4], [a[4], a[4]])[1].lower().split('/')[0].split(',')[0]
            typ = ref['algemeen'].get(a[5], [a[5], a[5]])[1].lower()
            per = a[8] if a[8] == a[9] or not a[9] else f'{a[8]}-{a[9]}'
            per = f'{a[8]}-{a[9]}' if a[9] else f'{a[8]}-{a[8]}'
            tekst = f"{a[2]}x {mat} ({typ}; {per})"
            its.append(tekst); cit_items[tekst] = '|'.join(a[:19])
            struct.append({'n': int(a[2]), 'matcode': a[4], 'materiaal': ref['matcat'].get(a[4], [a[4], a[4]])[1], 'algcode': a[5], 'type': ref['algemeen'].get(a[5], [a[5], a[5]])[1],
                           'begin': a[8], 'eind': a[9] or a[8], 'lijn': '|'.join(a[:19])})
            if STEEN.match(a[8]): steen = True
        cul = sorted({ref['cultuur'][a[18]][1] for a in art[nr] if len(a) > 18 and a[18] in ref['cultuur'] and a[18] not in ('---', 'XXX')})
        klasse = 'steentijd' if steen else 'vuursteen-ongedateerd'
        rest = f"{nr} {x} {y} {gem} {plaats} " + ', '.join(its)
        cit = '|'.join(w[:7])
        out.write(json.dumps({'id': nr, 'x': float(x), 'y': float(y), 'precisie': prec, 'cellen': [nr, str(x), str(y), gem, plaats, ', '.join(its)], 'rest': rest, 'citaat': cit,
                              'cit_items': cit_items, 'art': struct, 'culturen': cul, 'klasse': klasse, 'pagina': '', 'datafile': str(A1_BESTANDEN['waarneming']), 'doi': A1_DOI,
                              'rapport': 'Archis - versie 1', 'bestand': 'archis_waarn00127_unl.txt', 'jaar': '2002', 'bron': 'archis1',
                              'datafile_art': str(A1_BESTANDEN['artefacten'])}, ensure_ascii=False) + '\n')
        n += 1
    out.close()
    print(f'{n} ARCHIS-1-waarnemingen met steentijdartefacten (ruw-archis1.jsonl)')


# ---------------------------------------------------------------- archis2
# De open DANS-dataset "Archis - versie 2" (RCE, periode 2002-2015, doi 10.17026/DANS-Z59-VTS9, CC0 1.0) bevat de ARCHIS-2-database als csv:
# waarnemingen (RD-coordinaten), vondsten (per waarneming: aantal, materiaal, ABR-code, begin- en eindperiode) en verwijzingstabellen.
# Wij lezen alleen waarnemingsnummer, objectcode, kaartblad, coordinaten, toponiem, plaats-id, en de vondstregels. De tabel waarnemingen
# heeft verwijzingen (id's) naar vinders, melders en beschrijvers en een vrije beschrijving: die kolommen worden niet gebruikt en nergens bewaard.
# De tabellen meldingen (ongecontroleerde vondstmeldingen, met namen en adressen) en voorwerpen worden bewust niet gebruikt.
# De dataset heeft geen precisiekolom: de nauwkeurigheid van het punt is dus onbekend (zie docs/MELDINGEN.md).
A2_DOI = '10.17026/DANS-Z59-VTS9'
A2_BESTANDEN = {'waarnemingen': 1668440, 'vondsten': 1668428, 'cg_ref_codes': 1668429, 'plaatsen': 1668459}


def a2_open(naam):
    """Open een ARCHIS-2-bestand (csv of csv.gz) in werk/meldingen/archis2/; ontbreekt het, dan eerst downloaden."""
    import gzip
    d = os.path.join(MAP, 'archis2'); os.makedirs(d, exist_ok=True)
    fn = os.path.join(d, naam + '.csv')
    if os.path.exists(fn + '.gz'): return gzip.open(fn + '.gz', 'rt', encoding='latin-1', newline='')
    if not os.path.exists(fn) or os.path.getsize(fn) == 0:
        r = subprocess.run(['curl', '-sfL', '--max-time', '600', '-o', fn, f'{API}/access/datafile/{A2_BESTANDEN[naam]}'], timeout=660)
        if r.returncode != 0: raise RuntimeError('download ' + naam)
    return open(fn, encoding='latin-1', newline='')


def a2_inpakken():
    """Grote csv's na gebruik gecomprimeerd bewaren (alleen gzip, geen andere bewerking)."""
    import gzip, shutil
    d = os.path.join(MAP, 'archis2')
    for n in ('waarnemingen', 'vondsten'):
        fn = os.path.join(d, n + '.csv')
        if os.path.exists(fn):
            with open(fn, 'rb') as a, gzip.open(fn + '.gz', 'wb', compresslevel=6) as b: shutil.copyfileobj(a, b)
            os.remove(fn)


def a2_q(v):
    """Veld zoals in het csv-bestand: cijfers zonder, tekst met aanhalingstekens."""
    return v if re.fullmatch(r'-?\d+(\.\d+)?', v) else '"' + v + '"'


def archis2(args):
    """ARCHIS-2-waarnemingen met steentijdvondsten -> werk/meldingen/ruw-archis2.jsonl (zelfde regelvorm als ruw-archis1.jsonl)."""
    csv.field_size_limit(10 ** 9)
    ref = {}
    for r in csv.DictReader(a2_open('cg_ref_codes')): ref.setdefault(r['rv_domain'], {})[r['rv_low_value']] = r['rv_meaning']
    plaats = {r['id']: r['naam'] for r in csv.DictReader(a2_open('plaatsen'))}
    vond = {}
    for r in csv.DictReader(a2_open('vondsten')):
        b = r['pre_code_begin_algemeen']
        if STEEN.match(b) or (r['materiaal'] == 'SVU' and b in ('XXX', '---', '')): vond.setdefault(r['wng_nr'], []).append(r)
    n = n_geen = 0
    out = open(os.path.join(MAP, 'ruw-archis2.jsonl'), 'w', encoding='utf-8')
    for w in csv.DictReader(a2_open('waarnemingen')):
        nr = w['nr']
        if nr not in vond: continue
        try: x, y = float(w['x']), float(w['y'])
        except ValueError: n_geen += 1; continue
        if not (RD_X[0] <= x <= RD_X[1] and RD_Y[0] <= y <= RD_Y[1]): n_geen += 1; continue
        its, cit_items, struct, steen = [], {}, [], False
        for a in sorted(vond[nr], key=lambda a: int(a['id'])):
            mat = ref['MATERIAAL'].get(a['materiaal'], a['materiaal']).lower().split('/')[0].split(',')[0]
            typ = ref['CODERING ALGEMEEN'].get(a['algemene_codering'], a['algemene_codering'])
            begin, eind = a['pre_code_begin_algemeen'], a['pre_code_eind_algemeen'] or a['pre_code_begin_algemeen']
            lijn = ','.join(a2_q(a[k]) for k in ('id', 'wng_nr', 'cpx_id', 'pre_code_eind_algemeen', 'pre_code_begin_algemeen', 'voorlopig_cpx_type', 'cultuur', 'aantal_vondsten',
                                                 'materiaal', 'algemene_codering', 'specifieke_codering', 'toestand'))
            tekst = f"{a['aantal_vondsten']}x {mat} ({typ.lower()}; {begin}-{eind})"
            its.append(tekst); cit_items[tekst] = lijn
            struct.append({'n': int(a['aantal_vondsten'] or 0), 'matcode': a['materiaal'], 'materiaal': ref['MATERIAAL'].get(a['materiaal'], a['materiaal']), 'algcode': a['algemene_codering'],
                           'type': typ, 'begin': begin, 'eind': eind, 'lijn': lijn, 'cultuur': a['cultuur']})
            if STEEN.match(begin): steen = True
        cul = sorted({ref['CULTUUR'].get(a['cultuur'], '') for a in vond[nr] if a['cultuur'] not in ('---', 'XXX', '')} - {''})
        klasse = 'steentijd' if steen else 'vuursteen-ongedateerd'
        top = w['toponiem']
        pl = plaats.get(w['pls_id'], '')
        # citaat: delen van de tabelrij; kolommen met id's van personen en de vrije tekst zijn weggelaten
        cit = f"{nr},{w['pls_id']},{a2_q(w['objectcode'])},{a2_q(w['kaartblad'])} ... {w['x']},{w['y']}" + (f",{a2_q(top)}" if top else '')
        out.write(json.dumps({'id': nr, 'x': x, 'y': y, 'precisie': None, 'cellen': [nr, w['x'], w['y'], '', pl, ', '.join(its)], 'rest': f"{nr} {w['x']} {w['y']} {pl} " + ', '.join(its),
                              'citaat': cit, 'cit_items': cit_items, 'art': struct, 'culturen': cul, 'klasse': klasse, 'pagina': '', 'datafile': str(A2_BESTANDEN['waarnemingen']), 'doi': A2_DOI,
                              'rapport': 'Archis - versie 2', 'bestand': 'waarnemingen.csv', 'jaar': '2015', 'bron': 'archis2',
                              'datafile_art': str(A2_BESTANDEN['vondsten'])}, ensure_ascii=False) + '\n')
        n += 1
    out.close()
    if not args.bewaar: a2_inpakken()
    print(f'{n} ARCHIS-2-waarnemingen met steentijdvondsten (ruw-archis2.jsonl); {n_geen} zonder bruikbare RD-coordinaat overgeslagen')


# ---------------------------------------------------------------- snijd
def snijd(args):
    from pyproj import Transformer
    from shapely.geometry import shape, Point
    from shapely.ops import transform as shapely_transform
    tr = Transformer.from_crs('EPSG:4326', 'EPSG:28992', always_xy=True).transform
    # ontdubbelen op meldingnummer: per nummer de regel met de meeste tekst; bronnen blijven genoteerd
    per = {}
    n_ruw = 0
    regels = list(open(os.path.join(MAP, 'ruw.jsonl'), encoding='utf-8'))
    for fn in ('ruw-archis1.jsonl', 'ruw-archis2.jsonl'):
        if os.path.exists(os.path.join(MAP, fn)): regels += list(open(os.path.join(MAP, fn), encoding='utf-8'))
    recs = []
    for l in regels:
        r = json.loads(l); n_ruw += 1
        r['sleutel'] = {'archis1': 'A1-', 'archis2': 'A2-'}.get(r.get('bron'), '') + r['id']   # ARCHIS 1 en 2 hebben een eigen voorvoegsel; rapportregels het gewone nummer
        r['bronnen'] = [f"{r['doi']}|{r['datafile']}|{r['pagina']}"]
        recs.append(r)
    # ARCHIS 2 gaat voor: dezelfde waarneming in ARCHIS 1 (zelfde nummer) of in een rapportbijlage (zelfde nummer, binnen 150 m) valt weg; de bron blijft genoteerd
    a1 = {r['id']: r for r in recs if r.get('bron') == 'archis1'}
    a2 = {r['id']: r for r in recs if r.get('bron') == 'archis2'}
    uit_a2 = set()
    for nr, r in a2.items():
        o = a1.get(nr)
        if o:
            r['bronnen'] += o['bronnen']
            if o.get('precisie') == '0' and (o['x'], o['y']) == (r['x'], r['y']): uit_a2.add(nr)   # ARCHIS 1: alleen het kilometerhok bekend: telt niet
        if nr not in a1 and r['x'] % 500 == 0 and r['y'] % 500 == 0: uit_a2.add(nr)                  # geen precisie bekend en een rond hokpunt: telt niet
    n_samen = 0
    for r in recs:
        if r.get('bron') in ('archis1', 'archis2'): continue
        o = a2.get(r['id'])
        if o and abs(o['x'] - r['x']) < 150 and abs(o['y'] - r['y']) < 150: r['weg'] = True; o['bronnen'] += r['bronnen']; n_samen += 1
    for r in recs:
        if r.get('bron') == 'archis1' and r['id'] in a2: r['weg'] = True; n_samen += 1
    per = {}
    for r in recs:
        if r.get('weg'): continue
        k = r['sleutel']
        if r.get('bron') == 'archis2' and r['id'] in uit_a2: r['klasse'] = None; r['uitgesloten'] = 'kilometerhok of rond hokpunt'
        if k in per:
            o = per[k]
            if r['bronnen'][0] not in o['bronnen']: o['bronnen'].append(r['bronnen'][0])
            if len(r['rest']) > len(o['rest']) and abs(r['x'] - o['x']) < 50 and abs(r['y'] - o['y']) < 50: r['bronnen'] = o['bronnen']; per[k] = r
            continue
        per[k] = r
    print(f"ARCHIS 2: {len(a2)} steentijd-/vuursteenwaarnemingen, {len(uit_a2)} zonder bruikbare precisie weggelaten, {n_samen} dubbele regels (ARCHIS 1 of rapport) samengevoegd")
    kolommen = ['meldingnummer', 'rd_x', 'rd_y', 'klasse', 'periode', 'vondstsoort', 'doi', 'datafile', 'rapport', 'rapportbestand', 'pagina', 'overige_bronnen', 'citaat']
    with open(os.path.join(MAP, 'meldingen.csv'), 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f); w.writerow(kolommen)
        for k, r in per.items():
            cel = r['cellen']
            w.writerow([k, int(r['x']) if r['x'] == int(r['x']) else r['x'], int(r['y']) if r['y'] == int(r['y']) else r['y'], r.get('klasse') or '', periodes(r['rest']),
                        ' | '.join(cel[3:]) if len(cel) > 3 else r['rest'], r['doi'], r['datafile'], r['rapport'], r['bestand'], r['pagina'],
                        ';'.join(r['bronnen'][1:]), r['citaat']])
    print(f'{n_ruw} regels -> {len(per)} unieke meldingen (meldingen.csv)')
    geb = json.load(open(os.path.join(REPO, 'data', 'gebieden.geojson'), encoding='utf-8'))
    # vlakken: alle categorie-1-gebieden, de al uitgewerkte gebieden en (sinds 1.19.0) de gebieden met zichtbaar zand uit docs/wachtrij-zandzichtbaar.json
    wq = {}
    for fn in ('wachtrij-actief-stuifzand.json', 'wachtrij-zandzichtbaar.json'):
        wp = os.path.join(REPO, 'docs', fn)
        if os.path.exists(wp): wq.update({g['id']: g['status'] for g in json.load(open(wp, encoding='utf-8'))['gebieden']})
    zand = set()
    wz = os.path.join(REPO, 'docs', 'wachtrij-zandzichtbaar.json')
    if os.path.exists(wz): zand = {g['id'] for g in json.load(open(wz, encoding='utf-8'))['gebieden']}
    vl = []
    for f in geb['features']:
        p = f['properties']
        if p.get('categorie') == 'cat1' or 'fase3' in (p.get('verdieping') or []) or p['id'] in zand:
            vl.append((p['id'], p['naam'], p.get('categorie'), shapely_transform(tr, shape(f['geometry']))))
    treffers = []
    for k, r in per.items():
        if not r.get('klasse'): continue
        if r.get('bron') == 'archis1' and r.get('precisie') == '0': continue   # alleen het kilometerhok bekend: telt niet
        pt = Point(r['x'], r['y'])
        for gid, naam, cat, geom in vl:
            d = 0.0 if geom.contains(pt) else geom.distance(pt)
            if d <= args.afstand:
                treffers.append([gid, naam, cat, wq.get(gid, ''), k, round(r['x']), round(r['y']), round(d), r['klasse'], periodes(r['rest']),
                                 ' | '.join(r['cellen'][3:]) if len(r['cellen']) > 3 else r['rest'], r['doi'], r['datafile'], r['pagina'], r['citaat']])
    treffers.sort(key=lambda t: (t[0], t[7]))
    with open(os.path.join(MAP, 'treffers.csv'), 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['gebied_id', 'gebied', 'categorie', 'wachtrijstatus', 'meldingnummer', 'rd_x', 'rd_y', 'afstand_m', 'klasse', 'periode', 'vondstsoort', 'doi', 'datafile', 'pagina', 'citaat'])
        w.writerows(treffers)
    print(f'{len(treffers)} treffers in {len({t[0] for t in treffers})} gebieden (treffers.csv)')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('stap', choices=['zoek', 'haal', 'archis1', 'archis2', 'snijd', 'alles'])
    ap.add_argument('--max', type=int, default=100000)
    ap.add_argument('--tijd', type=int, default=1500, help='seconden voor de stap haal')
    ap.add_argument('--threads', type=int, default=4)
    ap.add_argument('--paginas', type=int, default=3, help='pagina\'s van 100 per zoekvraag')
    ap.add_argument('--bewaar', action='store_true', help='pdf in cache houden')
    ap.add_argument('--bestand', nargs='*')
    ap.add_argument('--doi', nargs='*', help='alle pdf\'s van deze DANS-datasets (bv. 10.17026/DANS-ZRD-NRFE)')
    ap.add_argument('--afstand', type=float, default=100.0)
    a = ap.parse_args()
    os.makedirs(MAP, exist_ok=True)
    if a.stap in ('zoek', 'alles'): zoek(a)
    if a.stap in ('haal', 'alles'): haal(a)
    if a.stap in ('archis1', 'alles'): archis1(a)
    if a.stap in ('archis2', 'alles'): archis2(a)
    if a.stap in ('snijd', 'alles'): snijd(a)


if __name__ == '__main__':
    main()
