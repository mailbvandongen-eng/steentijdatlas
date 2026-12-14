"""Fase 3: werkbestanden maken uit werk/meldingen/treffers.csv (versie 1.17.0).

Per gebied met treffers een JSON voor importeer.py (werk/fase3/<GB>.json; gebied nog niet uitgewerkt) of voor aanvullen.py
(werk/fase3/aanvullen/<GB>.json; gebied al uitgewerkt). Alleen wat in de bron staat; niets afgeleid. Drie soorten treffers:
  - 'A2-<nr>': waarneming uit de open ARCHIS-2-database (DANS 'Archis - versie 2', RCE, 2002-2015, CC0), via `meldingen.py archis2`
  - 'A1-<nr>': waarneming uit de open ARCHIS-1-database (DANS 'Archis - versie 1', stand 1-6-2002), via `meldingen.py archis1` (alleen waar ARCHIS 2 het nummer niet heeft)
  - overige: tabelregel uit een rapportbijlage (RAAP-stijl, `meldingen.py haal`)
De citaten zijn letterlijke stukken van de bronregel; controleer daarna met `python3 scripts/fase3/citaatcheck.py werk/fase3`.

  python3 scripts/fase3/werkbestand.py --statussen open doorzocht-niets later        (nieuwe gebieden)
  python3 scripts/fase3/werkbestand.py --uitgewerkt                                  (aanvullen)
  python3 scripts/fase3/werkbestand.py --zand                                      (gebieden met zichtbaar zand, docs/wachtrij-zandzichtbaar.json)
  python3 scripts/fase3/werkbestand.py --gebieden GB-0158 GB-0200
Al verwerkte meldingen (nummer staat al in data/vindplaatsen.geojson) worden overgeslagen. Per gebied (standaard alle; --max N beperkt) de meldingen die het
dichtst bij of in het vlak liggen (daarna de meeste vondsten).
"""
import argparse, csv, json, os, re, sys, urllib.request

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
MAP = os.path.join(REPO, 'werk', 'meldingen')
WERK = os.path.join(REPO, 'werk', 'fase3')
API = 'https://archaeology.datastations.nl/api'
A1_DOI = '10.17026/DANS-ZAT-AZ7M'
A2_DOI = '10.17026/DANS-Z59-VTS9'
TOP10_STAND = '4 november 2026'   # PDOK OGC API TOP10NL, collectie terrein_vlak: 'updated' 2026-11-04, opgehaald 12-12-2026 (licentie CC BY 4.0 volgens de PDOK-landingspagina)

NAMEN = {'PALEO': 'Paleolithicum', 'PALEOV': 'Vroeg-Paleolithicum', 'PALEOM': 'Midden-Paleolithicum', 'PALEOL': 'Laat-Paleolithicum', 'PALEOLA': 'Laat-Paleolithicum A',
         'PALEOLB': 'Laat-Paleolithicum B', 'MESO': 'Mesolithicum', 'MESOV': 'Vroeg-Mesolithicum', 'MESOM': 'Midden-Mesolithicum', 'MESOL': 'Laat-Mesolithicum',
         'NEO': 'Neolithicum', 'NEOV': 'Vroeg-Neolithicum', 'NEOVA': 'Vroeg-Neolithicum A', 'NEOVB': 'Vroeg-Neolithicum B', 'NEOM': 'Midden-Neolithicum', 'NEOMA': 'Midden-Neolithicum A',
         'NEOMB': 'Midden-Neolithicum B', 'NEOL': 'Laat-Neolithicum', 'NEOLA': 'Laat-Neolithicum A', 'NEOLB': 'Laat-Neolithicum B',
         'BRONS': 'Bronstijd', 'BRONSV': 'Vroege Bronstijd', 'BRONSM': 'Midden-Bronstijd', 'BRONSMA': 'Midden-Bronstijd A', 'BRONSMB': 'Midden-Bronstijd B',
         'BRONSL': 'Late Bronstijd', 'IJZ': 'IJzertijd', 'IJZV': 'Vroege IJzertijd', 'IJZM': 'Midden-IJzertijd', 'IJZL': 'Late IJzertijd', 'ROM': 'Romeinse tijd', 'ROMV': 'Vroeg-Romeinse tijd',
         'ROMM': 'Midden-Romeinse tijd', 'ROML': 'Laat-Romeinse tijd', 'MEV': 'Vroege Middeleeuwen', 'MEL': 'Late Middeleeuwen', 'XME': 'Middeleeuwen', 'VME': 'Vroege Middeleeuwen',
         'LME': 'Late Middeleeuwen', 'NT': 'Nieuwe tijd', 'NTL': 'Late Nieuwe tijd', 'NTA': 'Nieuwe tijd A', 'NTB': 'Nieuwe tijd B', 'NTC': 'Nieuwe tijd C', 'XXX': 'onbekend'}
