"""Controle van de 14 punten uit Bakker 1982 (1.36.0): `python3 -I scripts/literatuur/controle_bakker.py [--schrijf]`.

Vraag: is het "national grid" van Fig. 6 (pdf-p. 12 van APL_2239083, bijschrift: "The coordinates of the national grid (in kilometres) are given.") echt het RD-stelsel,
en liggen de 14 punten (VP-6211 t/m VP-6224, 1.34.0) bij de plek die de bron noemt? Maatstaf per punt: afstand tot een bekende plek met dezelfde naam, en of die plek in het
kilometervak ligt waarvan het punt de linkeronderhoek is (x t/m x+1, y t/m y+1; in de bron staan alleen hele kilometers).
Referenties: AMK 2014 (RCE, terrein met de plaatsnaam in het toponiem), bebouwing van de plaats (PDOK Locatieserver, dichtstbijzijnde straat in die plaats, opgehaald 15-12-2026),
en voor Kolhorn twee punten uit een tweede publicatie (Palaeohistoria, PH_24901 p. 1: 122.28/534.22 en 122.28/534.29, topografische kaart 14G; geen stelsel genoemd).
Uitslag: stelsel = RD (13 van de 14 punten hebben een referentie binnen 0,9 km; Steenendam heeft geen plek met die naam); geen enkel punt wijkt 2 km of meer af:
alle 14 gehouden. Zonder --schrijf alleen de tabel; met --schrijf komt de controle als opmerking bij de vindplaats (markering 'controle-1.36.0')."""
import json, math, os, sys
HIER = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.abspath(os.path.join(HIER, '..', '..'))
sys.path.insert(0, os.path.join(REPO, 'scripts', 'fase3'))
import importeer as I
MARKER = 'controle-1.36.0'
# vp: (naam, x_km, y_km, soort referentie, referentie-omschrijving, ref_x_m, ref_y_m)   AMK: middelpunt (centroide) van het terrein; straat: PDOK-centroide
REF = {
    'VP-6211': ('Hazendonk', 116, 430, 'AMK', 'AMK-terrein 786 (toponiem "Polder Molenaarsgraaf; Hazendonk", Neolithicum)', [786]),
    'VP-6212': ('Zandwerven', 125, 521, 'AMK', 'AMK-terreinen 5848, 5850 en 5859 (toponiem Zandwerven, Neolithicum laat)', [5848, 5850, 5859]),
    'VP-6213': ('Aartswoud', 126, 528, 'straat', 'bebouwing van Aartswoud (straat Koetenburg)', [125515, 528464]),
    'VP-6214': ('Kolhorn', 122, 534, 'PH', 'twee punten van de Laat-Neolithische vindplaatsen bij Kolhorn in Palaeohistoria PH_24901 (122.28/534.22 en 122.28/534.29); AMK 14852 (Kolhorn, stad) ligt in de buurt', [122280, 534250]),
    'VP-6215': ('Vlaardingen', 81, 435, 'straat', 'bebouwing van Vlaardingen-West, waar de typevindplaats ligt (straat Beugsloepweg)', [81364, 435081]),
    'VP-6216': ('Voorschoten', 90, 460, 'straat', 'bebouwing van Voorschoten (straat Hyacinthstraat)', [90108, 459995]),
    'VP-6217': ('Kootwijk', 182, 466, 'AMK', 'AMK-terrein 264 (Kootwijkerzand)', [264]),
    'VP-6218': ('Schokland-P14', 181, 517, 'AMK', 'AMK-terrein 12051 (UNESCO-terrein "Schokland en omgeving")', [12051]),
    'VP-6219': ('Neede', 237, 461, 'straat', 'bebouwing van Neede (straat Borculoseweg)', [237167, 460785]),
    'VP-6220': ('Bornwird', 192, 594, 'AMK', 'AMK-terrein 380 (Bornwird-Dorp, Neolithicum midden tot laat)', [380]),
    'VP-6221': ('Steenendam', 189, 588, 'geen', 'geen plek met deze naam gevonden (PDOK, AMK); AMK 9297 (Marwei, Mesolithicum-Neolithicum) ligt 0,3 km van het punt, maar de naam is anders: niet als bevestiging gebruikt', [9297]),
    'VP-6222': ('Oostrum', 199, 594, 'AMK', 'AMK-terrein 438 (Oostrum-Dorp, Mesolithicum-Neolithicum)', [438]),
    'VP-6223': ('Denekamp', 265, 488, 'straat', 'bebouwing van Denekamp (straat Everwijnstraat)', [265194, 488100]),
    'VP-6224': ('Heveskesklooster', 260, 591, 'AMK', 'AMK-terrein 357 (Akkemaheerd-Oost; Heveskesklooster)', [357]),
}


