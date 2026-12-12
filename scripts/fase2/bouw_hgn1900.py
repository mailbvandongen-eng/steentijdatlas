"""Stuifzand rond 1900 en verdwenen stuifzanden (categorie 3) uit HGN 1900.

Bron: Historisch Grondgebruik Nederland 1900 (HGN 1900), Wageningen Environmental Research,
raster van 50 m afgeleid uit de Bonnekaarten. Licentie CC BY 4.0 ("CC BY 4.0 Wageningen Environmental Research").
Toelichting: Knol, Kramer & Gijsbertse 2004, Alterra-rapport 573 (meegeleverd met de download).

Stappen
  1. Klasse 9 "stuifzanden en zandplaten" uit HGN 1900. Volgens het rapport (p. 32) omvat die klasse
     zandverstuivingen, kustduinen, rivierduinen, zandplaten in de rivier en stranden.
  2. Kust en rivier eruit, met de BRO Geomorfologische Kaart 2025 (GMK) als objectieve grens:
     - cellen op een GMK-landvorm van mariene oorsprong (genese 7: strand, strandvlakte, zandplaat, wad)
       of op kustduin (L53, H52), stuifdijk (B59) of afgegraven kustduin/strandwal (M92) vallen af;
     - een aaneengesloten stuk zand dat binnen 1 km van zulke kustcellen ligt, valt helemaal af
       (de rest van het kustduingebied, ook waar de GMK geen vlak heeft, zoals strand en zee);
     - een stuk dat voor meer dan de helft buiten de GMK ligt en binnen 2 km van open water dat met de zee verbonden
       is (Noordzee, Waddenzee, toenmalige Zuiderzee en de grote rivieren) valt af (strand, opgespoten land, rivierzand);
     - een stuk dat voor meer dan de helft op fluviatiele landvormen ligt (genese 4), of voor meer dan
       de helft buiten de GMK én voor meer dan de helft binnen 100 m van open water (HGN klasse 7),
       is een zandplaat in of langs een rivier en valt af.
     Wat overblijft noemen we "stuifzand rond 1900": kaal zand in het binnenland.
  3. Vectoriseren (pixelranden), randen afronden met 25 m (een halve cel) en vereenvoudigen tot 10 m.
     Stukken kleiner dan 1 ha (vier cellen) vallen weg.
  4. Vergelijken met de huidige stuifzanden (cat1/cat2 uit fase 2 en de handmatige gebieden):
     wat rond 1900 stuifzand was en nu buiten elk huidig stuifzandgebied valt (met 50 m speling voor
     kaartverschillen), en samen minstens 3 ha beslaat, wordt een gebied in categorie 3.
     Stukken die op een bestaand cat3-gebied liggen, worden daaraan gekoppeld (geen dubbele gebieden).
  5. Elk stuifzandgebied krijgt een automatische bewering: hoeveel hectare er rond 1900 kaal zand lag.

Draaien (na bouw_stuifzand.py, want dat script vervangt de automatische beweringen):
  python3 scripts/fase2/bouw_hgn1900.py [map met brondata]
Brondata (niet in de repo): <map>/hgn1900/1900/HGN_1900.tif, <map>/gmk/bro-geomorfologischekaart.gpkg,
<map>/plaatsen.json en <map>/gemeenten.json (zie docs/FASE2.md). Daarna: npm run kaartbestanden.
Herhaalbaar: gebieden uit een eerdere run houden hun ID door koppeling op overlap.
"""
import json, os, sqlite3, sys
from collections import defaultdict
import numpy as np
import rasterio
from rasterio.features import rasterize, shapes
from scipy import ndimage
from shapely import wkb
from shapely.geometry import shape, mapping
from shapely.ops import unary_union, transform  # noqa
from shapely.strtree import STRtree
from pyproj import Transformer

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bouw_stuifzand import laad, bewaar, rond, fmt_ha, ha, delen_van, plaatsnaam, norm, NAAR_WGS, NAAR_RD  # noqa: E402

BRON = sys.argv[1] if len(sys.argv) > 1 else '/root/gisdata/steentijd'
REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DATA = os.path.join(REPO, 'data')
IMPORT = 'hgn1900'
VANDAAG = '2026-12-12'