SING = {'afslag': ('afslag', 'afslagen'), 'afval': ('stuk afval', 'stukken afval'), 'kling': ('kling', 'klingen'), 'kern': ('kern', 'kernen'), 'schrabber': ('schrabber', 'schrabbers'),
        'schaaf': ('schaaf', 'schaven'), 'brok': ('brok', 'brokken'), 'mes': ('mes', 'messen'), 'boor': ('boor', 'boren'), 'spits': ('spits', 'spitsen'), 'bijl': ('bijl', 'bijlen'),
        'steker': ('steker', 'stekers'), 'trapezium': ('trapezium', 'trapezia'), 'sikkel': ('sikkel', 'sikkels'), 'dolk': ('dolk', 'dolken'), 'pic': ('pic', 'pics'),
        'onbekend': ('stuk (type onbekend)', 'stukken (type onbekend)'), 'werktuig': ('werktuig', 'werktuigen'), 'klopsteen': ('klopsteen', 'klopstenen'),
        'microsteker': ('microsteker', 'microstekers'), 'vuistbijl': ('vuistbijl', 'vuistbijlen'), 'beitel': ('beitel', 'beitels'), 'vuurslag': ('vuurslag', 'vuurslagen')}
CODE = {'AFSLAG': 'afslag', 'KLING': 'kling', 'KERN': 'kern', 'SCHRABR': 'schrabber', 'SCHAAF': 'schaaf', 'SPITS': 'spits', 'TRAPEZIU': 'trapezium', 'STEKER': 'steker',
        'MICROSTE': 'microliet', 'VUISTBL': 'vuistbijl', 'BIJL': 'bijl'}


def familie(c):
    if c.startswith('PALEOL'): return 'lp'
    if c.startswith('PALEOM'): return 'mp'
    if c.startswith('PALEO'): return 'onb'
    if c.startswith('MESO'): return 'meso'
    if c.startswith('NEO'): return 'neo'
    return None


def pnaam(c):
    return NAMEN.get(c, c)


def periodetekst(begin, eind):
    return pnaam(begin) if begin == eind or not eind else f'{pnaam(begin)} tot {pnaam(eind)}'


def periode_van(begin, eind):
    """(periode-id, status): status A alleen als begin en einde in dezelfde steentijdperiode liggen"""
    fa, fb = familie(begin), familie(eind or begin)
    if fa and fa == fb and fa != 'onb': return fa, 'A'
    return ('lp' if (fa == 'lp' and fb == 'lp') else 'onb'), 'O'


def lijst_tekst(groepen):
    """[(naam_enkel, naam_meer, n)] -> '12 afslagen, 3 klingen'"""
    d = []
    for enk, meer, n in groepen[:6]:
        d.append(f"{n} {enk if n == 1 else meer}" if n else f"{meer} (aantal onbekend)")
    rest = len(groepen) - 6
    return ', '.join(d) + (f' en {rest} andere soorten' if rest > 0 else '')


def sing(typ):
    t = typ.lower().split(' (')[0].split('/')[0].split(' - ')[0].strip()
    return SING.get(t, (t, t))


# ------------------------------------------------------------------ RAAP-regels (zoals meldingen.py haal)
ITEM = re.compile(r'(?:(\d+)x\s+)?([A-Za-z/ ]+?)\s*\(([^;()]+?);\s*([A-Z]+\s?-\s?[A-Z]+)\)')


def raap_art(rest):
    uit = []
    for m in ITEM.finditer(rest):
        n, mat, typ, per = m.groups()
        b, _, e = re.sub(r'\s', '', per).partition('-')
        mat = mat.strip().lower()
        if not mat.startswith(('vuursteen', 'steen')): continue
        uit.append({'n': int(n) if n else None, 'materiaal': mat.capitalize(), 'matcode': 'SVU' if mat.startswith('vuursteen') else 'SXX', 'algcode': typ.strip().upper()[:8],
                    'type': typ.strip().split(' - ')[0], 'begin': b, 'eind': e, 'lijn': m.group(0)})
    return uit


def bron_uit_dans(doi, cache={}):
    if doi in cache: return cache[doi]
    d = json.load(urllib.request.urlopen(urllib.request.Request(f'{API}/datasets/:persistentId/?persistentId=doi:{doi}', headers={'User-Agent': 'steentijdatlas'}), timeout=60))['data']['latestVersion']
    vel = {f['typeName']: f['value'] for b in d['metadataBlocks'].values() for f in b['fields']}
    cache[doi] = {'auteurs': ' & '.join(a['authorName']['value'] for a in vel.get('author', [])), 'titel': vel['title'],
                  'jaar': int((vel.get('productionDate') or vel.get('distributionDate') or '0')[:4]) or None}
    return cache[doi]


