"""Literatuur uit open reeksen (1.34.0): vindplaatsen uit /root/gisdata/steentijd/oogst-reeksen/ in de atlas.

Gebruik: python3 -I scripts/literatuur/bouw.py [--droog]
Regels (opdracht Bob 14/15-12-2026; harde regels in CLAUDE.md):
- Alleen wat letterlijk in de bron staat: elk citaat wordt hier opnieuw gezocht op de opgegeven pdf-pagina (of de aangrenzende) in de brontekst
  (cache van de oogst); wat niet gevonden wordt valt weg. `citaatcheck.py` controleert daarna de hele bron nog eens.
- Coordinaat op de kaart alleen als de bron het stelsel noemt (nationaal net / Nederlandse coordinatenstelsel in km of RD) en het getal in het citaat
  staat; kaartbladcoordinaten zonder stelsel, hoekpunten van een onderzoeksgebied, gebiedsaanduidingen als '248/551-552' blijven beschrijving.
  Nauwkeurigheid: hele kilometers = ca. 1 km, anders ca. 100 m. Een vindplaats met zo'n coordinaat is een eigen puntgebied (cat4) of hoort bij het
  gebied waarvan de naam bij de plaats past en dat er <= 100 m van ligt (alleen Kootwijk).
- Beschrijving of kaartfiguur: alleen gekoppeld aan een bestaand gebied als de naam van de vindplaats gelijk is aan de naam van het gebied (zonder
  lidwoord en tussen haakjes) EN plaats of gemeente passen (handmatig getoetst, zie LINKS). Twijfel = niet koppelen. Nooit als punt.
- Vergelijkings-, strand- en alleen-in-literatuurlijst-records tellen niet. Geen namen van personen in de teksten.
"""
import json, os, re, sys, gzip, unicodedata, collections
HIER = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.abspath(os.path.join(HIER, '..', '..'))
sys.path.insert(0, os.path.join(REPO, 'scripts', 'fase3'))
import importeer as I
OOGST = '/root/gisdata/steentijd/oogst-reeksen'
MARKER = 'literatuur-1.34.0'
VANDAAG = '2026-12-15'

# Handmatig getoetst (naam gelijk + plaats/gemeente/provincie passen + bron zegt het over die plek); anders niet koppelen
LINKS = {
    'VP-0013': 'GB-1720',   # Westerheide / Aardjesberg, Hilversum
    'VP-0092': 'GB-0009',   # Zandmotor
    'VP-0099': 'GB-0498',   # Keuperheide, gemeente Helden (nu Peel en Maas)
    'VP-0173': 'GB-0120',   # Beekhuizerzand bij Harderwijk
    'VP-0219': 'GB-0002',   # Kootwijkerzand
    'VP-0373': 'GB-0521',   # Trimunt, gemeente Marum
    'VP-0411': 'GB-1648',   # Habraken, Veldhoven
    'VP-0426': 'GB-0332',   # Westerzand (Havelte)
    'VP-0427': 'GB-0687',   # Holtingerzand (Havelte)
    'VP-0537': 'GB-0699',   # Uffelterveen (Havelte)
    'VP-0557': 'GB-0005',   # Esbeek (Oost-Brabant)
    'VP-0687': 'GB-1773',   # Het Roosterbosch, Baarn
    'VP-0697': 'GB-1169',   # Op de Hees (Meerlo-Wanssum)
    'VP-0707': 'GB-0008',   # Kwintelooijen, Rhenen
}
# Coordinaat met vermeld stelsel: vp -> (doc, x_km, y_km, stelselpagina, stelselcitaat of None = zit in het ligging-citaat, nauwkeurigheid)
APL82 = ('APL_2239083', 12, 'The coordinates of the national grid (in kilometrcs) are given')
COORD = {
    'VP-0003': ('APL_2239083', 116, 430), 'VP-0016': ('APL_2239083', 125, 521), 'VP-0017': ('APL_2239083', 126, 528),
    'VP-0153': ('APL_2239083', 122, 534), 'VP-0118': ('APL_2239083', 81, 435), 'VP-0119': ('APL_2239083', 90, 460),
    'VP-0224': ('APL_2239083', 182, 466), 'VP-0244': ('APL_2239083', 181, 517), 'VP-0263': ('APL_2239083', 237, 461),
    'VP-0264': ('APL_2239083', 192, 594), 'VP-0265': ('APL_2239083', 189, 588), 'VP-0266': ('APL_2239083', 199, 594),
    'VP-0267': ('APL_2239083', 265, 488), 'VP-0268': ('APL_2239083', 260, 591),
    'VP-0193': ('NP_26_np26_211_215', 174.55, 450.70), 'VP-0229': ('PH_24865', 240.41, 566.63),
}
KOOTWIJK_NAAR = {'VP-0224': 'GB-0002'}   # 36 m van het vlak, naam past; de coordinaat is op 1 km nauwkeurig
UIT_REEKS = re.compile(r'vergelijk|strand|literatuurtitel|literatuurverwijzing|titel van een referentie|alleen genoemd|zeefstort', re.I)
NAAM_HOOFD = re.compile(r'\b[A-Z]\.\s?(?:[a-z]+\s)*[A-Z][a-z]{2,}|Herr |Groenman|\([A-Z][^()]{2,45}\d{4}[a-z]?[^()]{0,25}\)')
NAAM_WOORD = re.compile(r'\bvinder\b|amateur|verzamelaar|schenk|gevonden door|collectie van|\bdhr\b|\bmevr\b|Naam vinder|leden van|\bheer\b|mondelinge mededeling|research by', re.I)
class _N:
    def search(self, t): return NAAM_HOOFD.search(t) or NAAM_WOORD.search(t)