KUST_AFSTAND = 20      # cellen van 50 m = 1 km
WATER_AFSTAND = 2      # cellen = 100 m
ZEE_AFSTAND = 40       # cellen = 2 km
AFRONDEN = 25          # m
VEREENVOUDIG = 10      # m
MIN_HA_1900 = 1        # kleinste stuk in de laag "stuifzand rond 1900"
MIN_HA_CAT3 = 3        # kleinste verdwenen gebied (zelfde drempel als fase 2)
SPELING = 50           # m rond huidige stuifzanden
KLONTER = 100          # m: verdwenen stukken die dichter bij elkaar liggen horen bij één gebied

BRONNEN = {
    'hgn': {
        'type': 'overheid', 'betrouwbaarheid': 'middel',
        'auteurs': 'Wageningen Environmental Research',
        'titel': 'Historisch Grondgebruik Nederland 1900 (HGN 1900), raster 50 m',
        'jaar': 2004, 'uitgave': 'Wageningen Environmental Research, download via lgn.nl (open data, CC BY 4.0)',
        'url': 'https://www.wur.nl/nl/onderzoek/producten-diensten/historisch-grondgebruik-nederland',
        'opmerking': 'Afgeleid uit de Bonnekaarten 1:25.000. Gebruikt: klasse 9 "stuifzanden en zandplaten", zonder kust en rivierplaten (zie docs/FASE2.md). Licentie CC BY 4.0, naamsvermelding: CC BY 4.0 Wageningen Environmental Research. Bewerkt: gevectoriseerd, kust en rivier verwijderd, randen afgerond.',
    },
    'hgn-rapport': {
        'type': 'onderzoeksrapport', 'betrouwbaarheid': 'hoog',
        'auteurs': 'Knol, W.C., H. Kramer & H. Gijsbertse',
        'titel': 'Historisch Grondgebruik Nederland: een landelijke reconstructie van het grondgebruik rond 1900',
        'jaar': 2004, 'uitgave': 'Alterra-rapport 573, Alterra, Wageningen',
        'url': 'https://www.wur.nl/nl/onderzoek/producten-diensten/historisch-grondgebruik-nederland',
        'opmerking': 'Meegeleverd als pdf bij de download van HGN 1900. Klasse 9 op p. 32; jaren van verkenning op p. 15.',
    },
}
CITAAT_KLASSE = ('Deze klasse omvat zandverstuivingen, kustduinen, rivierduinen en zandplaten langs en in de de rivier. '
                 'Ook stranden en droogliggende zandbanken vallen onder deze klasse.')
CITAAT_JAREN = ('Het gemiddelde jaar van verkenning voor alle kaartbladen is 1888.')
ONZEKER = ('De kaartbladen achter HGN 1900 zijn verkend tussen ongeveer 1880 en 1925 (gemiddeld 1888; Brabant en Drenthe rond 1900). '
           'Het raster heeft cellen van 50 m en is niet bedoeld voor uitspraken op perceelniveau.')


def lees_gmk(r, vorm):
    c = sqlite3.connect(os.path.join(BRON, 'gmk', 'bro-geomorfologischekaart.gpkg'))
    codes, vormen = {}, []
    for code, genese, blob in c.execute('select landform_subgroup_code, genese_code, geom from geomorphological_area'):
        flags = blob[3]
        env = {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}[(flags >> 1) & 7]
        i = codes.setdefault(code or '?', (len(codes) + 1, genese))[0]
        vormen.append((wkb.loads(bytes(blob[8 + env:])), i))
    raster = rasterize(vormen, out_shape=vorm, transform=r.transform, fill=0, dtype='uint16')
    return raster, codes


