"""Fase 3: archeologische verdieping per stuifzandgebied samenvoegen met de atlas.

Invoer: werk/fase3/<gebied>.json (bronnenonderzoek, met letterlijke citaten als bewijs).
De citaten zijn gecontroleerd met scripts/fase3_citaatcheck.py; ze komen niet op de site.
Draait eenmalig na scripts/fase2/bouw_stuifzand.py. Opnieuw draaien slaat al verwerkte gebieden over.
"""
import json, os, re, sys

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DATA = os.path.join(REPO, 'data')
WERK = os.path.join(REPO, 'werk', 'fase3')
VANDAAG = '2026-12-14'  # datum van de laatste ronde (alleen voor nieuwe logregels)
MARKER = 'fase3'

# Nieuwe gebieden uit het onderzoek -> naam van het automatisch afgeleide stuifzandgebied (TOP10NL)
NIEUW_NAAR_TOP10 = {
    'NIEUW-aekingerzand': 'Aekingerzand of Kale Duinen',
    'NIEUW-drouwenerzand': 'Drouwenerzand',
    'NIEUW-wekeromse-zand': 'Wekeromse Zand',
}

SAMENVATTING = {
    'GB-0001': 'Open stuifzand met heide op de Noordwest-Veluwe, dat rond 1150–1250 begon te stuiven. Amateurs vonden hier sinds 1929 veel vuursteen uit het Mesolithicum, en enkele pijlpunten uit het Laat-Paleolithicum en het Neolithicum.',
    'GB-0002': 'Een van de grootste actieve stuifzanden van Europa, ontstaan in de 10e en 11e eeuw. In en rond het zand liggen tientallen vindplaatsen uit het Mesolithicum. Bij de opgravingen van Kootwijk kwam ook aardewerk uit het Neolithicum tevoorschijn.',
    'GB-0003': 'Groot stuifzandgebied in Midden-Brabant, ontstaan in de late middeleeuwen. Aan de zuid-, noord- en westrand zijn vuursteenvindplaatsen bekend uit het Laat-Paleolithicum, het Mesolithicum en het Neolithicum.',
}

NIEUWE_CODES = {
    'culturen': [
        {'id': 'vlaardingen', 'naam': 'Vlaardingencultuur', 'periode': 'neo', 'bronnen': [], 'bron_nodig': True},
        {'id': 'michelsberg', 'naam': 'Michelsbergcultuur', 'periode': 'neo', 'bronnen': [], 'bron_nodig': True},
        {'id': 'wikkeldraad', 'naam': 'Wikkeldraadcultuur', 'periode': 'neo', 'bronnen': [], 'bron_nodig': True},
    ],
    'archeologie': [
        {'id': 'bijl', 'naam': 'Bijl (niet nader bepaald)'},
        {'id': 'dissel', 'naam': 'Dissel of dwarsbijl'},
        {'id': 'steen-alg', 'naam': 'Bewerkt natuursteen (geen vuursteen)'},
    ],
}


def rd2wgs(x, y):
    """RD (EPSG:28992) naar WGS84 met de benaderingsformule van Schreutelkamp & Strang van Hees (nauwkeurig op ca. 1 m)."""
    dX = (x - 155000) * 1e-5; dY = (y - 463000) * 1e-5
    Kp = [0, 2, 0, 2, 0, 2, 1, 4, 2, 4, 1]; Kq = [1, 0, 2, 1, 3, 2, 0, 0, 3, 1, 1]
    Kpq = [3235.65389, -32.58297, -0.24750, -0.84978, -0.06550, -0.01709, -0.00738, 0.00530, -0.00039, 0.00033, -0.00012]
    Lp = [1, 1, 1, 3, 1, 3, 0, 3, 1, 0, 2, 5]; Lq = [0, 1, 2, 0, 3, 1, 1, 2, 4, 2, 0, 0]
    Lpq = [5260.52916, 105.94684, 2.45656, -0.81885, 0.05594, -0.05607, 0.01199, -0.00256, 0.00128, 0.00022, -0.00022, 0.00026]
    lat = sum(Kpq[i] * dX ** Kp[i] * dY ** Kq[i] for i in range(11)); lon = sum(Lpq[i] * dX ** Lp[i] * dY ** Lq[i] for i in range(12))
    return round(52.15517440 + lat / 3600, 6), round(5.38720621 + lon / 3600, 6)


