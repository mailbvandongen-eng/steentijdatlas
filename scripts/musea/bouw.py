"""Museumvondsten (1.33.0): bouwt data/musea.json uit /root/gisdata/steentijd/oogst-musea/objecten.jsonl.

Bron: Europeana / Collectie Nederland, metadata CC0 1.0. Ligging = alleen plaats- of gemeentenaam uit het museumrecord, geocodeerd naar het
middelpunt van woonplaats of gemeente (nooit preciezer). Objecten zonder coordinaat worden alleen geteld. Foto's: niet in de repo; de kaart
laat de Europeana-miniatuur zien (https://api.europeana.eu/thumbnail/v3/200/<md5 van de afbeeldings-URL>), alleen bij CC0/PDM/CC BY/CC BY-SA.
Geen persoonsnamen: velden als schenker, vinder, 'subject' (bevat o.a. 'Collectie <naam>') en beschrijvingen zijn niet overgenomen; lokale
plaatsnamen met een naam van een persoon of een adres vallen weg.
Gebiedsblok: alleen plaatsniveau (woonplaats); het middelpunt moet in of <= 1 km van het gebied liggen.
Gebruik: python3 -I scripts/musea/bouw.py
"""
import json, hashlib, re, os, collections
import shapely, numpy as np
from shapely.geometry import shape, Point
from shapely.strtree import STRtree
from pyproj import Transformer

HIER = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.abspath(os.path.join(HIER, '..', '..'))
BRON = '/root/gisdata/steentijd/oogst-musea/objecten.jsonl'
UIT = os.path.join(REPO, 'data', 'musea.json')
NIET_TITEL = {'glasnegatief', 'daklei'}     # geen voorwerpen (foto van een opgraving, dakpan)
NAAMGEVAAR = re.compile(r"erve |terrein|hannie|graaf|stolk|r[oö]mer|fransman|kuipers|bruyten|huis van|hof\b|hoeve|boerderij|familie|fam\.|dhr|mevr|sint elisabeth|bedelaar|\d+$", re.I)
MUSEUM = {'National Museum of Antiquities': 'Rijksmuseum van Oudheden, Leiden', 'Museon-Omniversum': 'Museon-Omniversum, Den Haag',
          'Valkhof Museum': 'Valkhof Museum, Nijmegen', 'Museum Het Pakhuis': 'Museum Het Pakhuis, Ermelo', 'The province of North Holland': 'Provincie Noord-Holland'}
LIC = {'CC BY 4.0': 'CC BY 4.0', 'CC BY-SA 4.0': 'CC BY-SA 4.0', 'Public Domain Mark 1.0': 'Public Domain Mark', 'CC0 1.0': 'CC0'}
LICURL = {'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/', 'CC BY-SA 4.0': 'https://creativecommons.org/licenses/by-sa/4.0/', 'Public Domain Mark': 'https://creativecommons.org/publicdomain/mark/1.0/', 'CC0': 'https://creativecommons.org/publicdomain/zero/1.0/'}


def lokaal(cit):
    for p in cit.split('; '):
        pp = [x.strip() for x in p.split(', ')]
        if pp[0] == 'Nederland' and len(pp) >= 5:
            t = ', '.join(pp[4:]).strip()
            if t and t.lower() not in ('onbekend', 'nederland') and not NAAMGEVAAR.search(t) and len(t) < 60:
                return t.replace('?', '').strip()
    return ''