def masker():
    r = rasterio.open(os.path.join(BRON, 'hgn1900', '1900', 'HGN_1900.tif'))
    a = r.read(1)
    m, codes = lees_gmk(r, a.shape)
    lut = lambda pred: np.isin(np.arange(m.max() + 1), [i for k, (i, g) in codes.items() if pred(k, g)])
    kustL = lut(lambda k, g: g == '7' or k in ('L53', 'H52', 'B59', 'M92'))
    fluvL = lut(lambda k, g: g == '4')
    zand = a == 9
    kust = zand & kustL[m]
    binnen = zand & ~kust
    dichtbij_kust = ndimage.binary_dilation(kust, iterations=KUST_AFSTAND)
    nat = ndimage.binary_dilation(a == 7, iterations=WATER_AFSTAND)
    lab, n = ndimage.label(binnen, structure=np.ones((3, 3)))
    idx = np.arange(1, n + 1)
    tot = ndimage.sum(binnen, lab, idx)
    geen = ndimage.sum(binnen & (m == 0), lab, idx) / tot
    fluv = ndimage.sum(binnen & fluvL[m], lab, idx) / tot
    wat = ndimage.sum(binnen & nat, lab, idx) / tot
    bij_kust = ndimage.maximum(dichtbij_kust & binnen, lab, idx) > 0
    # zee: open water (HGN klasse 7) of gebied buiten de kaart (geen gegevens, zoals de Noordzee) dat met de rand van
    # het raster verbonden is: Noordzee, Waddenzee, toenmalige Zuiderzee en de grote rivieren die erop uitkomen
    wlab, _ = ndimage.label((a == 7) | (a == 255))
    rand = np.unique(np.concatenate([wlab[0], wlab[-1], wlab[:, 0], wlab[:, -1]]))
    zee = np.isin(wlab, rand[rand > 0])
    dichtbij_zee = ndimage.distance_transform_edt(~zee) <= ZEE_AFSTAND
    bij_zee = ndimage.maximum(dichtbij_zee & binnen, lab, idx) > 0
    rivier = (fluv > 0.5) | ((geen > 0.5) & (wat > 0.5))
    # buiten de GMK (vooral strand en opgespoten land) én dicht bij zee: kust
    bij_kust = bij_kust | ((geen > 0.5) & bij_zee)
    weg = bij_kust | rivier
    hou = np.isin(lab, idx[~weg])
    stats = {'klasse9_ha': float(zand.sum() * .25), 'kustcellen_ha': float(kust.sum() * .25),
             'weg_kust_ha': float(tot[bij_kust].sum() * .25), 'weg_rivier_ha': float(tot[rivier & ~bij_kust].sum() * .25),
             'binnenland_ha': float(hou.sum() * .25)}
    return hou, r.transform, stats


def vlakken(hou, tf):
    stukken = [shape(g) for g, v in shapes(hou.astype('uint8'), mask=hou, transform=tf, connectivity=8) if v == 1]
    heel = unary_union(stukken)
    # afronden: eerst kleine inhammen dicht (+25 m), dan smalle uitlopers weg (-50 m), dan terug (+25 m).
    # Zo verdwijnt de trapjesrand van het raster zonder dat de oppervlakte wezenlijk verandert.
    netjes = heel.buffer(AFRONDEN).buffer(-2 * AFRONDEN).buffer(AFRONDEN)
    uit = [g.simplify(VEREENVOUDIG, preserve_topology=True) for g in delen_van(netjes)]
    return [g for g in uit if g.geom_type == 'Polygon' and ha(g) >= MIN_HA_1900]


RICHTING = ['ten oosten', 'ten noordoosten', 'ten noorden', 'ten noordwesten',
            'ten westen', 'ten zuidwesten', 'ten zuiden', 'ten zuidoosten']


def dichtste_plaats(geom, plaatsen_idx, plaatsen):
    # zelfde keuze als plaatsnaam() in bouw_stuifzand.py, maar geeft de plaats zelf terug
    c = geom.representative_point()
    kand = [plaatsen[i] for i in plaatsen_idx.query(c.buffer(15000))]
    kand = [k for k in kand if k[2]] or kand
    return min(kand, key=lambda x: x[1].distance(c), default=None)