NAAM = _N()


def norm(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '', s)


_P = {}
def paginas(doc):
    if doc not in _P:
        t = gzip.open(f'{OOGST}/cache/tekst/{doc}.txt.gz', 'rt', errors='replace').read()
        _P[doc] = [norm(re.sub(r'-\s*\n\s*', '', p)) for p in t.split('\f')]
    return _P[doc]


def vind(doc, cit, pg):
    """pdf-pagina waarop het citaat letterlijk staat (opgegeven pagina eerst, dan de buren), anders None."""
    P = paginas(doc); c = norm(re.sub(r'-\s*\n\s*', '', cit))
    if len(c) < 12: return None
    for p in (pg, pg - 1, pg + 1):
        if 1 <= p <= len(P) and c in P[p - 1]: return p
    return None


def periode_codes(w):
    """(periode, cultuur) uit de woorden van de bron zelf; niets raden."""
    t = w.lower(); uit = []
    cult = None
    for k, c in (('trechterbeker', 'trb'), ('trb', 'trb'), ('vlaardingen', 'vlaardingen'), ('klokbeker', 'kb'), ('standvoetbeker', 'stb'), ('hamburg', 'hamburg'), ('federmesser', 'federmesser'), ('michelsberg', 'michelsberg')):
        if k in t: cult = c; break
    if re.search(r'mesolith|mesolithikum', t): uit.append(('meso', None))
    if re.search(r'neolith|neolithikum|trechterbeker|\btrb\b|vlaardingen|klokbeker|standvoetbeker|touwbeker|enkelgraf', t): uit.append(('neo', cult if cult in ('trb', 'vlaardingen', 'kb', 'stb', 'michelsberg') else None))
    if re.search(r'pal(a)?eolith', t):
        if 'midden' in t: uit.append(('mp', None))
        elif re.search(r'laat|jong|hamburg|federmesser|creswell', t): uit.append(('lp', cult if cult in ('hamburg', 'federmesser') else None))
    return uit


def titel_van(b):
    t = b.get('titel') or ''
    if not t or t == 'download bestand':
        bn = re.sub(r'\.pdf$', '', b.get('bestand') or '', flags=re.I)
        m2 = re.match(r'np(\d+)_(\d+)-(\d+)$', bn)
        t = f'Notae Praehistoricae {m2.group(1)}, pagina {m2.group(2)}-{m2.group(3)}' if m2 else re.sub(r'[-_]+', ' ', bn).strip() or b['reeks']
    return t


def kort(b):
    r = b['reeks']
    if 'Kroniek' in r: return f"Archeologische Kroniek van Zuid-Holland {b['jaar']}"
    if r.startswith('Analecta'): return f"Analecta Praehistorica Leidensia {b['nummer'] or ''} ({b['jaar']})".replace('  ', ' ')
    if r.startswith('Palaeohistoria'): return f"Palaeohistoria ({b['jaar']})"
    if r.startswith('AWN'): return f"AWN Werkgroep Steentijd, {titel_van(b)}"
    if r.startswith('Notae'): return f"Notae Praehistoricae ({b['bestand'].replace('.pdf', '')})"
    if r.startswith('De Levende'): return f"De Levende Natuur ({b['jaar']})"
    t = titel_van(b)
    if len(t) > 70: t = t[:70].rsplit(' ', 1)[0] + ' …'
    return f"{t} ({b['jaar']})"