def main():
    rows = [json.loads(l) for l in open(BRON, encoding='utf-8')]
    musea = []; lics = []
    groepen = {}; tel = collections.Counter()
    for o in rows:
        if o['titel'].strip().lower() in NIET_TITEL: tel['uitgesloten (geen voorwerp)'] += 1; continue
        g = o.get('geocodering') or {}
        tel['totaal'] += 1
        if not g.get('lon'):
            tel['zonder coordinaat'] += 1; tel['zonder coordinaat: ' + (g.get('niveau') or 'geen')] += 1; continue
        plaats = g['niveau'].startswith('plaats')
        naam = g['woonplaats'] if plaats else g['gemeente']
        sl = (round(g['lon'], 5), round(g['lat'], 5))
        gr = groepen.setdefault(sl, {'n': naam, 'k': 'p' if plaats else 'g', 'x': sl[0], 'y': sl[1], 'gm': g.get('gemeente'), 'pv': g.get('provincie'), 'o': []})
        mus = MUSEUM.get(o['museum'], o['museum'])
        if mus not in musea: musea.append(mus)
        lic = LIC.get(o.get('foto_licentie') or '', '') if o.get('foto_url') else ''
        if lic and lic not in lics: lics.append(lic)
        foto = hashlib.md5(o['foto_url'].encode()).hexdigest() if lic else ''
        typ = ' ; '.join(o.get('objecttype') or [])
        titel = o['titel'].strip()
        per = ' ; '.join(o.get('periode_cultuur') or [])
        inv = ' ; '.join(o.get('inventarisnummer') or [])
        gr['o'].append([titel, '' if typ.lower() == titel.lower() else typ, per, musea.index(mus), inv, o['url'], foto, lics.index(lic) if lic else -1, lokaal(o['vindplaats_citaat']),
                        ' ; '.join(o.get('materiaal') or [])])
        tel['op de kaart'] += 1; tel['foto'] += bool(foto)
    gl = sorted(groepen.values(), key=lambda g: -len(g['o']))
    for g in gl: g['o'].sort(key=lambda r: (r[3], r[0].lower(), r[4]))
    # gebieden: woonplaats-middelpunt in of <= 1 km van het gebied
    geb = json.load(open(os.path.join(REPO, 'data', 'gebieden.geojson'), encoding='utf-8'))
    tr = Transformer.from_crs(4326, 28992, always_xy=True).transform
    vl = []; ids = []
    for f in geb['features']:
        if f['geometry']: vl.append(shapely.transform(shape(f['geometry']), lambda a: np.column_stack(tr(a[:, 0], a[:, 1])))); ids.append(f['properties']['id'])
    boom = STRtree(vl); koppel = {}
    for i, g in enumerate(gl):
        if g['k'] != 'p': continue
        p = Point(tr(g['x'], g['y']))
        for j in boom.query(p.buffer(1000)):
            d = vl[j].distance(p)
            if d <= 1000: koppel.setdefault(ids[j], []).append([i, int(round(d / 100.0)) * 100])
    tel['gebieden met museumvondsten'] = len(koppel)
    bron = {'naam': 'Europeana / Collectie Nederland (Dutch Collections for Europe)', 'url': 'https://www.europeana.eu/', 'licentie': 'CC0 1.0', 'stand': '2026-12-14',
            'thumb': 'https://api.europeana.eu/thumbnail/v3/200/'}
    uit = {'bron': bron, 'musea': musea, 'licenties': [{'n': l, 'u': LICURL[l]} for l in lics], 'telling': dict(tel),
           'groepen': [{'n': g['n'], 'k': g['k'], 'x': g['x'], 'y': g['y'], 'gm': g['gm'], 'pv': g['pv'], 'o': g['o']} for g in gl],
           'gebieden': {k: v for k, v in sorted(koppel.items())}}
    json.dump(uit, open(UIT, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    # klein bestand voor de gebiedspagina: groepen (naam, soort, aantal) en per gebied de nabije groepen met afstand in m
    klein = {'bron': bron, 'groepen': [[g['n'], g['k'], len(g['o']), sum(1 for o in g['o'] if o[6] and o[7] >= 0)] for g in gl], 'gebieden': uit['gebieden'], 'telling': dict(tel)}
    json.dump(klein, open(os.path.join(REPO, 'data', 'musea-gebieden.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(json.dumps(dict(tel), ensure_ascii=False, indent=1)); print(len(gl), 'groepen;', os.path.getsize(UIT) // 1024, 'KB')


if __name__ == '__main__': main()