def ligging_t_o_v(plaats, punt):
    # richting en afstand van het gebied ten opzichte van de woonplaats, berekend uit de kaart (RD, meters)
    import math
    if plaats[1].contains(punt):
        return None, 0
    m = plaats[1].centroid
    hoek = math.degrees(math.atan2(punt.y - m.y, punt.x - m.x)) % 360
    return RICHTING[int(((hoek + 22.5) % 360) // 45)], plaats[1].distance(punt)


def unieke_namen(nieuw, plekken, bezet, p_idx, plaatsen):
    # Dubbele namen ("bij Deelen" vijf keer) krijgen geen volgnummer maar hun echte ligging ten opzichte van de
    # plaats: "ten noorden van Deelen", zo nodig met de afstand ("ca. 3 km ten noorden van Deelen").
    groep = defaultdict(list)
    for f in nieuw:
        groep[norm(f['properties']['naam'])].append(f)
    for k, fs in groep.items():
        if len(fs) == 1 and k not in bezet:
            continue
        info = {}
        for f in fs:
            plaats, rp = plekken[f['properties']['id']]
            if not plaats:
                continue
            r, afst = ligging_t_o_v(plaats, rp)
            info[f['properties']['id']] = (plaats[0], r, afst)
        tel = defaultdict(int)
        for i, (pl, r, a) in info.items():
            tel[(pl, r)] += 1
        for f in fs:
            i = f['properties']['id']
            if i not in info:
                continue
            pl, r, a = info[i]
            if r is None:
                naam = f'Voormalig stuifzand in {pl}'
            elif tel[(pl, r)] == 1:
                naam = f'Voormalig stuifzand {r} van {pl}'
            else:
                km = max(1, round(a / 1000))
                naam = f'Voormalig stuifzand ca. {km} km {r} van {pl}' if a >= 750 else f'Voormalig stuifzand direct {r} van {pl}'
            f['properties']['naam'] = naam
    # wat dan nog dubbel is: de dichtstbijzijnde andere woonplaats erbij ("tussen Beekbergen en Loenen")
    def dubbel():
        tel = defaultdict(int)
        for f in nieuw:
            tel[norm(f['properties']['naam'])] += 1
        return [f for f in nieuw if tel[norm(f['properties']['naam'])] > 1 or norm(f['properties']['naam']) in bezet]
    for f in dubbel():
        i = f['properties']['id']
        plaats, rp = plekken[i]
        if not plaats:
            continue
        kand = [plaatsen[j] for j in p_idx.query(rp.buffer(15000))]
        kand = [k for k in kand if k[2] and k[0] != plaats[0]]
        ander = min(kand, key=lambda x: x[1].distance(rp), default=None)
        if ander:
            f['properties']['naam'] = f'Voormalig stuifzand tussen {plaats[0]} en {ander[0]}'
    # liggen twee stukken vlak naast elkaar (zelfde plaatsen, zelfde richting): noordelijk/zuidelijk of
    # westelijk/oostelijk deel, berekend uit hun onderlinge ligging
    groep = defaultdict(list)
    for f in dubbel():
        groep[norm(f['properties']['naam'])].append(f)
    for fs in groep.values():
        pts = [plekken[f['properties']['id']][1] for f in fs]
        dx = max(q.x for q in pts) - min(q.x for q in pts)
        dy = max(q.y for q in pts) - min(q.y for q in pts)
        if len(fs) == 2:
            if dy >= dx:
                woorden = ['zuidelijk', 'noordelijk']; sleutel = lambda f: plekken[f['properties']['id']][1].y
            else:
                woorden = ['westelijk', 'oostelijk']; sleutel = lambda f: plekken[f['properties']['id']][1].x
            for w, f in zip(woorden, sorted(fs, key=sleutel)):
                f['properties']['naam'] = f"{f['properties']['naam']}, {w} deel"
    rest = dubbel()
    if rest:
        print('LET OP, nog dubbele namen:', sorted({f['properties']['naam'] for f in rest}), file=sys.stderr)

def main():
    print('HGN 1900 inlezen en maskeren…', file=sys.stderr)
    hou, tf, stats = masker()
    st1900 = vlakken(hou, tf)
    alles1900 = unary_union(st1900)
    stats['laag_ha'] = round(ha(alles1900))
    stats['laag_vlakken'] = len(st1900)
    print(json.dumps(stats), file=sys.stderr)

    geb = laad('gebieden.geojson')
    bronnen = laad('bronnen.json')
    b = {}
    volgnr = max(int(x['id'][2:]) for x in bronnen)
    for k, d in BRONNEN.items():
        bestaand = next((x for x in bronnen if x['titel'] == d['titel']), None)
        if bestaand:
            bestaand.update(d); b[k] = bestaand['id']
        else:
            volgnr += 1
            bronnen.append({'id': f'B-{volgnr:03d}', **d}); b[k] = f'B-{volgnr:03d}'

    feats = geb['features']
    oud = {f['properties']['id']: f for f in feats if f['properties'].get('import') == IMPORT}
    rest = [f for f in feats if f['properties'].get('import') != IMPORT]
    rd = lambda f: transform(NAAR_RD, shape(f['geometry'])).buffer(0) if f['geometry'] and f['geometry']['type'] != 'Point' else None

    stuif = [(f, rd(f)) for f in rest if f['properties']['categorie'] in ('cat1', 'cat2', 'cat3')]
    stuif = [(f, g) for f, g in stuif if g is not None]
    nu = unary_union([g for f, g in stuif if f['properties']['categorie'] in ('cat1', 'cat2')])
    cat3 = [(f, g) for f, g in stuif if f['properties']['categorie'] == 'cat3']

    # verdwenen stuifzand: rond 1900 wel, nu niet
    verdwenen = alles1900.difference(nu.buffer(SPELING))
    stukken = [g for g in delen_van(verdwenen) if g.geom_type == 'Polygon' and g.area >= 2500]  # snippers < 0,25 ha (één cel) negeren
    klonten = delen_van(unary_union([g.buffer(KLONTER / 2) for g in stukken]))
    k_idx = STRtree(klonten)
    groepen = defaultdict(list)
    for g in stukken:
        groepen[int(k_idx.query(g.representative_point(), predicate='intersects')[0])].append(g)
    kandidaten = [unary_union(v) for v in groepen.values()]
    kandidaten = [g for g in kandidaten if ha(g) >= MIN_HA_CAT3]

    plaatsen = []
    for f in json.load(open(os.path.join(BRON, 'plaatsen.json')))['features']:
        p = f['properties']
        if p.get('naamnl') and f['geometry']:
            plaatsen.append((p['naamnl'], transform(NAAR_RD, shape(f['geometry'])).buffer(0), p.get('isbagwoonplaats') == 'ja'))
    p_idx = STRtree([p[1] for p in plaatsen])
    gemeenten = [(f['properties']['naam'], f['properties']['ligt_in_provincie_naam'], transform(NAAR_RD, shape(f['geometry'])).buffer(0))
                 for f in json.load(open(os.path.join(BRON, 'gemeenten.json')))['features']]
    g_idx = STRtree([g[2] for g in gemeenten])

    oud_rd = [(i, rd(f)) for i, f in oud.items()]
    hoogste = max(int(f['properties']['id'][3:]) for f in feats)
    nieuw, gekoppeld, plekken = [], defaultdict(float), {}
    for g in sorted(kandidaten, key=lambda x: -x.area):
        # ligt het op een bestaand cat3-gebied? dan daaraan koppelen
        raak = [(f, cg) for f, cg in cat3 if cg.intersects(g) and cg.intersection(g).area > 0.2 * g.area]
        if raak:
            gekoppeld[raak[0][0]['properties']['id']] += ha(g)
            continue
        best, ov = None, 0
        for i, og in oud_rd:
            o = og.intersection(g).area if og.intersects(g) else 0
            if o > ov: best, ov = i, o
        if best and ov > 0.3 * g.area:
            gid = best; oud_rd = [x for x in oud_rd if x[0] != best]
        else:
            hoogste += 1; gid = f'GB-{hoogste:04d}'
        rp = g.representative_point()
        gem = next((gemeenten[i] for i in g_idx.query(rp, predicate='intersects')), None)
        if gem is None:
            gem = min(gemeenten, key=lambda x: x[2].distance(rp))
        plaats = dichtste_plaats(g, p_idx, plaatsen)
        naam = f'Voormalig stuifzand bij {plaats[0]}' if plaats else 'Voormalig stuifzand (naamloos)'
        plekken[gid] = (plaats, rp)
        bew = [
            {'onderwerp': 'landschap', 'status': 'C', 'betrouwbaarheid': 'middel',
             'tekst': f'Op de kaart van het grondgebruik rond 1900 (HGN 1900) ligt hier ongeveer {fmt_ha(ha(g))} hectare kaal stuifzand.',
             'bronnen': [{'id': b['hgn']}, {'id': b['hgn-rapport'], 'pagina': '32', 'citaat': CITAAT_KLASSE}],
             'onzekerheid': ONZEKER, 'auto': IMPORT},
            {'onderwerp': 'toestand', 'status': 'C', 'betrouwbaarheid': 'middel',
             'tekst': 'Op de huidige kaarten (habitattypenkaart Natura 2000 en geomorfologische kaart) staat hier geen stuifzand meer. Het zand is ontgonnen, bebost, bebouwd of afgegraven.',
             'bronnen': [{'id': 'B-044'}, {'id': 'B-045'}], 'auto': IMPORT},
        ]
        nieuw.append({'type': 'Feature', 'geometry': rond(transform(NAAR_WGS, g)), 'properties': {
            'id': gid, 'naam': naam, 'categorie': 'cat3',
            'provincie': gem[1], 'gemeente': gem[0], 'regio': None,
            'registratie': 'afgeleid', 'import': IMPORT,
            'punt': [round(c, 5) for c in transform(NAAR_WGS, rp).coords[0]],
            'oppervlakte_ha': round(ha(g), 1),
            'locatie': {'nauwkeurigheid': f'begrenzing uit HGN 1900 (raster van 50 m), randen afgerond en vereenvoudigd tot ca. {VEREENVOUDIG} m',
                        'bronnen': [{'id': b['hgn']}], 'gevoelig': False},
            'naam_bron': [{'id': 'B-047'}],
            'toestand': 'Rond 1900 kaal stuifzand; nu geen stuifzand meer.', 'toegankelijkheid': None,
            'samenvatting': f'Stuifzand dat rond 1900 nog open lag, van ongeveer {fmt_ha(ha(g))} hectare. Afgeleid uit de kaart van het grondgebruik rond 1900; nu staat hier geen stuifzand meer op de kaart. Archeologie is hier nog niet onderzocht voor de atlas.',
            'beweringen': bew, 'perioden': [], 'tijdlijn': [], 'open_vragen': [], 'afbeeldingen': []}})
    unieke_namen(nieuw, plekken, {norm(f['properties']['naam']) for f in rest}, p_idx, plaatsen)

    # alle bestaande stuifzandgebieden: kaal zand rond 1900 binnen het gebied
    for f, g in stuif:
        p = f['properties']
        p['beweringen'] = [x for x in p.get('beweringen', []) if x.get('auto') != IMPORT]
        opp = ha(alles1900.intersection(g)) if alles1900.intersects(g) else 0
        p.pop('stuifzand1900_ha', None)
        if p['id'] in gekoppeld:
            p['beweringen'].append({'onderwerp': 'landschap', 'status': 'C', 'betrouwbaarheid': 'middel',
                                    'tekst': f"Rond 1900 lag hier ongeveer {fmt_ha(gekoppeld[p['id']])} hectare kaal stuifzand dat nu verdwenen is (HGN 1900).",
                                    'bronnen': [{'id': b['hgn']}, {'id': b['hgn-rapport'], 'pagina': '32', 'citaat': CITAAT_KLASSE}],
                                    'onzekerheid': ONZEKER, 'auto': IMPORT})
        if opp >= 1:
            p['stuifzand1900_ha'] = round(opp, 1)
            p['beweringen'].append({'onderwerp': 'landschap', 'status': 'C', 'betrouwbaarheid': 'middel',
                                    'tekst': f'Op de kaart van het grondgebruik rond 1900 (HGN 1900) lag binnen dit gebied ongeveer {fmt_ha(opp)} hectare kaal stuifzand.',
                                    'bronnen': [{'id': b['hgn']}, {'id': b['hgn-rapport'], 'pagina': '32', 'citaat': CITAAT_KLASSE}],
                                    'onzekerheid': ONZEKER, 'auto': IMPORT})

    geb['features'] = rest + sorted(nieuw, key=lambda f: f['properties']['id'])
    bewaar('gebieden.geojson', geb, compact=True)
    bewaar('bronnen.json', bronnen)

    # kaartlaag: stuifzand rond 1900
    laag = {'type': 'FeatureCollection',
            'bron': f"{b['hgn']}: HGN 1900, CC BY 4.0 Wageningen Environmental Research (bewerkt: kust en rivierplaten verwijderd, gevectoriseerd)",
            'features': [{'type': 'Feature', 'properties': {'ha': round(ha(g), 1)}, 'geometry': rond(transform(NAAR_WGS, g))}
                         for g in sorted(st1900, key=lambda x: -x.area)]}
    bewaar('stuifzand1900.geojson', laag, compact=True)

    log = laad('wijzigingen.json')
    log = [w for w in log if not (w.get('object') == 'HGN 1900' and w['datum'] == VANDAAG)]
    log.append({'datum': VANDAAG, 'door': 'Claude (import HGN 1900)', 'object': 'HGN 1900',
                'toelichting': f"Stuifzand rond 1900 uit HGN 1900: {stats['laag_vlakken']} vlakken, samen ca. {stats['laag_ha']} ha kaal zand in het binnenland. {len(nieuw)} verdwenen stuifzanden toegevoegd als categorie 3; {len(gekoppeld)} gekoppeld aan bestaande cat3-gebieden."})
    bewaar('wijzigingen.json', log)
    print(json.dumps({**stats, 'cat3_nieuw': len(nieuw), 'cat3_ha': round(sum(f['properties']['oppervlakte_ha'] for f in nieuw)),
                      'gekoppeld': dict(gekoppeld), 'bronnen': b}, ensure_ascii=False))


if __name__ == '__main__':
    main()
