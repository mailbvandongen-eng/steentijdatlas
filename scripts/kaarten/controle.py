"""Controle van de kaartenobjecten (1.35.0): elk citaat „veld: waarde; ...” in de beweringen moet exact overeenkomen met de velden van het object in de oogst
(oogst-kaarten/<bron>.geojson, object-ID in de paginaverwijzing FL-/DH-). Geen persoonsnamen. Gebruik: python3 -I scripts/kaarten/controle.py"""
import json, os, re, sys, glob
REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
OOGST = '/root/gisdata/steentijd/oogst-kaarten'
BRON = {'FL-': 'flevoland-amk-2023', 'DH-': 'denhaag-vindplaatsen'}
obj = {}
for pre, bid in BRON.items():
    for f in json.load(open(f'{OOGST}/{bid}.geojson'))['features']: obj[pre + str(f['properties']['_bron_fid'])] = f['properties']
NAMEN = re.compile(r'Saaltink|Pelt|Huizenga|Wiesener|Fr[öo]ger|Vlam|Edens|Initiatiefnemers|Daan', re.I)
ok = fout = 0
for f in json.load(open(f'{REPO}/data/gebieden.geojson', encoding='utf-8'))['features']:
    p = f['properties']
    if 'kaarten-1.35.0' not in (p.get('verdieping') or []): continue
    for b in p['beweringen']:
        fid = b['bronnen'][0]['pagina']; o = obj.get(fid)
        q = re.search(r'„(.+?)”\.', b['tekst'])
        if not o or not q: fout += 1; print('GEEN OBJECT/CITAAT', p['id'], fid); continue
        paren = [x.split(': ', 1) for x in re.split(r'; (?=[a-z_]+: )', q.group(1))]
        if all(str(o.get(k)) == v for k, v in paren): ok += 1
        else: fout += 1; print('VERSCHIL', p['id'], fid, paren)
    if NAMEN.search(json.dumps(p, ensure_ascii=False)): fout += 1; print('NAAM', p['id'], p['naam'])
print('citaten gelijk aan de kaart:', ok, '; verschillen:', fout)
sys.exit(1 if fout else 0)
