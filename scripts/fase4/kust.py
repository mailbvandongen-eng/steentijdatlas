"""Fase 4, stap 3 (1.28.0): suppleties en zandwinvakken langs de kust (Doggerland-zand).

Bronnen (alle open):
  - Suppletiedatabase van Rijkswaterstaat (537 suppleties 1952-2025, volume, type, begin- en einddatum, kustvak, raaibereik en de ligging van de
    rijksstrandpalen), als netCDF 'nourishments.nc' op Deltares OPeNDAP:
    https://opendap.deltares.nl/thredds/fileServer/opendap/rijkswaterstaat/suppleties/nourishments.nc
    Licentie volgens de metadata van het bestand: vrij te gebruiken voor onderzoek mits de bron wordt genoemd (RIJKSWATERSTAAT); zonder garantie.
    Die open vorm bevat geen winvak per suppletie.
  - Wingebieden op de Noordzee (Rijkswaterstaat Zee en Delta, WFS wingebieden_noordzee, laag zandwingebieden_vergund; CC0 1.0 volgens data.overheid.nl 61432).
  - Bijlage 1 'Geactualiseerd suppletieprogramma 2026' (Rijkswaterstaat, Programma Kustlijnzorg, noordzeeloket.nl): 24 geprogrammeerde suppleties met
    'Zandwinvak' per suppletie. Alleen daar noemt een open bron de koppeling suppletie - winvak; elders wordt niets gekoppeld.
  - ARCHIS 1+2 en AMK 2014 (zie docs/MELDINGEN.md): steentijdmeldingen en -terreinen binnen 250 m van het suppletievak.

  python3 -I scripts/fase4/kust.py haal    downloadt de bronnen naar /root/gisdata/steentijd/suppleties/ (netCDF lezen vraagt netCDF4: pip install --target /tmp/pylib netCDF4)
  python3 -I scripts/fase4/kust.py bouw    schrijft data/suppleties.json en data/zandwinvakken.json
"""
import csv, datetime as dt, json, os, re, subprocess, sys, urllib.request, warnings
warnings.filterwarnings('ignore')
HIER = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HIER); sys.path.insert(0, os.path.join(os.path.dirname(HIER), 'fase3'))
import vondstrijk as V
from shapely.geometry import shape, Point, LineString, mapping
from shapely.ops import transform, unary_union
from shapely.strtree import STRtree

REPO = V.REPO
MAP = '/root/gisdata/steentijd/suppleties'
NC = 'https://opendap.deltares.nl/thredds/fileServer/opendap/rijkswaterstaat/suppleties/nourishments.nc'
WFS = 'https://geo.rijkswaterstaat.nl/services/ogc/gdr/wingebieden_noordzee/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=wingebieden_noordzee:%s&OUTPUTFORMAT=application/json&SRSNAME=EPSG:4326'
PROG = 'https://noordzeeloket.nl/publish/pages/245812/bijlage-i-geactualiseerd-suppletieprogramma-2026.pdf'
AFSTAND = 250.0   # m: steentijdbewijs rond een suppletievak
TYPEN = {1: 'strandsuppletie', 2: 'vooroeversuppletie (onderwater)', 3: 'duinsuppletie', 4: 'geulwandsuppletie', 5: 'overig'}
KUSTVAK = {'Texel': 6, 'Noord-Holland': 7, 'NoordHolland': 7, 'Rijnland': 8, 'Delfland': 9, 'Goeree': 12, 'Walcheren': 16, 'Terschelling': 4, 'Vlieland': 5, 'Zeeuws-Vlaanderen': 17, 'Voorne': 11, 'Schouwen': 13}


def haal():
    os.makedirs(MAP, exist_ok=True)
    for naam, url in (('nourishments.nc', NC), ('programma-2026.pdf', PROG)):
        urllib.request.urlretrieve(url, os.path.join(MAP, naam))
    for l in ('zandwingebieden_vergund', 'zandwingebieden_niet_vergund'):
        urllib.request.urlretrieve(WFS % l, os.path.join(MAP, l + '.json'))
    subprocess.run(['pdftotext', '-layout', os.path.join(MAP, 'programma-2026.pdf'), os.path.join(MAP, 'programma-2026.txt')], check=True)
    sys.path.insert(0, '/tmp/pylib')
    import netCDF4 as nc, numpy as np
    d = nc.Dataset(os.path.join(MAP, 'nourishments.nc'))
    tekst = lambda v: [b''.join(x).decode('latin1').strip() for x in np.ma.filled(v[:], b'')]
    dag = lambda x: None if np.ma.is_masked(x) else (dt.date(1970, 1, 1) + dt.timedelta(days=float(x))).isoformat()
    sup = [{'kustvak': k, 'plaats': l, 'type_tekst': t, 'type': int(f), 'begin': dag(a[0]), 'einde': dag(a[1]), 'raai_van': int(s[0]), 'raai_tot': int(s[1]), 'vol': float(v), 'vol_per_m': float(vm)}
           for k, l, t, f, a, s, v, vm in zip(tekst(d['kustvak']), tekst(d['location']), tekst(d['type_nourishment']), d['type_flag'][:], d['date'][:], d['stretch'][:], d['vol'][:], d['vol_per_metre'][:])]
    raaien = [{'id': int(i), 'lat': float(a), 'lon': float(o), 'kustvak': k} for i, a, o, k in zip(d['id'][:], d['rsp_lat'][:], d['rsp_lon'][:], tekst(d['areaname']))]
    json.dump({'suppleties': sup, 'raaien': raaien, 'global': {k: d.getncattr(k) for k in d.ncattrs() if k in ('title', 'institution', 'summary', 'license', 'date_modified', 'source', 'version')}},
              open(os.path.join(MAP, 'nourishments.json'), 'w'), ensure_ascii=False)
    print(len(sup), 'suppleties;', len(raaien), 'raaien')