def hoofd():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--gebieden', nargs='*'); ap.add_argument('--statussen', nargs='*', help='wachtrijstatussen (nieuwe gebieden)')
    ap.add_argument('--uitgewerkt', action='store_true', help='ook al uitgewerkte gebieden (aanvullen)'); ap.add_argument('--max', type=int, default=0, help='hooguit zoveel meldingen per gebied; standaard 0 = geen grens (alle treffers, sinds 1.19.3)')
    ap.add_argument('--alleen-a2', action='store_true', help='alleen ARCHIS-2-treffers (A2-nummers), bijvoorbeeld bij aanvullen')
    ap.add_argument('--vondstrijk', action='store_true', help='vondstrijke zandgebieden (categorie 4, fase 4): treffers uit werk/fase4/treffers.csv (scripts/fase4/vondstrijk.py), nieuw uitwerken')
    ap.add_argument('--donken', action='store_true', help='rivierduinen en donken (categorie 4, fase 4 stap 2): treffers uit werk/fase4/treffers-donken.csv (scripts/fase4/donken.py), nieuw uitwerken')
    ap.add_argument('--waterranden', action='store_true', help='pingoruïnes en beekdalranden (categorie 4, fase 4 stap 4): treffers uit werk/fase4/treffers-waterranden.csv (scripts/fase4/waterranden.py), nieuw uitwerken')
    ap.add_argument('--zand', action='store_true', help='gebieden met zichtbaar zand (docs/wachtrij-zandzichtbaar.json, status open) nieuw uitwerken')
    a = ap.parse_args()
    geb = {f['properties']['id']: f['properties'] for f in json.load(open(os.path.join(REPO, 'data', 'gebieden.geojson'), encoding='utf-8'))['features']}
    vps_tekst = open(os.path.join(REPO, 'data', 'vindplaatsen.geojson'), encoding='utf-8').read()
    ruw = {}
    for fn in ('ruw.jsonl', 'ruw-archis1.jsonl', 'ruw-archis2.jsonl'):
        for l in open(os.path.join(MAP, fn), encoding='utf-8'):
            r = json.loads(l)
            k = {'archis1': 'A1-', 'archis2': 'A2-'}.get(r.get('bron'), '') + r['id']
            ruw.setdefault((k, r['datafile'], str(r['pagina'])), r)
    zand = {}
    wz = os.path.join(REPO, 'docs', 'wachtrij-zandzichtbaar.json')
    if os.path.exists(wz): zand = {g['id']: g for g in json.load(open(wz, encoding='utf-8'))['gebieden']}
    per = {}
    treffers_csv = os.path.join(REPO, 'werk', 'fase4', 'treffers-waterranden.csv' if a.waterranden else 'treffers-donken.csv' if a.donken else 'treffers.csv') if (a.vondstrijk or a.donken or a.waterranden) else os.path.join(MAP, 'treffers.csv')
    for t in csv.DictReader(open(treffers_csv, encoding='utf-8')):
        g = geb[t['gebied_id']]; uitgew = 'fase3' in (g.get('verdieping') or [])
        if a.vondstrijk or a.donken or a.waterranden:
            if g.get('categorie') == 'cat4' and not uitgew and (not a.gebieden or t['gebied_id'] in a.gebieden): per.setdefault(t['gebied_id'], {}).setdefault(t['meldingnummer'], t)
            continue
        zandgeb = t['gebied_id'] in zand and zand[t['gebied_id']]['status'] == 'open' and g.get('categorie') != 'cat1'
        if a.gebieden: ok = t['gebied_id'] in a.gebieden
        elif zandgeb and not uitgew: ok = a.zand
        else: ok = (uitgew and a.uitgewerkt) or (not uitgew and a.statussen and (t['wachtrijstatus'] or 'open') in a.statussen)
        if ok and a.alleen_a2 and not t['meldingnummer'].startswith('A2-'): ok = False
        if ok: per.setdefault(t['gebied_id'], {}).setdefault(t['meldingnummer'], t)
    os.makedirs(os.path.join(WERK, 'aanvullen'), exist_ok=True)
    totaal = 0
    zand_ha = {}
    zp = os.path.join(REPO, 'werk', 'zandzichtbaar', 'resultaat.csv')
    if os.path.exists(zp): zand_ha = {r['gebied_id']: float(r['ha_zichtbaar_zand']) for r in csv.DictReader(open(zp, encoding='utf-8'))}
    for gid, melds in sorted(per.items()):
        p = geb[gid]; bestaand = 'fase3' in (p.get('verdieping') or [])
        c4 = p.get('categorie') == 'cat4'      # vondstrijk zandgebied (fase 4): het vlak komt uit de geomorfologische kaart
        kand = []; al_in_atlas = 0
        for n, t in melds.items():
            r = ruw[(n, t['datafile'], t['pagina'])]
            art = r['art'] if r.get('bron') in ('archis1', 'archis2') else raap_art(r['rest'])
            for x in art:
                if x['n'] == 9999: x['n'] = None     # ARCHIS 1: 9999 = aantal niet bekend, geen telling
            nr = n[3:] if n[:3] in ('A1-', 'A2-') else n
            hooi = vps_tekst + json.dumps(p, ensure_ascii=False)     # staat dit nummer al in de atlas (ook als 15.769)?
            punt = f'{int(nr):,}'.replace(',', '.') if nr.isdigit() else nr
            if c4:   # fase 4: precies zoeken (een kort nummer als 3232 komt anders ook in coördinaten en citaten voor)
                if re.search(r'-waarneming ' + re.escape(nr) + r'\)', vps_tekst): al_in_atlas += 1; continue
            elif re.search(r'(?<![\d.])(' + re.escape(nr) + '|' + re.escape(punt) + r')(?!\d)', hooi): al_in_atlas += 1; continue
            kand.append((int(t['afstand_m']), -sum(x['n'] or 0 for x in art if x['matcode'] == 'SVU'), n, t, r, art, nr))
        kand.sort(key=lambda k: k[:3])
        if a.max: kand = kand[:a.max]
        if not kand: print(gid, p['naam'], 'niets nieuws'); continue
        bronnen, bw, perioden, vp, vd = {}, [], {}, [], []

        def bron(r, soort):
            if r.get('bron') == 'archis2':
                df = r['datafile'] if soort == 'ligging' else r['datafile_art']
                sl = (df, 'a2')
                if sl not in bronnen:
                    bronnen[sl] = {'tmp_id': f'R{len(bronnen) + 1}', 'type': 'archis-melding', 'betrouwbaarheid': 'middel', 'auteurs': 'Rijksdienst voor het Cultureel Erfgoed',
                                   'titel': 'Archis - versie 2 (RCE, periode 2002-2015): ' + ('tabel waarnemingen' if soort == 'ligging' else 'tabel vondsten'),
                                   'jaar': 2015, 'uitgave': 'DANS Data Station Archeologie (open dataset)', 'doi': A2_DOI, 'url': f'{API}/access/datafile/{df}', 'ingezien': True,
                                   'licentie': 'CC0 1.0', 'licentieUrl': 'https://creativecommons.org/publicdomain/zero/1.0/',
                                   'bronvermelding': 'Rijksdienst voor het Cultureel Erfgoed, Archis versie 2 (2002–2015), DANS, CC0 1.0',
                                   'opmerking': 'Open export van ARCHIS 2 (csv). Coördinaten in RD-meters; de bron heeft geen kolom voor de nauwkeurigheid. Alleen waarnemingsnummer, objectcode, kaartblad, coördinaten, toponiem, plaats en vondstregels zijn gebruikt; kolommen met personen en de vrije beschrijving niet. De dataset is van 2015: latere meldingen ontbreken.'}
                return bronnen[sl]['tmp_id']
            if r.get('bron') == 'archis1':
                df = r['datafile'] if soort == 'ligging' else r['datafile_art']
                sl = (df, 'a1')
                if sl not in bronnen:
                    bronnen[sl] = {'tmp_id': f'R{len(bronnen) + 1}', 'type': 'archis-melding', 'betrouwbaarheid': 'middel', 'auteurs': 'Brandt, R.W. & Wiemer, R.',
                                   'titel': 'Archis - versie 1 (nationale archeologische database, stand 1 juni 2002): ' + ('tabel waarneming' if soort == 'ligging' else 'tabel artefacten'),
                                   'jaar': 2002, 'uitgave': 'DANS Data Station Archeologie (open dataset)', 'doi': A1_DOI, 'url': f'{API}/access/datafile/{df}', 'ingezien': True,
                                   'opmerking': 'Open export van ARCHIS 1 (pipe-gescheiden tekstbestand). Coördinaten in gehele meters (RD); precisie per waarneming. Alleen waarnemingsnummer, kaartblad, coördinaten, toponiem en artefactregels zijn gebruikt. Stand 2002: latere meldingen ontbreken.'}
                return bronnen[sl]['tmp_id']
            df = r['datafile']
            if (df, 'r') not in bronnen:
                b = bron_uit_dans(r['doi'])
                bronnen[(df, 'r')] = {'tmp_id': f'R{len(bronnen) + 1}', 'type': 'onderzoeksrapport', 'betrouwbaarheid': 'hoog', 'auteurs': b['auteurs'], 'titel': b['titel'], 'jaar': b['jaar'],
                                      'uitgave': 'DANS Data Station Archeologie', 'doi': r['doi'], 'url': f'{API}/access/datafile/{df}', 'ingezien': True,
                                      'opmerking': "Paginanummers zijn pdf-pagina's. Bijlage met ARCHIS-vondstmeldingen en RD-coördinaten."}
            return bronnen[(df, 'r')]['tmp_id']

        for d, _, n, t, r, art, nr in kand:
            a1 = r.get('bron') == 'archis1'
            a2 = r.get('bron') == 'archis2'
            plaats = (r['cellen'][4] or r['cellen'][3]) if (a1 or a2) else (r['cellen'][4] if len(r['cellen']) > 4 else '')
            rid_l, rid_a = bron(r, 'ligging'), bron(r, 'art')
            pg = {'pagina': str(r['pagina'])} if r.get('pagina') else {}
            wie = 'In' if d == 0 else f'Op ongeveer {d} m van'
            label = f'ARCHIS-1-waarneming {nr}' if a1 else f'ARCHIS-2-waarneming {nr}' if a2 else f'ARCHIS-vondstmelding {nr}'
            vuur = [x for x in art if x['matcode'] == 'SVU']
            # groeperen per type en periode
            gr = {}
            for x in art:
                if not (x['matcode'].startswith('S') or (x['matcode'] == 'KER' and x['begin'].startswith('NEO'))): continue
                g = gr.setdefault((x['algcode'], x['begin'], x['eind'], x['matcode']), {'x': x, 'n': 0, 'onbekend': False})
                if x['n'] is None: g['onbekend'] = True
                else: g['n'] += x['n']
            for g in gr.values():
                if g['onbekend']: g['n'] = 0
            groepen = sorted(gr.values(), key=lambda g: -g['n'])
            soorten = {}
            for g in groepen:
                enk, meer = sing(g['x']['type'])
                if g['x']['matcode'] != 'SVU': enk, meer = enk + ' (' + g['x']['materiaal'].lower() + ')', meer + ' (' + g['x']['materiaal'].lower() + ')'
                s = soorten.setdefault(enk, [enk, meer, 0]); s[2] += g['n']
            opsomming = lijst_tekst(sorted(soorten.values(), key=lambda s: -s[2]))
            pers = list(dict.fromkeys(periodetekst(g['x']['begin'], g['x']['eind']) for g in groepen))
            ptxt = '; '.join(pers[:4]) + (' en andere' if len(pers) > 4 else '')
            if a2:
                lig_n = 'ca. 100 m'
                onz = (f"Gegevens uit de ARCHIS-2-database (Rijksdienst voor het Cultureel Erfgoed, 2002–2015); de vondsten zelf zijn niet opnieuw bekeken en de datering is die van de melding. Periode volgens de melding: {ptxt}. "
                       f"De bron geeft geen nauwkeurigheid van het punt; hier is ca. 100 m aangehouden. Het punt ligt {'in het vlak' if d == 0 else f'ca. {d} m buiten het vlak'} (begrenzing uit landelijke kaarten).")
                cit_art = ' ... '.join(dict.fromkeys(g['x']['lijn'] for g in groepen[:3]))
                if r.get('culturen'): onz += f" Cultuur volgens de melding: {', '.join(r['culturen'])}."
            elif a1:
                prec = {'0': 'alleen het kilometerhok', '1': 'ca. 100 m', '2': 'ca. 10 m', '3': 'exact'}.get(r['precisie'], 'onbekend')
                lig_n = 'exact' if r['precisie'] == '3' else 'ca. 100 m'
                onz = (f"Gegevens uit de ARCHIS-1-database (stand 1 juni 2002); de vondsten zelf zijn niet opnieuw bekeken en de datering is die van de melding. Periode volgens de melding: {ptxt}. "
                       f"De coördinaat is volgens de bron {prec} nauwkeurig en ligt {'in het vlak' if d == 0 else f'ca. {d} m buiten het vlak'} (begrenzing uit landelijke kaarten).")
                cit_art = ' ... '.join(dict.fromkeys(g['x']['lijn'] for g in groepen[:3]))
                if r.get('culturen'): onz += f" Cultuur volgens de melding: {', '.join(r['culturen'])}."
            else:
                lig_n = 'ca. 100 m'
                onz = (f"Gegevens uit een ARCHIS-vondstmelding, overgenomen in een bureauonderzoek; de vondsten zelf zijn niet opnieuw bekeken. Periode volgens de melding: {ptxt}. "
                       f"De RD-coördinaat ligt {'in het vlak' if d == 0 else f'ca. {d} m buiten het vlak'} (begrenzing uit landelijke kaarten).")
                cit_art = ' ... '.join(dict.fromkeys(g['x']['lijn'] for g in groepen[:3])) or r['citaat'][:200]
            if not groepen: continue
            if any(g['onbekend'] for g in groepen): onz += ' Waar het aantal ontbreekt, geeft de bron geen telling (code 9999).'
            st_bw = 'A' if c4 and any(periode_van(g['x']['begin'], g['x']['eind'])[1] == 'A' for g in groepen) else 'O'    # fase 4: A waar de melding een steentijdvondst binnen één periode noemt
            bw.append({'onderwerp': 'archeologie', 'status': st_bw, 'betrouwbaarheid': 'middel', 'bronnen': [{'id': rid_a, **pg}], 'onzekerheid': onz,
                       'tekst': f"{wie} {p['naam']} ligt volgens ARCHIS ({'versie 2, 2002–2015' if a2 else 'stand 2002' if a1 else 'melding ' + nr}) een {'waarneming' if (a1 or a2) else 'vondstmelding'} ({nr}{', ' + plaats if plaats else ''}) met {opsomming}. Periode: {ptxt}.",
                       'citaat': cit_art})
            for g in groepen:
                pr, st = periode_van(g['x']['begin'], g['x']['eind'])
                e = perioden.setdefault(pr, {'periode': pr, 'cultuur': None, 'status': st, 'betrouwbaarheid': 'laag' if st == 'O' else 'middel', 'bronnen': [{'id': rid_a, **pg}],
                                             'opmerking': f"{label}: {periodetekst(g['x']['begin'], g['x']['eind'])} (ARCHIS-code {g['x']['begin']}-{g['x']['eind']})."})
                if st == 'A' and e['status'] == 'O': e.update(status='A', betrouwbaarheid='middel')
            tmp = f'V{len(vp) + 1}'
            soort = 'vuursteenvondsten' if any(g['x']['matcode'] == 'SVU' for g in groepen) else ('aardewerkvondsten' if any(g['x']['matcode'] == 'KER' for g in groepen) else 'steenvondsten')
            vp.append({'tmp_id': tmp, 'naam': f"{plaats or p['naam']}, {soort} ({label})", 'context': 'onbekend', 'locatie_nauwkeurigheid': lig_n, 'gevoelig': False,
                       'coordinaat_rd': [int(r['x']), int(r['y'])],
                       'ligging': {'tekst': (f"RD-coördinaat van de waarneming in de ARCHIS-2-database (de bron geeft geen nauwkeurigheid; ca. 100 m aangehouden); " if a2 else f"RD-coördinaat van de waarneming in de ARCHIS-1-database (nauwkeurigheid volgens de bron: {prec}); " if a1 else "RD-coördinaat van de vondstmelding in een bijlage van het rapport; ")
                                   + (('in het gebied (vlak uit de geomorfologische kaart).' if c4 else 'in het stuifzandvlak.') if d == 0 else (f'ca. {d} m buiten het gebied (vlak uit de geomorfologische kaart).' if c4 else f'ca. {d} m buiten het stuifzandvlak.')),
                                   'nauwkeurigheid': lig_n, 'bronnen': [{'id': rid_l, **pg}], 'citaat': r['citaat'] if (a1 or a2) else ' '.join(r['cellen'][:5])},
                       'opmerking': 'Complextype en context niet overgenomen.'})
            for g in groepen[:6]:
                x = g['x']
                pr, st = periode_van(x['begin'], x['eind'])
                if x['matcode'] == 'SVU': code = CODE.get(x['algcode'], 'vuursteen-alg')
                elif x['matcode'] == 'KER': code = 'aardewerk'
                else: code = 'steen-alg'
                enk, meer = sing(x['type'])
                vd.append({'vindplaats_tmp_id': tmp, 'domein': 'archeologie', 'vondsttype': code, 'aantal': g['n'] or None, 'determinatie': 'melding', 'periode': pr, 'cultuur': None, 'status': st,
                           'betrouwbaarheid': 'middel' if st == 'A' else 'laag', 'bronnen': [{'id': rid_a, **pg}],
                           'omschrijving': (f"{g['n']} {enk if g['n'] == 1 else meer}" if g['n'] else f"{meer.capitalize()} (aantal onbekend)") + f" van {x['materiaal'].lower()}, {periodetekst(x['begin'], x['eind'])}.",
                           'onzekerheid': onz, 'citaat': x['lijn']})
        if not vp: continue
        T, U = len(melds), al_in_atlas + len(vp)
        zin = (f"In de open ARCHIS-databases (versie 1 uit 2002 en versie 2, 2002–2015) staan {T} waarneming{'en' if T > 1 else ''} met steentijdvondsten in of vlak bij het gebied"
               + (f"; {U} {'staat' if U == 1 else 'staan'} hier uitgewerkt" if T > U or bestaand else '') + '. De vondsten zelf zijn niet opnieuw bekeken; meldingen na 2015 staan niet in deze bronnen.')
        zandzin = None
        if gid in zand and p.get('categorie') != 'cat1' and gid in zand_ha and not (bestaand and 'ha open, onbegroeid zand' in (p.get('samenvatting') or '')):
            ha = f"{zand_ha[gid]:.1f}".replace('.', ',')
            zandzin = f"Op de topografische kaart (TOP10NL, stand {TOP10_STAND}) ligt hier ca. {ha} ha open, onbegroeid zand."
            tb = f"T{len(bronnen) + 1}"
            bronnen[('top10', 't')] = {'tmp_id': tb, 'type': 'overheid', 'betrouwbaarheid': 'hoog', 'auteurs': 'Kadaster',
                'titel': f'Basisregistratie Topografie: TOP10NL (terreinvlakken, terreintype zand), stand {TOP10_STAND}', 'jaar': 2026, 'uitgave': 'PDOK OGC API Features, collectie terrein_vlak',
                'url': 'https://api.pdok.nl/brt/top10nl/ogc/v1/collections/terrein_vlak', 'ingezien': True, 'licentie': 'CC BY 4.0', 'licentieUrl': 'https://creativecommons.org/licenses/by/4.0/deed.nl',
                'bronvermelding': 'Kadaster, BRT TOP10NL (PDOK), CC BY 4.0',
                'opmerking': f'Licentie volgens de PDOK-landingspagina van de API. Collectie bijgewerkt {TOP10_STAND}, opgehaald 12-12-2026. Per object loopt de bronactualiteit uiteen (2002–2025).'}
            bw.append({'onderwerp': 'landschap', 'status': 'C', 'betrouwbaarheid': 'middel', 'bronnen': [{'id': tb}], 'berekend': True,
                       'tekst': f"De topografische kaart (TOP10NL) toont binnen dit gebied ca. {ha} ha open, onbegroeid zand (terreintype zand).",
                       'onzekerheid': 'Berekend door de kaartvlakken van TOP10NL (schaal 1:10.000) met het gebiedsvlak te snijden; afgravingen en kustduinen volgens de geomorfologische kaart zijn weggelaten. '
                                      'De objecten hebben een bronactualiteit tussen 2002 en 2025; stuifzand onder lichte begroeiing of dichtgegroeide plekken kunnen afwijken.'})
        gebruikt = json.dumps([bw, list(perioden.values()), vp, vd])
        bronnen = {k: b for k, b in bronnen.items() if f'"{b["tmp_id"]}"' in gebruikt}     # geen bron zonder gebruik (bijv. als alle regels van een rapport geen steentijdvondst hadden)
        doc = {'gebied_id': gid, 'bronnen': list(bronnen.values()), 'beweringen': bw, 'perioden': list(perioden.values()), 'vindplaatsen': vp, 'vondsten': vd}
        nrs = ', '.join(k[6] for k in kand)
        if bestaand:
            doc['samenvatting_toevoegen'] = ' '.join(x for x in (zandzin, zin) if x)
            doc['verwijder_open_vragen_met'] = 'Geen steentijdvondsten gevonden in openbare bronnen'
            fn = os.path.join(WERK, 'aanvullen', gid + '.json')
        else:
            fam = [x for x in ('Paleolithicum', 'Mesolithicum', 'Neolithicum') if any(x.lower()[:4] in b['tekst'].lower() for b in bw)]
            doc['tijdlijn'] = []
            totaal_g = len(melds)
            gem = f" in {p['gemeente']}" if p.get('gemeente') and p['gemeente'] != 'None' else ''
            if c4:
                basis = (p.get('samenvatting') or '').strip()
                famA = [x for x in ('Paleolithicum', 'Mesolithicum', 'Neolithicum') if any({'mp': 'Paleolithicum', 'lp': 'Paleolithicum', 'meso': 'Mesolithicum', 'neo': 'Neolithicum'}.get(q['periode']) == x for q in perioden.values() if q['status'] == 'A')]
                perzin = ('Meldingen die in één steentijdperiode gedateerd zijn, noemen het ' + (', '.join(famA[:-1]) + ' en ' + famA[-1] if len(famA) > 1 else famA[0]) + '.') if famA else 'Geen enkele melding is binnen één steentijdperiode gedateerd.'
                sam = ' '.join(x for x in (basis, zin, perzin) if x)
            elif zandzin:
                basis = (p.get('samenvatting') or '').replace('Archeologie is hier nog niet onderzocht voor de atlas.', '').strip()
                sam = ' '.join(x for x in (basis, zandzin, zin) if x)
            else:
                sam = (f"Stuifzandgebied{gem}. " + zin[0].upper() + zin[1:]) if not fam else (f"Stuifzandgebied{gem}. " + zin + f" Het gaat onder meer om vuursteen uit het {', '.join(fam[:-1]) + ' en ' + fam[-1] if len(fam) > 1 else fam[0]}.")
            doc['nieuw_gebied'] = {'naam': p['naam'], 'samenvatting': sam}
            doc['open_vragen'] = ['Zijn er nieuwere meldingen (na 2015) of rapporten over dit gebied, en welke plekken liggen op de landvorm zelf?' if c4 else 'Zijn er nieuwere meldingen (na 2015) of rapporten over dit gebied, en welke plekken liggen in het stuifzand zelf?']
            fn = os.path.join(WERK, gid + '.json')
        json.dump(doc, open(fn, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        totaal += len(vp)
        print(('aanvullen' if bestaand else 'nieuw'), gid, p['naam'], len(vp), 'vindplaatsen', len(vd), 'vondsten ->', os.path.basename(fn))
    print('totaal', totaal, 'vindplaatsen')


def wachtrij_bijwerken(datum):
    """Zet de gebieden met een werkbestand (nieuw) op 'uitgewerkt' in docs/wachtrij-actief-stuifzand.json en docs/wachtrij-zandzichtbaar.json,
    met notitie 'meldingenbestand <datum>'. De andere open gebieden krijgen de notitie dat er geen steentijdmelding binnen 100 m ligt."""
    treff = {}
    for t in csv.DictReader(open(os.path.join(MAP, 'treffers.csv'), encoding='utf-8')): treff[t['gebied_id']] = treff.get(t['gebied_id'], 0) + 1
    for fnaam in ('wachtrij-actief-stuifzand.json', 'wachtrij-zandzichtbaar.json'):
        fn = os.path.join(REPO, 'docs', fnaam)
        w = json.load(open(fn, encoding='utf-8')); n = m = 0
        for g in w['gebieden']:
            if g['status'] not in ('open', 'doorzocht-niets', 'later'): continue
            wf = os.path.join(WERK, g['id'] + '.json')
            oude = re.sub(r'^meldingenbestand [\d-]+: (geen steentijdmelding binnen 100 m van het vlak \([^)]*\)|\d+ melding\w* binnen 100 m[^;]*); ', '', g.get('notitie') or '')
            if os.path.exists(wf) and 'nieuw_gebied' in json.load(open(wf, encoding='utf-8')):
                d = json.load(open(wf, encoding='utf-8'))
                g.update(status='uitgewerkt', datum=datum, notitie=f"meldingenbestand {datum}: {len(d['vindplaatsen'])} meldingen ({'was ' + g['status']}); " + oude)
                n += 1
            elif g['id'] in treff:
                g['notitie'] = (f"meldingenbestand {datum}: {treff[g['id']]} melding{'en' if treff[g['id']] > 1 else ''} binnen 100 m van het vlak (ARCHIS 1 en 2), alleen sporen of nummers die al in de atlas staan; geen nieuwe steentijdvondsten om uit te werken; ") + oude; m += 1
            else:
                g['notitie'] = f"meldingenbestand {datum}: geen steentijdmelding binnen 100 m van het vlak (ARCHIS 1 en 2 en rapportbijlagen); " + oude; m += 1
        w['bijgewerkt'] = datum
        json.dump(w, open(fn, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print(fnaam, ':', n, 'gebieden op uitgewerkt gezet;', m, 'zonder treffer van een notitie voorzien')

ZIN_RE = re.compile(r'In de open ARCHIS-databases \(versie 1 uit 2002 en versie 2, 2002–2015\) staan \d+ waarnemingen? met steentijdvondsten in of vlak bij het gebied(?:; \d+ staat? hier uitgewerkt|; \d+ staan hier uitgewerkt)?\. De vondsten zelf zijn niet opnieuw bekeken; meldingen na 2015 staan niet in deze bronnen\.')


def samenvattingen_bijwerken():
    """Laat de zin over het aantal ARCHIS-waarnemingen kloppen met de atlas (sinds 1.19.3): T = treffers van het gebied (ARCHIS 1 en 2 en rapportbijlagen, binnen het vlak of
    op ten hoogste 100 m), U = daarvan met een vindplaats in dit gebied. Schrijft data/gebieden.geojson; daarna `npm run kaartbestanden`."""
    gf = os.path.join(REPO, 'data', 'gebieden.geojson')
    geo = json.load(open(gf, encoding='utf-8'))
    vps = json.load(open(os.path.join(REPO, 'data', 'vindplaatsen.geojson'), encoding='utf-8'))['features']
    eigen = {}
    for v in vps: eigen.setdefault(v['properties']['gebied_id'], []).append(v)
    nrs = {}
    for t in csv.DictReader(open(os.path.join(MAP, 'treffers.csv'), encoding='utf-8')):
        n = t['meldingnummer']; nrs.setdefault(t['gebied_id'], set()).add(n[3:] if n[:3] in ('A1-', 'A2-') else n)
    n_gewijzigd = 0
    for f in geo['features']:
        p = f['properties']
        if not ZIN_RE.search(p.get('samenvatting') or ''): continue
        hooi = json.dumps(eigen.get(p['id'], []), ensure_ascii=False)
        T = len(nrs.get(p['id'], ()))
        U = sum(1 for nr in nrs.get(p['id'], ()) if re.search(r'(?<![\d.])(' + re.escape(nr) + '|' + re.escape(f'{int(nr):,}'.replace(',', '.') if nr.isdigit() else nr) + r')(?!\d)', hooi))
        if T == 0: continue
        zin = (f"In de open ARCHIS-databases (versie 1 uit 2002 en versie 2, 2002–2015) staan {T} waarneming{'en' if T > 1 else ''} met steentijdvondsten in of vlak bij het gebied"
               + (f"; {U} {'staat' if U == 1 else 'staan'} hier uitgewerkt" if T > U else '') + '. De vondsten zelf zijn niet opnieuw bekeken; meldingen na 2015 staan niet in deze bronnen.')
        nieuw = ZIN_RE.sub(lambda m: zin, p['samenvatting'])
        if nieuw != p['samenvatting']: p['samenvatting'] = nieuw; n_gewijzigd += 1
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import importeer as I
    I.bewaar('gebieden.geojson', geo)
    print(n_gewijzigd, 'samenvattingen aangepast')


if __name__ == '__main__':
    if '--samenvattingen' in sys.argv: samenvattingen_bijwerken()
    elif '--wachtrij' in sys.argv: wachtrij_bijwerken('2026-12-12')
    else: hoofd()
