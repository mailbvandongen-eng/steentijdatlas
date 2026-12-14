"""Fase 3: vindplaatsen en vondsten toevoegen aan een gebied dat al is uitgewerkt (werk/fase3/aanvullen/<GB-id>.json).

Zelfde formaat als importeer.py (bronnen, beweringen, perioden, vindplaatsen, vondsten). Herhaalbaar: een gebied met
de markering 'aanvulling-<datum>' wordt overgeslagen. Optioneel 'verwijder_open_vragen_met': open vragen die met die tekst beginnen vervallen.
"""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import importeer as I

MARKER = 'aanvulling-1.31.0'   # per ronde; 1.29.0: 'aanvulling-1.29.0'; 1.28.0: 'aanvulling-1.28.0'; 1.27.0: 'aanvulling-1.27.0'; 1.26.0: 'aanvulling-1.26.0'; 1.25.0: 'aanvulling-1.25.0'; 1.24.0: 'aanvulling-1.24.0'; 1.23.0: 'aanvulling-1.23.0'; 1.22.0: 'aanvulling-1.22.0'; 1.21.0: 'aanvulling-1.21.0'; 1.19.3: 'aanvulling-1.19.3'; 1.19.0: 'aanvulling-1.19.0'; 1.17.0: 'aanvulling-1.17.0'; oude werkbestanden staan in aanvullen/ronde-*/; GB-0443 (ronde 6): 'aanvulling-2026-12-12'


