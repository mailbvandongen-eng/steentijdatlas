"""Provinciale en gemeentelijke archeologiekaarten (1.35.0): de objecten die de oogst als 'nieuw' markeerde (niet in ARCHIS-melding of AMK 2014) in de atlas.

Bron: /root/gisdata/steentijd/oogst-kaarten/ (LEESMIJ daar). Gebruik: python3 -I scripts/kaarten/bouw.py [--droog]
Regels:
- Eerst opnieuw gecontroleerd (niet blind op de oogst): geen ARCHIS-steentijdmelding (data/archis-steentijd.json, 31.129 meldingen) binnen 50 m van de omtrek,
  geen AMK-2014-terrein dat het vlak raakt, geen bestaand gebied van de atlas dat het vlak raakt, geen bestaande vindplaats binnen 50 m. Eén treffer = samenvallend:
  dan geen nieuw gebied maar niets of (kon niet voorkomen) een tweede bron bij het bestaande.
- Echt nieuw: nieuw gebied (cat4, zonder subtype) met de omtrek van de bron (Point bij een puntbron), één vindplaats op het middelpunt, één bewering met de
  waarden van de kaart letterlijk („veld: waarde”), bron met licentie en url. Persoonsnamen (initiatiefnemers in toponiemen) vallen weg: alleen de code van
  het object en veilige aanduidingen worden gebruikt.
- Eindhoven (onderzoeksmelding 43486) valt af: 'paleo' staat daar in 'paleo-ecologische resten', geen steentijdvondst.
"""
import json, os, re, sys, glob, collections
HIER = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.abspath(os.path.join(HIER, '..', '..'))
sys.path.insert(0, os.path.join(REPO, 'scripts', 'fase3'))
import importeer as I
import numpy as np, shapely
from shapely.geometry import shape, Point, mapping
from shapely.strtree import STRtree
from pyproj import Transformer
OOGST = '/root/gisdata/steentijd/oogst-kaarten'
MARKER = 'kaarten-1.35.0'
VANDAAG = '2026-12-15'
TR = Transformer.from_crs(4326, 28992, always_xy=True).transform
TW = Transformer.from_crs(28992, 4326, always_xy=True).transform
rd = lambda g: shapely.transform(g, lambda a: np.column_stack(TR(a[:, 0], a[:, 1])))
wg = lambda g: shapely.transform(g, lambda a: np.column_stack(TW(a[:, 0], a[:, 1])))

BRONNEN = {
    'flevoland-amk-2023': {'type': 'overheid', 'betrouwbaarheid': 'hoog', 'auteurs': 'Provincie Flevoland', 'titel': 'Archeologische Monumentenkaart Flevoland 2023 (laag ca_amk_flevoland_2023 van het Provinciaal archeologisch beleidskaart)',
        'jaar': 2023, 'uitgave': 'Provincie Flevoland, geo2.flevoland.nl (WFS Extern:ca_amk_flevoland_2023), opgehaald 14-12-2026', 'url': 'https://data.overheid.nl/dataset/72775-provinciaal-archeologisch-beleidskaart',
        'licentie': 'CC0 1.0', 'licentieUrl': 'https://creativecommons.org/publicdomain/zero/1.0/deed.nl', 'bronvermelding': 'Provincie Flevoland, Provinciaal archeologisch beleidskaart (Archeologische Monumentenkaart Flevoland 2023), CC0 1.0',
        'opmerking': 'Open WFS van de provincie; de atlas gebruikt de omtrek en de velden van de kaart. Wat er is gevonden staat niet in de kaart. Paginaverwijzing FL-<id> is het object-ID in de WFS (ca_amk_flevoland_2023.<nr>).'},
    'denhaag-vindplaatsen': {'type': 'overheid', 'betrouwbaarheid': 'hoog', 'auteurs': 'Gemeente Den Haag', 'titel': 'Archeologische vindplaatsen (Den Haag)', 'jaar': 2022, 'uitgave': 'Gemeente Den Haag, open data (Opendatasoft), stand 6-4-2022, opgehaald 14-12-2026',
        'url': 'https://data.overheid.nl/dataset/archeologischevindplaatsen', 'licentie': 'CC0 1.0', 'licentieUrl': 'https://creativecommons.org/publicdomain/zero/1.0/deed.nl', 'bronvermelding': 'Gemeente Den Haag, Archeologische vindplaatsen, CC0 1.0',
        'opmerking': 'Punten met een vindplaatsnummer, locatie en periode/aard. Paginaverwijzing DH-<id> is het objectnummer in de export.'},
}
PREFIX = {'flevoland-amk-2023': 'FL-', 'denhaag-vindplaatsen': 'DH-'}
VELDEN = {'flevoland-amk-2023': ['almere_vpl', 'archisza', 'begin_periode', 'eind_periode', 'complextype', 'bron', 'categorie'], 'denhaag-vindplaatsen': ['vindplaatsnummer', 'periode_aard']}
NAAMDEEL = re.compile(r'\s+Initiatiefnemers\s+\w+$')