def laad(n):
    p = os.path.join(DATA, n)
    if n == 'gebieden.geojson':
        return json.load(open(p, encoding='utf-8'))
    return json.load(open(p, encoding='utf-8'))


def bewaar(n, d):
    p = os.path.join(DATA, n)
    with open(p, 'w', encoding='utf-8') as f:
        if n == 'gebieden.geojson':
            f.write('{"type":"FeatureCollection","features":[\n')
            f.write(',\n'.join(json.dumps(x, ensure_ascii=False, separators=(',', ':')) for x in d['features']))
            f.write('\n]}')
        else:
            json.dump(d, f, ensure_ascii=False, indent=1 if n != 'vondsten.json' else 1)
            f.write('\n')


def sleutel_url(u):
    return re.sub(r'^https?://(www\.)?', '', (u or '').rstrip('/')).lower()


def voorstel_naar_code(x):
    v = (x.get('voorstel_code') or '').lower()
    o = (x.get('omschrijving') or '').lower()
    if x.get('vondsttype') is None:
        if 'dissel' in v: return 'dissel'
        if 'steen-alg' in v: return 'steen-alg'
        if 'bijl' in v: return 'bijl'
    return x.get('vondsttype')


def voorstel_naar_cultuur(x):
    v = (x.get('voorstel_code') or '').lower() + ' ' + (x.get('omschrijving') or '').lower()
    if x.get('cultuur'): return x['cultuur']
    if 'vlaardingen' in v: return 'vlaardingen'
    if 'michelsberg' in v: return 'michelsberg'
    if 'wikkeldraad' in v: return 'wikkeldraad'
    return None


def handmatige_correcties(gid, d):
    """Aanpassingen na de citaatcontrole (zie CHANGELOG 1.1.0)."""
    if gid == 'GB-0002':
        for v in d['vondsten']:
            if v['omschrijving'].startswith('Pijlpunt, mogelijk van de Trechterbekercultuur'):
                # de Leidse publicatie (N3) was niet volledig in te zien; RAAP-bijlage 5 noemt het stuk wel
                v['bronnen'] = [r for r in v['bronnen'] if r['id'] == 'N1']
                v['onzekerheid'] = 'In ARCHIS geregistreerd als vuursteen uit het Midden-Neolithicum (Trechterbekercultuur). Het type pijlpunt is niet nader beschreven.'
            if v['omschrijving'].startswith('Aardewerk van de Enkelgrafcultuur'):
                v['omschrijving'] = 'Aardewerk van de Enkelgrafcultuur uit de opgraving Kootwijk 4.'
                v['bronnen'] = [r for r in v['bronnen'] if r['id'] == 'N1']
                v['onzekerheid'] = None
        for p in d['perioden']:
            if p.get('cultuur') == 'trb':
                p['bronnen'] = [r for r in p['bronnen'] if r['id'] == 'N1']
                p['opmerking'] = 'Vuursteen uit de opgraving Kootwijk 2, in ARCHIS geregistreerd als Trechterbekercultuur.'