def main():
    geb = I.laad('gebieden.geojson'); bronnen = I.laad('bronnen.json'); vps = I.laad('vindplaatsen.geojson')
    vondsten = I.laad('vondsten.json'); log = I.laad('wijzigingen.json')
    opid = {f['properties']['id']: f['properties'] for f in geb['features']}
    url_naar_id = {I.sleutel_url(b.get('url')): b['id'] for b in bronnen if b.get('url')}
    b_nr = max(int(b['id'][2:]) for b in bronnen)
    vp_nr = max([int(f['properties']['id'][3:]) for f in vps['features']] + [0])
    v_nr = max([int(v['id'][2:]) for v in vondsten] + [0])
    map_ = os.path.join(I.WERK, 'aanvullen')
    for fn in sorted(os.listdir(map_)):
        if not fn.endswith('.json'): continue
        d = json.load(open(os.path.join(map_, fn), encoding='utf-8'))
        p = opid[d['gebied_id']]
        if MARKER in p.get('verdieping', []):
            print('al verwerkt:', p['id'], p['naam']); continue
        tmp = {}
        for b in d['bronnen']:
            bestaand = url_naar_id.get(I.sleutel_url(b.get('url')))
            if bestaand: tmp[b['tmp_id']] = bestaand; continue
            b_nr += 1; nid = f'B-{b_nr:03d}'
            nieuw = {'id': nid, 'type': b['type'], 'betrouwbaarheid': b['betrouwbaarheid'], 'auteurs': b.get('auteurs'), 'titel': b['titel'],
                     'jaar': b.get('jaar'), 'uitgave': b.get('uitgave'), 'doi': b.get('doi'), 'url': b.get('url'), 'licentie': b.get('licentie'), 'licentieUrl': b.get('licentieUrl'),
                     'bronvermelding': b.get('bronvermelding'), 'opmerking': b.get('opmerking')}
            bronnen.append({k: v for k, v in nieuw.items() if v not in (None, '')}); tmp[b['tmp_id']] = nid
            if b.get('url'): url_naar_id[I.sleutel_url(b['url'])] = nid   # 1.31.0: dezelfde bron in meer gebieden (rijksmonumentenregister) maar één keer
        ref = lambda lijst: [{'id': tmp[r['id']], **({'pagina': str(r['pagina'])} if r.get('pagina') else {})} for r in (lijst or []) if r['id'] in tmp]
        for b in d.get('beweringen', []):
            nb = {'onderwerp': b['onderwerp'], 'status': b['status'], 'betrouwbaarheid': b['betrouwbaarheid'], 'tekst': b['tekst'], 'bronnen': ref(b['bronnen'])}
            if b.get('onzekerheid'): nb['onzekerheid'] = b['onzekerheid']
            p['beweringen'].append(nb)
        for u in d.get('bewering_bijwerken', []):   # 1.31.0: een bestaande AMK-bewering en -vindplaats aanvullen met het rijksmonument (tekst, extra bron, opmerking)
            for a in u['amk']:
                for b in p['beweringen']:
                    if any(r.get('pagina') == f'AMK-{a}' for r in b.get('bronnen', [])) and not any(r.get('pagina') == u['bron']['pagina'] for r in b['bronnen']):
                        b['tekst'] = b['tekst'].rstrip() + u['tekst']
                        b['bronnen'] += ref([u['bron']])
                for f in vps['features']:
                    q = f['properties']
                    if q['gebied_id'] == p['id'] and any(r.get('pagina') == f'AMK-{a}' for r in q.get('ligging', {}).get('bronnen', [])) and u['opmerking'] not in (q.get('opmerking') or ''):
                        q['opmerking'] = ((q.get('opmerking') or '').rstrip() + ' ' + u['opmerking']).strip()
        for x in d.get('perioden', []):
            np_ = {'periode': x['periode'], 'cultuur': x.get('cultuur'), 'status': x['status'], 'betrouwbaarheid': x['betrouwbaarheid'], 'bronnen': ref(x['bronnen'])}
            if x.get('opmerking'): np_['opmerking'] = x['opmerking']
            if not any((q['periode'], q['cultuur']) == (np_['periode'], np_['cultuur']) for q in p.get('perioden', [])): p.setdefault('perioden', []).append(np_)
        if d.get('verwijder_open_vragen_met'):
            p['open_vragen'] = [v for v in p.get('open_vragen', []) if not v.startswith(d['verwijder_open_vragen_met'])]
        if d.get('samenvatting_toevoegen'):   # eerdere zin over het aantal ARCHIS-1-waarnemingen (1.17.0) vervangen door de nieuwe, met totaal
            sam = p.get('samenvatting') or ''
            if not d.get('samenvatting_behoud'):   # AMK-ronde (1.21.0): de zin over ARCHIS blijft staan
                sam = re.sub(r'\s*In de open ARCHIS-1-database \(stand 2002\) staan .*?latere meldingen staan niet in deze bron\.', '', sam)
                sam = re.sub(r'\s*In de open ARCHIS-databases \(versie 1 uit 2002 en versie 2, 2002–2015\) staan .*?staan niet in deze bronnen\.', '', sam).strip()
            p['samenvatting'] = (sam + ' ' + d['samenvatting_toevoegen']).strip()
        if d.get('samenvatting_na_eerste_zin'):   # DANS-verdieping (1.22.0): het verhaal komt direct na de eerste zin, de ARCHIS/AMK-zinnen blijven staan
            sam = p.get('samenvatting') or ''
            eerste, _, rest = sam.partition('. ')
            p['samenvatting'] = (eerste + '. ' + d['samenvatting_na_eerste_zin'] + (' ' + rest if rest else '')).strip()
        for x in d.get('tijdlijn', []):
            nt = {'t': x['t'], 'label': x['label'], 'soort': x['soort'], 'tekst': x['tekst'], 'bronnen': ref(x['bronnen'])}
            if x.get('onzeker'): nt['onzeker'] = True
            if nt['bronnen'] and (nt['label'], nt['tekst']) not in {(y['label'], y['tekst']) for y in p.get('tijdlijn', [])}: p.setdefault('tijdlijn', []).append(nt)
        for v in d.get('open_vragen_toevoegen', []):
            if v not in p.setdefault('open_vragen', []): p['open_vragen'].append(v)
        vp_map = {}
        for v in d.get('vindplaatsen', []):
            vp_nr += 1; vid = f'VP-{vp_nr:04d}'; vp_map[v['tmp_id']] = vid
            L = v['ligging']
            if v.get('coordinaat_rd') and L['nauwkeurigheid'] != 'alleen gebied':
                la, lo = I.rd2wgs(*v['coordinaat_rd'])
                geom = {'type': 'Point', 'coordinates': [round(lo, 5), round(la, 5)]}
            else: geom = None   # 'alleen gebied' (bijvoorbeeld een groot AMK-terrein): geen punt
            lig = {'tekst': L['tekst'], 'nauwkeurigheid': L['nauwkeurigheid'], 'bronnen': ref(L['bronnen'])}
            if L.get('citaat') and lig['bronnen']: lig['bronnen'][0]['citaat'] = L['citaat']
            vps['features'].append({'type': 'Feature', 'geometry': geom, 'properties': {
                'id': vid, 'gebied_id': p['id'], 'naam': v['naam'], 'context': v['context'], 'locatie_nauwkeurigheid': v['locatie_nauwkeurigheid'],
                'gevoelig': False, 'registratie': 'voorbeeld', 'opmerking': v.get('opmerking'), 'ligging': lig}})
        for x in d.get('vondsten', []):
            v_nr += 1
            vondsten.append({'id': f'V-{v_nr:04d}', 'vindplaats_id': vp_map[x['vindplaats_tmp_id']], 'domein': x['domein'], 'vondsttype': x['vondsttype'],
                             'aantal': x.get('aantal'), 'determinatie': x['determinatie'], 'periode': x.get('periode'), 'cultuur': x.get('cultuur'),
                             'status': x['status'], 'betrouwbaarheid': x['betrouwbaarheid'], 'bronnen': ref(x['bronnen']),
                             'omschrijving': x['omschrijving'], 'onzekerheid': x.get('onzekerheid'), 'registratie': 'voorbeeld'})
        p.setdefault('verdieping', []).append(MARKER)
        log.append({'datum': I.VANDAAG, 'door': 'Claude (bronnenonderzoek fase 3)', 'object': p['id'],
                    'toelichting': f"Aanvulling {p['naam']}: {len(d.get('vindplaatsen', []))} vindplaats, {len(d.get('vondsten', []))} vondsten uit een extra bron; citaten gecontroleerd tegen de bron." + (f" {len(d['bewering_bijwerken'])} bestaande AMK-beschrijving(en) aangevuld met het rijksmonument." if d.get('bewering_bijwerken') else '')})
        print('aangevuld:', p['id'], p['naam'])
    I.bewaar('gebieden.geojson', geb); I.bewaar('bronnen.json', bronnen); I.bewaar('vindplaatsen.geojson', vps)
    I.bewaar('vondsten.json', vondsten); I.bewaar('wijzigingen.json', log)


if __name__ == '__main__':
    main()