def tabel():
    from shapely.geometry import shape, Point, box
    amk = {f['properties']['monumentnummer']: shape(f['geometry']) for f in json.load(open('/root/gisdata/steentijd/amk2014.json'))['features']}
    uit = {}
    for vp, (naam, x, y, soort, tekst, ref) in REF.items():
        P = Point(x * 1000, y * 1000); hok = box(x * 1000, y * 1000, (x + 1) * 1000, (y + 1) * 1000)
        g = min((amk[a] for a in ref), key=lambda q: q.distance(P)) if soort in ('AMK', 'geen') or (soort == 'PH' and False) else Point(*ref)
        d = g.distance(P); dh = g.distance(hok)
        uit[vp] = {'naam': naam, 'rd_km': f'{x}/{y}', 'afstand_m': round(d), 'afstand_tot_kilometervak_m': round(dh), 'in_vak': dh == 0, 'referentie': tekst, 'soort': soort}
    return uit


def zin(vp, t):
    km = lambda m: f'{m / 1000:.1f}'.replace('.', ',')
    if t['soort'] == 'geen':
        r = (f"Controle 1.36.0 (15-12-2026): het stelsel is RD (13 van de 14 punten uit deze figuur liggen binnen 0,9 km van de plek met dezelfde naam, zie docs/MELDINGEN.md). "
             f"Voor {t['naam']} is geen plek met deze naam te vinden om mee te vergelijken; {t['referentie']}. Gehouden op de stelselcontrole van de andere punten, nauwkeurigheid ca. 1 km.")
    else:
        vak = 'in het kilometervak waarvan het punt de linkeronderhoek is' if t['in_vak'] else f"{km(t['afstand_tot_kilometervak_m'])} km buiten dat kilometervak"
        r = (f"Controle 1.36.0 (15-12-2026): het stelsel is RD. Referentie: {t['referentie']}, {km(t['afstand_m'])} km van het punt ({vak}). Het punt is de linkeronderhoek van het kilometervak {t['rd_km']}; "
             + ("de plek ligt volgens de vergelijking in dat vak, dus niet verder dan ca. 1,4 km. " if t['in_vak'] else "de bebouwing van de plaats ligt aan of vlak naast dat vak. ") + "Gehouden, nauwkeurigheid ca. 1 km.")
    if vp == 'VP-6211':
        r += " Hazendonk staat ook als AMK-terrein 786, gebied GB-1932 (Donk bij Hardinxveld-Giessendam), 0,8 km van dit punt: mogelijk dezelfde plek (zelfde naam, zelfde kilometervak); de bron zegt het niet."
    return r


if __name__ == '__main__':
    t = tabel()
    for vp, r in t.items(): print(vp, r['naam'], r['rd_km'], f"{r['afstand_m']} m", 'in vak' if r['in_vak'] else f"{r['afstand_tot_kilometervak_m']} m buiten vak", '|', r['soort'])
    assert all(r['afstand_m'] < 2000 for r in t.values()), 'een punt wijkt 2 km of meer af'
    if '--schrijf' in sys.argv:
        vps = I.laad('vindplaatsen.geojson'); log = I.laad('wijzigingen.json'); n = 0
        for f in vps['features']:
            p = f['properties']
            if p['id'] in t and MARKER not in (p.get('opmerking') or ''):
                p['opmerking'] = ((p.get('opmerking') or '').rstrip() + ' ' + zin(p['id'], t[p['id']]) + f' [{MARKER}]').strip(); n += 1
                log.append({'datum': '2026-12-15', 'door': 'Claude (literatuurcontrole)', 'object': p['id'], 'toelichting': f"Punt uit Bakker 1982 gecontroleerd tegen een bekende plek met dezelfde naam; stelsel RD; gehouden."})
        I.bewaar('vindplaatsen.geojson', vps); I.bewaar('wijzigingen.json', log); print(n, 'opmerkingen geschreven')