def lijn(raaien, a, b):
    """punten (lon, lat) van de rijksstrandpalen met id tussen a en b (beide inclusief), langs de kust gesorteerd"""
    pts = [r for r in raaien if a <= r['id'] <= b]
    pts.sort(key=lambda r: r['id'])
    return [(r['lon'], r['lat']) for r in pts]


def lees_programma():
    """24 geprogrammeerde suppleties met 'Zandwinvak' uit de pdf-tekst van het suppletieprogramma 2026"""
    t = open(os.path.join(MAP, 'programma-2026.txt'), encoding='utf-8').read()
    uit = []
    for blok in re.split(r'•\s+Naam:', t)[1:]:
        b = re.sub(r'\s+', ' ', blok)
        naam = re.match(r'\s*(\d{4})_([^\s_]+)_[A-Z]\d+', b)
        ont = re.search(r'Ontwerp:\s+([A-Za-z]+),\s+([\d.]+)\s+m3', b); ra = re.search(r'Raaien:\s+([\d.]+)-([\d.]+)', b)
        per = re.search(r'Uitvoeringsperiode:\s+(\d{4}-\d{4})', b); zw = re.search(r'Zandwinvak:\s+([A-Z][A-Z0-9\-]*(?![A-Za-z0-9\-])(?:,\s*[A-Z][A-Z0-9\-]*(?![A-Za-z0-9\-]))*)', b)
        if not (naam and ont and ra and per and zw): print('LET OP: niet gelezen:', b[:120], file=sys.stderr); continue
        nm = naam.group(2)
        kust = next((c for k, c in KUSTVAK.items() if nm.startswith(k)), None)
        if kust is None: print('LET OP: kustvak onbekend:', nm, file=sys.stderr); continue
        uit.append({'naam': b.split()[0], 'kustvak_code': kust, 'ontwerp': ont.group(1), 'vol': int(ont.group(2).replace('.', '')), 'van': int(round(float(ra.group(1).replace('.', '')) / 10)),
                    'tot': int(round(float(ra.group(2).replace('.', '')) / 10)), 'periode': per.group(1), 'winvak': [w.strip() for w in zw.group(1).split(',') if w.strip()]})
    return uit


def norm(n): return re.sub(r'[\s\-_]+', '', n).upper()