def main():
    geb = laad('gebieden.geojson')
    bronnen = laad('bronnen.json')
    vps = laad('vindplaatsen.geojson')
    vondsten = laad('vondsten.json')
    klas = laad('classificatie.json')
    log = laad('wijzigingen.json')

    # codelijsten uitbreiden
    for c in NIEUWE_CODES['culturen']:
        if c['id'] not in {x['id'] for x in klas['culturen']}: klas['culturen'].append(c)
    for c in NIEUWE_CODES['archeologie']:
        if c['id'] not in {x['id'] for x in klas['vondsttypen']['archeologie']}: klas['vondsttypen']['archeologie'].append(c)

    opid = {f['properties']['id']: f for f in geb['features']}
    opnaam = {f['properties']['naam']: f for f in geb['features']}
    url_naar_id = {sleutel_url(b.get('url')): b['id'] for b in bronnen if b.get('url')}
    titel_naar_id = {b['titel'].lower(): b['id'] for b in bronnen}
    b_nr = max(int(b['id'][2:]) for b in bronnen)
    vp_nr = max([int(f['properties']['id'][3:]) for f in vps['features']] + [0])
    v_nr = max([int(v['id'][2:]) for v in vondsten] + [0])

    for fn in sorted(os.listdir(WERK)):
        if not fn.endswith('.json'): continue
        d = json.load(open(os.path.join(WERK, fn), encoding='utf-8'))
        if 'gebied_id' not in d: continue   # bv. wachtrij.json
        gid = d['gebied_id']
        if gid in NIEUW_NAAR_TOP10:
            f = opnaam.get(NIEUW_NAAR_TOP10[gid]) or next((x for x in geb['features'] if x['properties'].get('top10_naam') == NIEUW_NAAR_TOP10[gid]), None)
            if not f: sys.exit(f'gebied voor {gid} niet gevonden; eerst fase 2 draaien')
        else:
            f = opid[gid]
        p = f['properties']
        # bestaand fase 2-gebied met eigen gegevens uit het onderzoek (ronde 12-12-2026)
        vondstrijk = p.get('import') in ('fase4-vondstrijk', 'fase4-donken', 'fase4-donken-amk', 'fase4-waterranden')   # fase 4: cat4-gebied dat al registratie 'voorbeeld' heeft; de markering blijft staan
        uit_onderzoek = gid in NIEUW_NAAR_TOP10 or ('nieuw_gebied' in d and (p.get('registratie') == 'afgeleid' or vondstrijk))
        if MARKER in p.get('verdieping', []):
            print('al verwerkt:', p['id'], p['naam']); continue
        handmatige_correcties(gid, d)

        # bronnen
        tmp = {}
        for b in d['bronnen']:
            bestaand = url_naar_id.get(sleutel_url(b.get('url'))) if b.get('url') else None
            bestaand = bestaand or titel_naar_id.get(b['titel'].lower())
            if bestaand:
                tmp[b['tmp_id']] = bestaand; continue
            b_nr += 1
            nid = f'B-{b_nr:03d}'
            opm = b.get('opmerking')
            if b.get('ingezien') is False or b.get('niet_ingezien'):
                opm = ('Niet zelf ingezien; ' + (opm or 'genoemd in een andere bron.')).strip()
            auteurs = b.get('auteurs') or ('Wikipedia-bijdragers' if 'wikipedia' in (b.get('uitgave') or '').lower()
                                            else 'Ministerie van LNV' if 'natura2000' in (b.get('uitgave') or '').lower() else None)
            nieuw = {'id': nid, 'type': b['type'], 'betrouwbaarheid': b['betrouwbaarheid'], 'auteurs': auteurs, 'titel': b['titel'],
                     'jaar': b.get('jaar'), 'uitgave': b.get('uitgave'), 'pagina': b.get('pagina'), 'doi': b.get('doi'), 'url': b.get('url'),
                     'licentie': b.get('licentie'), 'licentieUrl': b.get('licentieUrl'), 'bronvermelding': b.get('bronvermelding')}
            if opm: nieuw['opmerking'] = opm
            nieuw = {k: v for k, v in nieuw.items() if v not in (None, '')}
            bronnen.append(nieuw); tmp[b['tmp_id']] = nid
            if b.get('url'): url_naar_id[sleutel_url(b['url'])] = nid
            titel_naar_id[b['titel'].lower()] = nid
        ref = lambda lijst: [{**({'id': tmp[r['id']]}), **({'pagina': str(r['pagina'])} if r.get('pagina') else {})} for r in (lijst or []) if r['id'] in tmp]
        # dubbele verwijzingen samenvoegen
        def uniek(lijst):
            gezien, uit = set(), []
            for r in lijst:
                k = (r['id'], r.get('pagina'))
                if k not in gezien: gezien.add(k); uit.append(r)
            return uit

        # nieuw gebied: gegevens uit het onderzoek, begrenzing uit fase 2
        if uit_onderzoek:
            n = d['nieuw_gebied']
            p.setdefault('top10_naam', p['naam'])
            for k in ('naam', 'provincie', 'gemeente', 'regio', 'toestand', 'toegankelijkheid', 'samenvatting'):
                if n.get(k): p[k] = n[k]
            p['registratie'] = 'voorbeeld'
            if not vondstrijk: p.pop('import', None)
        else:
            p['samenvatting'] = SAMENVATTING[gid]

        # beweringen
        hand = [b for b in p['beweringen'] if not b.get('auto')]
        if gid == 'GB-0002':   # 700 ha staat niet (meer) in B-022: weglaten
            hand = [b for b in hand if 'B-022' not in [r['id'] for r in b['bronnen']]]
        for b in hand:         # B-019 werkt niet meer; B-037 bevestigt dezelfde periode
            if [r['id'] for r in b['bronnen']] == ['B-019']: b['bronnen'] = [{'id': 'B-037'}]
        if gid in ('GB-0001',):  # Oppenheim-bewering staat ook in het onderzoek, met betere tekst
            hand = [b for b in hand if not b['tekst'].startswith('Oppenheim beschreef in 1929')]
        auto = [b for b in p['beweringen'] if b.get('auto')]
        nieuw_bew = []
        for b in d['beweringen']:
            nb = {'onderwerp': b['onderwerp'], 'status': b['status'], 'betrouwbaarheid': b['betrouwbaarheid'], 'tekst': b['tekst'], 'bronnen': uniek(ref(b['bronnen']))}
            if b.get('onzekerheid'): nb['onzekerheid'] = b['onzekerheid']
            nieuw_bew.append(nb)
        p['beweringen'] = hand + nieuw_bew + auto

        # perioden (onderzoek gaat voor, oude zonder tegenhanger blijven)
        nieuw_per = []
        for x in d['perioden']:
            c = voorstel_naar_cultuur(x)
            np_ = {'periode': x['periode'], 'cultuur': c, 'status': x['status'], 'betrouwbaarheid': x['betrouwbaarheid'], 'bronnen': uniek(ref(x['bronnen']))}
            if x.get('opmerking'): np_['opmerking'] = x['opmerking']
            if np_['bronnen'] or np_['status'] == 'O': nieuw_per.append(np_)
        sleutels = {(x['periode'], x['cultuur']) for x in nieuw_per}
        p['perioden'] = [x for x in p.get('perioden', []) if (x['periode'], x['cultuur']) not in sleutels] + nieuw_per
        for x in p['perioden']:   # status O zonder bron mag niet als periode-toekenning: dan bron van de bewering
            if not x['bronnen']: x['bronnen'] = []
        p['perioden'] = [x for x in p['perioden'] if x['bronnen']]

        # tijdlijn
        oud_tl = {(x['label'], x['tekst']) for x in p.get('tijdlijn', [])}
        for x in d['tijdlijn']:
            nt = {'t': x['t'], 'label': x['label'], 'soort': x['soort'], 'tekst': x['tekst'], 'bronnen': uniek(ref(x['bronnen']))}
            if x.get('onzeker'): nt['onzeker'] = True
            if (nt['label'], nt['tekst']) not in oud_tl and nt['bronnen']: p.setdefault('tijdlijn', []).append(nt)

        p['open_vragen'] = d.get('open_vragen', [])

        # vindplaatsen en vondsten
        vp_map = {}
        for v in d['vindplaatsen']:
            vp_nr += 1
            vid = f'VP-{vp_nr:04d}'
            vp_map[v['tmp_id']] = vid
            geom = None
            if v.get('coordinaat_rd') and not v.get('coordinaat'):   # 1.8.0: RD-coördinaat uit de bron
                la, lo = rd2wgs(*v['coordinaat_rd']); v['coordinaat'] = [lo, la]
            if v.get('coordinaat') and not v.get('gevoelig'):
                geom = {'type': 'Point', 'coordinates': [round(v['coordinaat'][0], 5), round(v['coordinaat'][1], 5)]}
            if v.get('punten_rd') and not v.get('gevoelig'):        # 1.8.0: meerdere punten [label, x, y] in RD
                geom = {'type': 'MultiPoint', 'coordinates': [[round(c, 6) for c in reversed(rd2wgs(x, y))] for _, x, y in v['punten_rd']]}
            opm = '; '.join(x for x in [v.get('ligging_tekst'), v.get('opmerking')] if x) or None
            props = {'id': vid, 'gebied_id': p['id'], 'naam': v['naam'], 'context': v['context'],
                     'locatie_nauwkeurigheid': v['locatie_nauwkeurigheid'], 'gevoelig': bool(v.get('gevoelig')),
                     'registratie': 'voorbeeld', 'opmerking': opm}
            # ligging zoals de bron die geeft (regel Bob 12-12-2026): tekst, nauwkeurigheid en bron; citaat blijft in werk/
            if v.get('ligging'):
                L = v['ligging']
                props['ligging'] = {'tekst': L['tekst'], 'nauwkeurigheid': L['nauwkeurigheid'], 'bronnen': uniek(ref(L['bronnen']))}
                if L.get('citaat') and props['ligging']['bronnen']: props['ligging']['bronnen'][0]['citaat'] = L['citaat']
                if v.get('punten_rd'): props['ligging']['labels'] = [l for l, _, _ in v['punten_rd']]
                if L['nauwkeurigheid'] == 'alleen gebied': geom = None
            vps['features'].append({'type': 'Feature', 'geometry': geom, 'properties': props})
        for x in d['vondsten']:
            if x['vindplaats_tmp_id'] not in vp_map: continue
            v_nr += 1
            nv = {'id': f'V-{v_nr:04d}', 'vindplaats_id': vp_map[x['vindplaats_tmp_id']], 'domein': x['domein'],
                  'vondsttype': voorstel_naar_code(x), 'aantal': x.get('aantal'), 'determinatie': x['determinatie'],
                  'periode': x.get('periode'), 'cultuur': voorstel_naar_cultuur(x), 'status': x['status'],
                  'betrouwbaarheid': x['betrouwbaarheid'], 'bronnen': uniek(ref(x['bronnen'])),
                  'omschrijving': x['omschrijving'], 'onzekerheid': x.get('onzekerheid'), 'registratie': 'voorbeeld'}
            vondsten.append(nv)

        p.setdefault('verdieping', []).append(MARKER)
        log.append({'datum': VANDAAG, 'door': 'Claude (bronnenonderzoek fase 3)', 'object': p['id'],
                    'toelichting': f"Archeologische verdieping {p['naam']}: {len(nieuw_bew)} beweringen, {len(d['vindplaatsen'])} vindplaatsen, {len(d['vondsten'])} vondsten; citaten gecontroleerd tegen de bronnen."})
        print('verwerkt:', p['id'], p['naam'], len(nieuw_bew), 'beweringen')

    bewaar('gebieden.geojson', geb); bewaar('bronnen.json', bronnen); bewaar('vindplaatsen.geojson', vps)
    bewaar('vondsten.json', vondsten); bewaar('classificatie.json', klas); bewaar('wijzigingen.json', log)


if __name__ == '__main__':
    main()