def periode_ids(*waarden):
    """(ids, smal, tekst): periode-id's uit de woorden van de kaart; smal = een duidelijke periode zonder onzekerheid of latere perioden."""
    ids = []; smal = True
    for w in waarden:
        t = (w or '').lower()
        if not t: continue
        if '?' in t or 'aat-' in t or '/' in t or 'paleo' in t or 'paleol' in t: smal = False
        if re.search(r'meso', t): ids.append('meso')
        elif re.search(r'neo', t): ids.append('neo')
        elif re.search(r'paleo|paleol', t): ids.append('onb')
        elif 'steentijd' in t: ids.append('onb')
        if re.search(r'romein|bronstijd|ijzertijd|middeleeuw', t): smal = False
    ids = list(dict.fromkeys(ids))
    if len(ids) > 1: smal = False
    if not smal and len(ids) != 1: ids = ['onb']
    return ids, smal


def main():
    droog = '--droog' in sys.argv
    geb = I.laad('gebieden.geojson'); bronnen = I.laad('bronnen.json'); vps = I.laad('vindplaatsen.geojson'); log = I.laad('wijzigingen.json')
    namen = {f['properties']['naam'] for f in geb['features']}
    b_nr = max(int(b['id'][2:]) for b in bronnen); vp_nr = max(int(f['properties']['id'][3:]) for f in vps['features']); gb_nr = max(int(f['properties']['id'][3:]) for f in geb['features'])
    # --- referentie: ARCHIS-meldingen, AMK 2014, gebieden, vindplaatsen (allemaal in RD) ---
    d = json.load(open(os.path.join(REPO, 'data', 'archis-steentijd.json')))
    la = np.cumsum(d['lat']) / 1e5; lo = np.cumsum(d['lon']) / 1e5
    ax, ay = TR(lo, la); archis = shapely.points(ax, ay); a_boom = STRtree(archis)
    amk = [shapely.make_valid(rd(shape(f['geometry']))) for f in json.load(open('/root/gisdata/steentijd/amk2014.json'))['features'] if f['geometry']]; amk_boom = STRtree(amk)
    gb_vl = [(f['properties']['id'], rd(shape(f['geometry']))) for f in geb['features'] if f['geometry']]; gb_boom = STRtree([g for _, g in gb_vl])
    vp_pt = [rd(shape(f['geometry'])) for f in vps['features'] if f['geometry'] and f['geometry']['type'] == 'Point']; vp_boom = STRtree(vp_pt)
    stat = collections.Counter(); samen = []; nieuw = []
    for fn in sorted(glob.glob(f'{OOGST}/*.geojson')):
        bid = os.path.basename(fn)[:-8]
        for f in json.load(open(fn))['features']:
            p = f['properties']
            if p.get('_status_t.o.v._archis_amk') != 'nieuw': continue
            stat[f'oogst nieuw: {bid}'] += 1
            if bid not in BRONNEN: stat[f'bewust niet: {bid} (geen steentijd of geen bron)'] += 1; continue
            g = rd(shape(f['geometry']))
            if g.geom_type != 'Point': g = g.buffer(0)
            n50 = len(a_boom.query(g.buffer(50), predicate='intersects')); amk_n = len(amk_boom.query(g, predicate='intersects')); gb_n = len(gb_boom.query(g, predicate='intersects')); vp_n = len(vp_boom.query(g.buffer(50), predicate='intersects'))
            if n50 or amk_n or gb_n or vp_n: samen.append((bid, p.get('_bron_fid'), n50, amk_n, gb_n, vp_n)); stat['samenvallend (niet nieuw)'] += 1; continue
            nieuw.append((bid, f, g)); stat['echt nieuw'] += 1
    # --- bouwen ---
    bron_id = {}
    for bid in sorted({b for b, _, _ in nieuw}):
        b_nr += 1; bron_id[bid] = f'B-{b_nr:03d}'; bronnen.append({'id': bron_id[bid], **BRONNEN[bid]})
    per_naam = collections.defaultdict(list)
    for bid, f, g in nieuw:
        p = f['properties']; per_naam[(bid, nm := naam_van(bid, p))].append((g.area, id(f)))
    rang = {}
    for k, lst in per_naam.items():
        for i, (_, fid) in enumerate(sorted(lst, reverse=True), 1): rang[fid] = (i, len(lst))
    aantal = 0
    for bid, f, g in sorted(nieuw, key=lambda x: (x[0], x[1]['properties']['_bron_fid'])):
        p = f['properties']; nm = naam_van(bid, p); i, n = rang[id(f)]
        if n > 1: nm += f' (deel {i} van {n})'
        assert nm not in namen, nm
        namen.add(nm); gb_nr += 1; gid = f'GB-{gb_nr:04d}'; vp_nr += 1
        punt = f['geometry']['type'] == 'Point'
        if punt: geom_w = shape(f['geometry']); la0, lo0 = geom_w.y, geom_w.x
        else:
            gs = g.simplify(2, preserve_topology=True); geom_w = wg(gs if gs.is_valid and not gs.is_empty else g)
            geom_w = shapely.set_precision(geom_w, 1e-5)
            c = g.centroid if g.centroid.within(g) else g.representative_point(); lo0, la0 = TW(c.x, c.y)
        x0, y0, x1, y1 = g.bounds; breed, hoog = round(x1 - x0), round(y1 - y0); r = max(breed, hoog) / 2
        nauw = 'ca. 100 m' if (punt or r <= 70) else 'ca. 500 m' if r <= 400 else 'ca. 1 km' if r <= 800 else 'alleen gebied'
        ha = round(g.area / 10000, 2) if g.area < 10000 else round(g.area / 10000, 1)
        fid = PREFIX[bid] + str(p['_bron_fid'])
        velden = [(k, str(p[k])) for k in VELDEN[bid] if p.get(k) not in (None, '')]
        citaat = '; '.join(f'{k}: {v}' for k, v in velden)
        if bid == 'flevoland-amk-2023':
            b0, e0, ct = p.get('begin_periode'), p.get('eind_periode'), p.get('complextype') or ''
            ids, smal = periode_ids(b0, e0) if (b0 or e0) else periode_ids(ct)
            if not (b0 or e0): smal = smal and not re.search(r'romein|brons|ijzer|middeleeuw', ct.lower())
            if not (b0 or e0) and ids == ['neo'] and not smal: ids = ['neo']
            wat = f"{ct.lower()}" if ct and ct.lower() not in ('onbepaald', 'onbekend') else 'een vindplaats'
            code = p.get('almere_vpl') or (f"ARCHIS-zaak {p['archisza']}" if p.get('archisza') else None)
            toponiem = NAAMDEEL.sub('', (p.get('toponiem') or '').strip()) if bid and p.get('archisza') else ''
            perzin = ' tot '.join(dict.fromkeys(x for x in (b0, e0) if x)) if (b0 or e0) else ct
            wie = f"{p['gemeente']}" if p.get('gemeente') else 'Flevoland'
            tekst = (f"Volgens de Archeologische Monumentenkaart Flevoland 2023 (Provincie Flevoland) ligt hier {'vindplaats ' + code if code else 'een terrein'}{' (' + p['bron'] + ')' if p.get('bron') and not p['bron'].startswith('ARCHIS zaak') else ''}, periode volgens de kaart: {perzin}. Letterlijk uit de kaart: „{citaat}”.")
            sam = (f"Terrein van ca. {str(ha).replace('.', ',')} hectare in {wie}, uit de Archeologische Monumentenkaart Flevoland 2023 (Provincie Flevoland, CC0). Op de kaart staat het als {'vindplaats ' + code if code else 'terrein'}"
                   f"{' (' + toponiem + ')' if toponiem else ''} met als periode {perzin}. Wat er is gevonden, staat niet in de kaart. Binnen 50 m ligt geen ARCHIS-melding met steentijdvondsten (ARCHIS tot 2015) en het ligt niet in een terrein van de AMK 2014: het is nieuw voor deze atlas.")
            onz = ('De provincie geeft alleen de periode en het type; vondsten staan niet in de kaart en zijn door ons niet bekeken. ' + ('' if smal else 'De periode is breed of onzeker, of er staat ook een latere periode bij; daarom status O. ') + 'Of dit terrein ook in ARCHIS na 2015 staat, is niet nagegaan.').strip()
            bron_txt = 'Provincie Flevoland'
        else:
            ids, smal = periode_ids('Neolithicum' if 'NEOL' in (p.get('periode_aard') or '') else None); smal = False
            ct = p.get('periode_aard')
            tekst = (f"Volgens de archeologische vindplaatsenkaart van de gemeente Den Haag (stand 6-4-2022) ligt hier vindplaats {p['vindplaatsnummer']}: {ct}. Letterlijk uit de kaart: „{citaat}”. ARCHIS-code NEOL betekent Neolithicum.")
            sam = (f"Vindplaats {p['vindplaatsnummer']} uit de archeologische vindplaatsenkaart van de gemeente Den Haag (CC0): een nederzetting uit het Neolithicum, ook met sporen uit latere tijden. Het is een punt, geen vlak. Binnen 50 m ligt geen ARCHIS-melding met steentijdvondsten (ARCHIS tot 2015) en geen terrein van de AMK 2014: het is nieuw voor deze atlas.")
            onz = 'De kaart geeft de periodes als ARCHIS-codes; wat er is gevonden staat niet in de kaart. Alleen de nederzetting uit het Neolithicum (NEOL) is hier opgenomen. Of dit punt ook in ARCHIS na 2015 staat, is niet nagegaan.'
            bron_txt = 'Gemeente Den Haag'
        status = 'A' if (smal if bid == 'flevoland-amk-2023' else True) else 'O'
        if bid != 'flevoland-amk-2023': status = 'A'
        bw = {'onderwerp': 'archeologie', 'status': status, 'betrouwbaarheid': 'middel', 'tekst': tekst, 'bronnen': [{'id': bron_id[bid], 'pagina': fid}], 'onzekerheid': onz}
        pernamen = {'meso': 'Mesolithicum', 'neo': 'Neolithicum', 'onb': 'Steentijd, niet nader gedateerd'}
        perioden = [{'periode': pid, 'cultuur': None, 'status': status, 'betrouwbaarheid': 'middel' if status == 'A' else 'laag', 'bronnen': [{'id': bron_id[bid], 'pagina': fid}], 'opmerking': f"Periode volgens de kaart ({'; '.join(v for k, v in velden if 'periode' in k) or ct})."} for pid in ids]
        geometrie = mapping(geom_w)
        props = {'id': gid, 'naam': nm, 'categorie': 'cat4', 'provincie': 'Flevoland' if bid.startswith('flevoland') else 'Zuid-Holland', 'gemeente': p.get('gemeente') if bid.startswith('flevoland') else 'Den Haag', 'regio': None,
                 'registratie': 'voorbeeld', 'import': 'kaarten-' + bid.split('-')[0], 'locatie': {'nauwkeurigheid': ('puntlocatie uit de kaart van de gemeente' if punt else f'begrenzing uit de kaart van de provincie, randen vereenvoudigd tot ca. 2 m'), 'bronnen': [{'id': bron_id[bid], 'pagina': fid}], 'gevoelig': False},
                 'toestand': 'Onbekend.', 'toegankelijkheid': 'Onbekend.', 'samenvatting': sam, 'beweringen': [bw], 'perioden': perioden, 'tijdlijn': [],
                 'open_vragen': ['Wat is hier gevonden, en is er onderzoek na 2015 geweest? De kaart noemt alleen periode en type.'], 'afbeeldingen': [], 'verdieping': [MARKER]}
        if not punt: props['punt'] = [round(lo0, 5), round(la0, 5)]; props['oppervlakte_ha'] = ha
        geb['features'].append({'type': 'Feature', 'geometry': geometrie, 'properties': props})
        lig = {'tekst': (f"Puntlocatie uit de kaart van de gemeente Den Haag." if punt else f"Middelpunt van het terrein, berekend uit de begrenzing in de kaart van de provincie; het terrein meet ca. {breed} x {hoog} m."), 'nauwkeurigheid': nauw if nauw != 'alleen gebied' else 'ca. 1 km',
               'bronnen': [{'id': bron_id[bid], 'pagina': fid, 'citaat': f'POINT({round(lo0, 6)} {round(la0, 6)})'}]}
        vps['features'].append({'type': 'Feature', 'geometry': {'type': 'Point', 'coordinates': [round(lo0, 5), round(la0, 5)]}, 'properties': {'id': f'VP-{vp_nr:04d}', 'gebied_id': gid,
            'naam': nm, 'context': 'onbekend', 'locatie_nauwkeurigheid': lig['nauwkeurigheid'], 'gevoelig': False, 'registratie': 'voorbeeld', 'opmerking': (f"Terrein van ca. {breed} x {hoog} m (omhullende rechthoek); het punt is het middelpunt." if not punt else 'Punt uit de kaart.'), 'ligging': lig}})
        log.append({'datum': VANDAAG, 'door': 'Claude (kaartenoogst)', 'object': gid, 'toelichting': f"Nieuw gebied {nm} uit {bron_txt} ({fid}); gecontroleerd: geen ARCHIS-melding binnen 50 m, geen AMK-2014-terrein, geen bestaand gebied of vindplaats."})
        aantal += 1
    print(json.dumps(dict(stat), ensure_ascii=False, indent=1)); print('samenvallend:', samen); print('nieuwe gebieden:', aantal, '; nieuwe bronnen:', list(bron_id.values()))
    if droog: print('droog: niets geschreven'); return
    I.bewaar('gebieden.geojson', geb); I.bewaar('bronnen.json', bronnen); I.bewaar('vindplaatsen.geojson', vps); I.bewaar('wijzigingen.json', log)


def naam_van(bid, p):
    if bid == 'denhaag-vindplaatsen': return f"Den Haag, vindplaats {p['vindplaatsnummer']} (Noordweg)"
    if p.get('almere_vpl'): return f"Almere, vindplaats {p['almere_vpl']} (BAK Almere)"
    top = NAAMDEEL.sub('', (p.get('toponiem') or '').strip())
    return f"{p['gemeente']}, {top}" if top else f"{p['gemeente']}, terrein ARCHIS-zaak {p['archisza']}"


if __name__ == '__main__': main()