def bouw():
    ruw = json.load(open(os.path.join(MAP, 'nourishments.json'), encoding='utf-8'))
    raaien = ruw['raaien']
    mel = V.lees_meldingen()
    mpts = [Point(m['x'], m['y']) for m in mel]; mboom = STRtree(mpts)
    import amk_landelijk as A
    amk = [(ft['properties']['monumentnummer'], shape(ft['geometry']).buffer(0)) for ft, lab, om in A.steentijd_terreinen() if lab]
    aboom = STRtree([g for _, g in amk])
    geb = json.load(open(os.path.join(REPO, 'data', 'gebieden.geojson'), encoding='utf-8'))['features']
    dogger = [(f['properties']['id'], f['properties']['naam'], transform(V.NAAR_RD, shape(f['geometry']))) for f in geb if f['properties']['categorie'] == 'dogger' and f['geometry']]
    # --- winvakken
    wv = []
    for fn, st in (('zandwingebieden_vergund', 'Vergund'), ('zandwingebieden_niet_vergund', 'Niet vergund')):
        for f in json.load(open(os.path.join(MAP, fn + '.json')))['features']:
            q = f['properties']; g = transform(V.NAAR_RD, shape(f['geometry']))
            w = {'n': q['naamgebied'].strip(), 'blok': q['blok_ncp'].strip(), 'st': st, 'bestemming': (q['bestem_zan'] or '').strip(), 'uitgeput': (q['uitgeput'] or '').strip(),
                 'diep': q['m__windiep'] if q['m__windiep'] and q['m__windiep'] > 0 else None, 'opm': (q['opm_dnz'] or '').strip().strip('-'), 'ha': round(q['oppervlakt'], 1) if q['oppervlakt'] else None, 'rd': g}
            wv.append(w)
    idx = {}
    for i, w in enumerate(wv): idx.setdefault(norm(w['n']), []).append(i)
    # --- suppleties uit de database
    items = []
    for s in ruw['suppleties']:
        a, b = s['raai_van'], s['raai_tot']
        pts = lijn(raaien, a, b)
        if len(pts) < 1: continue
        items.append({'k': s['kustvak'], 'l': s['plaats'], 't': s['type'], 'd': [s['begin'], s['einde']], 'v': round(s['vol']), 'vm': round(s['vol_per_m'], 1) if s['vol_per_m'] == s['vol_per_m'] else None, 'raai': [a % 1000000 * 10, b % 1000000 * 10], 'g': pts})
    n_db = len(items)
    # --- geprogrammeerde suppleties met winvak (programma 2026)
    prog = lees_programma()
    for p in prog:
        a, b = p['kustvak_code'] * 1000000 + p['van'], p['kustvak_code'] * 1000000 + p['tot']
        pts = lijn(raaien, a, b)
        if len(pts) < 1: print('LET OP: geen raaien voor', p['naam'], file=sys.stderr); continue
        koppel = []
        for w in p['winvak']:
            kk = idx.get(norm(w))
            koppel.append({'n': w, 'i': kk[0] if kk else None})
        kust = next(r['kustvak'] for r in raaien if r['id'] == min(r['id'] for r in raaien if a <= r['id'] <= b))
        items.append({'k': kust, 'l': re.sub(r'^\d{4}_', '', p['naam']), 't': {'Strandsuppletie': 1, 'Vooroeversuppletie': 2, 'Geulwandsuppletie': 4}.get(p['ontwerp'], 5), 'gepland': p['periode'], 'v': p['vol'],
                      'raai': [p['van'] * 10, p['tot'] * 10], 'g': pts, 'w': koppel})
    # --- steentijdbewijs en Doggerland-gebied per vak
    for it in items:
        g = transform(V.NAAR_RD, LineString(it['g']) if len(it['g']) > 1 else Point(it['g'][0]))
        z = g.buffer(AFSTAND)
        it['m'] = sorted(mel[int(i)]['nr'] for i in mboom.query(z, predicate='intersects'))
        it['a'] = sorted(amk[int(i)][0] for i in aboom.query(z, predicate='intersects') if amk[int(i)][1].intersects(z))
        it['dg'] = sorted({gid for gid, nm, dg in dogger if dg.distance(g) <= 2000})
    for it in items:
        it['g'] = [[round(x, 5), round(y, 5)] for x, y in it['g']]
    # --- winvakken wegschrijven (vereenvoudigd tot 20 m)
    gebruikt = {}
    for j, it in enumerate(items):
        for w in it.get('w', []):
            if w['i'] is not None: gebruikt.setdefault(w['i'], []).append(j)
    uitwv = []
    for i, w in enumerate(wv):
        g = transform(V.NAAR_WGS, w['rd'].simplify(20, preserve_topology=True))
        m = mapping(g); r = lambda o: [round(c, 5) for c in o] if isinstance(o[0], float) else [r(x) for x in o]
        uitwv.append({'n': w['n'], 'blok': w['blok'], 'st': w['st'], 'b': w['bestemming'], 'u': w['uitgeput'], 'dp': w['diep'], 'o': w['opm'], 'ha': w['ha'], 's': gebruikt.get(i, []),
                      'geo': {'type': m['type'], 'coordinates': r(m['coordinates'])}})
    for it in items:
        for w in it.get('w', []): pass
    bron_s = {'titel': 'Suppletiedatabase Rijkswaterstaat (nourishments.nc, versie 0.4, Deltares OPeNDAP)', 'url': 'https://opendap.deltares.nl/thredds/catalog/opendap/rijkswaterstaat/suppleties/catalog.html',
              'licentie': ruw['global']['license'], 'stand': ruw['global'].get('date_modified'),
              'programma': {'titel': 'Bijlage 1: Geactualiseerd suppletieprogramma 2026 (Rijkswaterstaat, Programma Kustlijnzorg)', 'url': PROG}}
    bron_w = {'titel': 'Wingebieden op de Noordzee (Rijkswaterstaat Zee en Delta), laag zandwingebieden_vergund en zandwingebieden_niet_vergund', 'url': 'https://data.overheid.nl/dataset/61432-wingebieden-op-de-noordzee', 'licentie': 'CC0 1.0'}
    json.dump({'bron': bron_s, 'n_db': n_db, 'n_gepland': len(items) - n_db, 'afstand_m': AFSTAND, 'items': items}, open(os.path.join(REPO, 'data', 'suppleties.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    json.dump({'bron': bron_w, 'items': uitwv}, open(os.path.join(REPO, 'data', 'zandwinvakken.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    print('suppleties (database):', n_db, '; geprogrammeerd met winvak:', len(items) - n_db, '; winvakken:', len(uitwv), '; gekoppeld aan een vlak:', sum(1 for x in uitwv if x['s']))
    print('met ARCHIS-meldingen binnen %d m: %d; met AMK: %d; met Doggerland-gebied: %d' % (AFSTAND, sum(1 for i in items if i['m']), sum(1 for i in items if i['a']), sum(1 for i in items if i['dg'])))
    print('programma niet gekoppeld aan een vlak:', [(w['n']) for it in items for w in it.get('w', []) if w['i'] is None])


if __name__ == '__main__':
    {'haal': haal, 'bouw': bouw}[sys.argv[1]]()