def bron_type(b):
    r = b['reeks']
    if r.startswith(('Analecta', 'Palaeohistoria', 'Notae')): return 'wetenschappelijk-artikel', 'hoog'
    if r.startswith('NAR'): return 'onderzoeksrapport', 'hoog'
    if 'Kroniek' in r: return 'onderzoeksrapport', 'middel'
    return 'populairwetenschappelijk-artikel', 'middel'


def main():
    droog = '--droog' in sys.argv
    rows = [json.loads(l) for l in open(f'{OOGST}/vindplaatsen.jsonl', encoding='utf-8')]
    bronnen_in = {json.loads(l)['bron_id']: json.loads(l) for l in open(f'{OOGST}/bronnen.jsonl', encoding='utf-8')}
    per_vp = collections.defaultdict(list)
    for r in rows: per_vp[r['vindplaats_id']].append(r)

    geb = I.laad('gebieden.geojson'); bronnen = I.laad('bronnen.json'); vps = I.laad('vindplaatsen.geojson'); log = I.laad('wijzigingen.json')
    opid = {f['properties']['id']: f for f in geb['features']}
    namen = {f['properties']['naam'] for f in geb['features']}
    url_naar_id = {I.sleutel_url(b.get('url')): b['id'] for b in bronnen if b.get('url')}
    b_nr = max(int(b['id'][2:]) for b in bronnen); vp_nr = max(int(f['properties']['id'][3:]) for f in vps['features']); gb_nr = max(int(f['properties']['id'][3:]) for f in geb['features'])
    provincies = json.load(open(os.path.join(REPO, 'data', 'provincies.geojson'), encoding='utf-8'))
    from shapely.geometry import shape, Point
    pv_vl = [(f['properties']['naam'], shape(f['geometry'])) for f in provincies['features']]
    stat = collections.Counter(); weg = []; citaten = []

    def bron_id(doc):
        nonlocal b_nr
        b = bronnen_in[doc]; url = b.get('download_url') or b['url']
        k = I.sleutel_url(url)
        if k in url_naar_id: return url_naar_id[k]
        b_nr += 1; nid = f'B-{b_nr:03d}'; typ, betr = bron_type(b)
        m = re.match(r'https://doi\.org/(10\.17026/.+)', b['url'] or '')
        titel = titel_van(b)
        jaar = b.get('jaar')
        if not str(jaar or '').isdigit():
            my = re.search(r'\((\d{4})\)', b.get('titel') or '')
            jaar = my.group(1) if my else None
        # De 'auteurs' in de oogst zijn de DANS-metadata van het bestand of van de hele bundel (bij Analecta: redacteuren of de hoofdstukken-bundel); alleen bij
        # NAR/RAM-rapporten zijn dat de auteurs van het rapport. Anders de reeks als herkomst: nooit een auteur noemen die het artikel niet schreef.
        rapport = doc.startswith('DR_')
        auteurs = (b.get('auteurs') or '').strip() if rapport and b.get('auteurs') else b['reeks']
        opm_auteur = '' if rapport or not b.get('auteurs') else f" De DANS-gegevens van de bundel noemen: {b['auteurs']} (niet vastgesteld of dat de schrijvers van dit artikel zijn)."
        nieuw = {'id': nid, 'type': typ, 'betrouwbaarheid': betr, 'auteurs': auteurs, 'titel': titel + (f" (bestand {b['bestand']})" if b.get('bestand') and not rapport and 'Notae' not in b['reeks'] else ''), 'jaar': int(jaar) if str(jaar or '').isdigit() else None,
                 'uitgave': ', '.join(x for x in [b['reeks'], b.get('nummer') and f"nr. {b['nummer']}"] if x), 'doi': m.group(1) if m else None, 'url': url, 'licentie': (b.get('licentie') or '').split(' (')[0] or None,
                 'opmerking': f"Gevonden in de open reeksen-oogst (scripts/literatuur/bouw.py). Paginanummers zijn pdf-pagina's van dit bestand (\"pdf-p.\"); bestand: {b.get('bestand')}. Licentie volgens de bron van de oogst: {b.get('licentie')}.{opm_auteur}"}
        nieuw = {k2: v for k2, v in nieuw.items() if v not in (None, '')}
        bronnen.append(nieuw); url_naar_id[k] = nid; return nid

    def verwerk(vid, docs=None):
        """Beweringen (per vindplaats-record) met gecontroleerde citaten; geeft lijst (tekst, bronrefs, status, perioden, doc) terug."""
        uit = []
        for r in per_vp[vid]:
            if UIT_REEKS.search(r.get('opmerking') or ''): stat['record uitgesloten (vergelijking/strand/literatuurlijst)'] += 1; continue
            doc = r['doc']
            if doc not in bronnen_in or (docs and doc not in docs): continue
            items = []   # (soort, waarde, citaat, pagina)
            L = r['ligging']
            if L.get('citaat'): items.append(('ligging', L['waarde'], L['citaat'], L['pagina']))
            for k in ('vondsttypen', 'periode', 'dateringen'):
                for x in r.get(k) or []: items.append((k, x['waarde'], x['citaat'], x['pagina']))
            ok = []
            for soort, w, c, p in items:
                q = vind(doc, c, p)
                if q is None: weg.append((vid, doc, soort, c[:80])); stat['citaat niet gevonden (weggelaten)'] += 1; continue
                ok.append((soort, w, c, q))
            vt = [x for x in ok if x[0] == 'vondsttypen']
            if not vt: stat['record zonder vondsttype met citaat'] += 1; continue
            pers = [x for x in ok if x[0] == 'periode']; dat = [x for x in ok if x[0] == 'dateringen']
            schoon = [x for x in vt + pers + [y for y in ok if y[0] == 'ligging'] if not NAAM.search(x[2])]
            if not schoon: stat['record zonder naamvrij citaat'] += 1; continue
            q1 = schoon[0]; q2 = next((x for x in schoon[1:] if norm(x[2]) not in norm(q1[2]) and norm(q1[2]) not in norm(x[2])), None)
            b = bronnen_in[doc]; nid = bron_id(doc)
            wat = '; '.join(dict.fromkeys(x[1] for x in vt))[:200]
            per = '; '.join(dict.fromkeys(x[1] for x in pers))[:200]
            zin = f"In {kort(b)} (pdf-p. {vt[0][3]}) staat bij {r['naam']}: {wat}" + (f", uit de periode {per}" if per else '') + '.'
            if dat: zin += ' Datering volgens de bron: ' + '; '.join(dict.fromkeys(x[1] for x in dat)).rstrip('.') + '.'
            def knip(c, n=230):
                c = re.sub(r'\s+', ' ', c).strip()
                return c if len(c) <= n else c[:n].rsplit(' ', 1)[0] + ' …'
            zin += f" Letterlijk uit de bron (pdf-p. {q1[3]}): „{knip(q1[2])}”"
            if q2: zin += f" en (pdf-p. {q2[3]}): „{knip(q2[2])}”"
            zin += '.'
            pagina_s = sorted({vt[0][3], q1[3]} | ({q2[3]} if q2 else set()) | {x[3] for x in dat})
            citaten.append((vid, doc, [q1[2]] + ([q2[2]] if q2 else []), pagina_s))
            codes = [c for x in pers for c in periode_codes(x[1])] or [c for x in vt for c in periode_codes(x[1])]
            uit.append({'tekst': zin, 'aantekening': (r.get('opmerking') or '') if not NAAM.search(r.get('opmerking') or '') and not re.match(r'Co[oö]rdinat', r.get('opmerking') or '') else '', 'bron': nid, 'paginas': pagina_s, 'periodes': list(dict.fromkeys(codes)), 'ligging': next((x for x in ok if x[0] == 'ligging'), None), 'doc': doc, 'naam': r['naam']})
        return uit

    def refs(bw):
        return [{'id': bw['bron'], 'pagina': 'pdf-p. ' + ', '.join(str(p) for p in bw['paginas'])}]

    def bewering(bw, coord=False):
        return {'onderwerp': 'archeologie', 'status': 'A', 'betrouwbaarheid': 'hoog' if bronnen[[b['id'] for b in bronnen].index(bw['bron'])]['betrouwbaarheid'] == 'hoog' else 'middel',
                'tekst': bw['tekst'], 'bronnen': refs(bw), 'onzekerheid': 'De bron noemt de plaats in een tekst of tabel; wij hebben de vondsten zelf niet bekeken.' + (' Aantekening bij het lezen: ' + bw['aantekening'].rstrip('.') + '.' if bw.get('aantekening') else '') + ('' if coord else ' De bron geeft hier een plaatsnaam, geen coördinaat: de atlas leidt er geen ligging uit af.')}

    def perioden_toevoegen(p, bws, bronref):
        for bw in bws:
            for per, cult in bw['periodes']:
                if not any((x['periode'], x['cultuur']) == (per, cult) for x in p.get('perioden', [])):
                    p.setdefault('perioden', []).append({'periode': per, 'cultuur': cult, 'status': 'A', 'betrouwbaarheid': 'middel', 'bronnen': refs(bw), 'opmerking': 'Volgens de literatuur (zie de beweringen); niet zelf gecontroleerd.'})

    # --- 1. beschrijving: bij bestaand gebied ---
    for vid, gid in LINKS.items():
        f = opid[gid]; p = f['properties']
        if MARKER in p.get('verdieping', []): continue
        bws = verwerk(vid)
        if not bws: stat['gebied zonder bruikbaar record'] += 1; print('GEEN BRUIKBAAR RECORD', vid, gid); continue
        for bw in bws: p.setdefault('beweringen', []).append(bewering(bw))
        perioden_toevoegen(p, bws, None)
        n = len({bw['doc'] for bw in bws})
        p['samenvatting'] = (p.get('samenvatting') or '').rstrip() + f" In de literatuur (artikelen, kronieken en rapporten) komt een vindplaats met deze naam voor in {n} {'publicatie' if n == 1 else 'publicaties'}; de beweringen met letterlijke citaten staan hieronder. De literatuur geeft hier geen coördinaat."
        p.setdefault('verdieping', []).append(MARKER)
        log.append({'datum': VANDAAG, 'door': 'Claude (literatuuroogst)', 'object': gid, 'toelichting': f"Literatuur bij {p['naam']}: {len(bws)} beweringen uit {n} publicatie(s) (naam gelijk, plaats past; citaten gecontroleerd op de pdf-pagina)."})
        stat['gebieden aangevuld'] += 1; stat['beweringen aan bestaand gebied'] += len(bws)

    # --- 2. coordinaat met vermeld stelsel ---
    for vid, (doc, x, y) in COORD.items():
        r0 = next((r for r in per_vp[vid] if r['doc'] == doc and r['ligging']['type'] == 'rd'), None)
        if r0 is None: stat['coordinaat: record niet gevonden'] += 1; continue
        L = dict(r0['ligging']); q = vind(doc, L['citaat'], L['pagina'])
        if NAAM.search(L['citaat']):   # persoonsnaam in het citaat: alleen het stuk rond het coordinaat (nog steeds letterlijk)
            c0 = re.sub(r'\s+', ' ', L['citaat']); gx = ('%g' % x) if x != int(x) else str(int(x)); gy = ('%.2f' % y).rstrip('0') if y != int(y) else str(int(y))
            m3 = re.search(r'.{0,24}' + re.escape(gx) + r'\s*/\s*' + re.escape(gy.rstrip('0') if '.' in gy else gy) + r'.{0,2}', c0)
            if m3:
                t3 = m3.group(0)
                if m3.start() > 0 and c0[m3.start() - 1] != ' ' and ' ' in t3: t3 = t3.split(' ', 1)[1]   # geen halve woorden aan het begin
                L['citaat'] = t3.strip() if not NAAM.search(t3) else L['citaat']
            q = vind(doc, L['citaat'], L['pagina'])
            if NAAM.search(L['citaat']): stat['coordinaat: naam in citaat, overgeslagen'] += 1; continue
        sx, sy = ('%g' % x), ('%g' % y)
        cijfers_ok = q and all(norm(c) in norm(L['citaat']) for c in (str(int(x)) if x == int(x) else ('%.2f' % x).replace('.', ''), str(int(y)) if y == int(y) else ('%.2f' % y).replace('.', '')))
        if not cijfers_ok: stat['coordinaat: citaat of cijfers niet gevonden'] += 1; weg.append((vid, doc, 'coord', L['citaat'][:80])); continue
        if doc == 'APL_2239083':
            sq = vind(doc, APL82[2], 12)
            if sq is None: stat['coordinaat: stelsel niet gevonden'] += 1; continue
            stelsel = ('nationaal net, in km (bijschrift bij Fig. 6 van dezelfde publicatie)', {'id': None, 'pagina': f'pdf-p. {sq}', 'citaat': APL82[2]})
        else:
            stelsel = ('Nederlandse coördinatenstelsel' if doc.startswith('NP') else 'Dutch National Grid', None)
        hele_km = x == int(x) and y == int(y)
        coord_tekst = f'{x:g}/{y:g}' if hele_km else f'{x:.2f}/{y:.2f}'
        nauw = 'ca. 1 km' if hele_km else 'ca. 100 m'
        la, lo = I.rd2wgs(x * 1000, y * 1000)
        pt = Point(lo, la)
        bws = verwerk(vid, {doc})   # alleen de bron die het coordinaat geeft: andere records met dezelfde naam kunnen een andere plek zijn
        # het ligging-citaat zelf telt ook als bewering als er vondsttypen zijn; zonder bruikbare bewering blijft de vindplaats toch staan (ligging is bewijs)
        b = bronnen_in[doc]; nid = bron_id(doc)
        prov = next((n for n, v in pv_vl if v.contains(pt)), None)
        naam = r0['naam'] if r0['alt_namen'] == [] or vid != 'VP-0244' else 'Schokland-P14'
        if vid == 'VP-0244': naam = 'Schokland-P14'
        lig = {'tekst': f"Coördinaat uit de bron: {coord_tekst} (km), {stelsel[0]}; omgerekend naar WGS84. Alleen dit punt; de bron geeft geen begrenzing.", 'nauwkeurigheid': nauw,
               'bronnen': [{'id': nid, 'pagina': f'pdf-p. {q}', 'citaat': re.sub(r'\s+', ' ', L['citaat']).strip()}]}
        if stelsel[1]: lig['bronnen'].append({'id': nid, 'pagina': stelsel[1]['pagina'], 'citaat': stelsel[1]['citaat']})
        if vid in KOOTWIJK_NAAR:
            gid = KOOTWIJK_NAAR[vid]; f = opid[gid]; p = f['properties']
            vp_nr += 1
            vps['features'].append({'type': 'Feature', 'geometry': {'type': 'Point', 'coordinates': [round(lo, 5), round(la, 5)]}, 'properties': {'id': f'VP-{vp_nr:04d}', 'gebied_id': gid, 'naam': f"{naam} (literatuur, coördinaat in km)", 'context': 'onbekend', 'locatie_nauwkeurigheid': nauw, 'gevoelig': False, 'registratie': 'voorbeeld', 'opmerking': 'Coördinaat uit de literatuur (1 km); ligt ca. 36 m van het vlak van het gebied. De bron noemt Kootwijkerzand elders in dezelfde reeks.', 'ligging': lig}})
            for bw in bws: p.setdefault('beweringen', []).append(bewering(bw, True))
            perioden_toevoegen(p, bws, None)
            p.setdefault('verdieping', []).append(MARKER)
            stat['coordinaat bij bestaand gebied'] += 1; continue
        if naam in namen: naam = f"{naam} ({prov})"
        if naam in namen: naam = f"{naam} (literatuur)"
        gb_nr += 1; gid = f'GB-{gb_nr:04d}'; namen.add(naam)
        perk = sorted({c for bw in bws for c in bw['periodes']} | {c for c in periode_codes(' '.join(x['waarde'] for x in r0['periode']))}, key=lambda t: (t[0], t[1] or ''))
        perioden = []
        for per, cult in perk:
            bw0 = bws[0] if bws else None
            ref = refs(bw0) if bw0 else [{'id': nid, 'pagina': f'pdf-p. {q}'}]
            perioden.append({'periode': per, 'cultuur': cult, 'status': 'A', 'betrouwbaarheid': 'middel', 'bronnen': ref, 'opmerking': 'Volgens de literatuur (zie de beweringen); niet zelf gecontroleerd.'})
        pernamen = {'meso': 'Mesolithicum', 'neo': 'Neolithicum', 'lp': 'Laat-Paleolithicum', 'mp': 'Midden-Paleolithicum'}
        f = {'type': 'Feature', 'geometry': {'type': 'Point', 'coordinates': [round(lo, 5), round(la, 5)]}, 'properties': {
            'id': gid, 'naam': naam, 'categorie': 'cat4', 'provincie': prov or 'onbekend', 'gemeente': None, 'regio': None, 'registratie': 'voorbeeld', 'import': 'literatuur',
            'locatie': {'nauwkeurigheid': f"coördinaat uit de literatuur ({coord_tekst} km, {stelsel[0]}), {nauw}; de bron geeft geen begrenzing, het punt is geen vlak", 'bronnen': [{'id': nid, 'pagina': f'pdf-p. {q}'}], 'gevoelig': False},
            'toestand': 'Onbekend.', 'toegankelijkheid': 'Onbekend.',
            'samenvatting': f"Vindplaats uit de literatuur: {r0['naam']}. De bron ({kort(b)}) noemt een coördinaat ({nauw}); er is geen begrenzing, het punt is dus geen vlak. Wat de bron zegt, staat in de bewering met het letterlijke citaat." + (f" Periode volgens de bron: {', '.join(dict.fromkeys(pernamen[p_] for p_, _ in perk))}." if perk else ''),
            'beweringen': [bewering(bw, True) for bw in bws], 'perioden': perioden, 'tijdlijn': [], 'open_vragen': ['Waar precies ligt deze vindplaats en hoe groot is hij? De bron geeft alleen een punt op ca. 1 km nauwkeurig.' if hele_km else 'Waar precies ligt deze vindplaats en hoe groot is hij? De bron geeft alleen een punt.'],
            'afbeeldingen': [], 'verdieping': [MARKER]}}
        if not bws:   # geen vondsttype met citaat: de periode en het citaat staan wel bij de vindplaats; geen bewering over vondsten
            f['properties']['beweringen'] = [{'onderwerp': 'archeologie', 'status': 'O', 'betrouwbaarheid': 'middel', 'tekst': f"{kort(b)} (pdf-p. {q}) noemt {r0['naam']} met een coördinaat. Letterlijk: „{re.sub(r'\\s+', ' ', L['citaat']).strip()[:230]}”", 'bronnen': [{'id': nid, 'pagina': f'pdf-p. {q}'}], 'onzekerheid': 'Alleen de plaats en het coördinaat zijn gecontroleerd; wat er gevonden is, is niet vastgelegd.'}]
            f['properties']['perioden'] = []
        geb['features'].append(f)
        vp_nr += 1
        vps['features'].append({'type': 'Feature', 'geometry': {'type': 'Point', 'coordinates': [round(lo, 5), round(la, 5)]}, 'properties': {'id': f'VP-{vp_nr:04d}', 'gebied_id': gid, 'naam': naam if vid == 'VP-0244' else r0['naam'], 'context': 'onbekend', 'locatie_nauwkeurigheid': nauw, 'gevoelig': False, 'registratie': 'voorbeeld', 'opmerking': r0.get('opmerking') or None, 'ligging': lig}})
        # andere records van dezelfde vindplaats (zonder coordinaat, andere bron) als extra bewering
        log.append({'datum': VANDAAG, 'door': 'Claude (literatuuroogst)', 'object': gid, 'toelichting': f"Nieuw puntgebied {naam}: coördinaat uit de literatuur ({nauw}), {len(bws)} beweringen met letterlijke citaten."})
        stat['nieuw puntgebied met vindplaats'] += 1

    k = opid['GB-0002']['properties']
    k['samenvatting'] = k['samenvatting'].replace('De literatuur geeft hier geen coördinaat.', 'Eén publicatie geeft een coördinaat in hele kilometers (ca. 1 km) voor een vindplaats Kootwijk; die staat als vindplaats bij dit gebied.')
    # onderlinge consistentie: geen bewering twee keer
    print(json.dumps(dict(stat), ensure_ascii=False, indent=1))
    for w in weg: print('WEG', w)
    json.dump(citaten, open('/tmp/sta/lit-citaten.json', 'w'), ensure_ascii=False, indent=1)
    if droog: print('droog: niets geschreven'); return
    I.bewaar('gebieden.geojson', geb); I.bewaar('bronnen.json', bronnen); I.bewaar('vindplaatsen.geojson', vps); I.bewaar('wijzigingen.json', log)


if __name__ == '__main__': main()
