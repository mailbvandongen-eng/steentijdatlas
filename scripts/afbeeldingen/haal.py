#!/usr/bin/env python3
"""Haalt de foto's van de atlas op bij Wikimedia Commons en schrijft img/ en data/afbeeldingen.json.

Gebruik (vanuit de repo-map):  python3 -I scripts/afbeeldingen/haal.py
Herhaalbaar: dezelfde keuzes geven dezelfde bestanden. Nieuwe foto: voeg een regel toe aan KEUZES.
Alleen foto's met een vrije licentie (zie TOEGESTAAN). Maker, licentie en bron komen uit de
gegevens van Commons zelf, niet uit dit script.
"""
import io, json, re, html, sys, time, datetime, pathlib, urllib.request, urllib.parse, urllib.error
from PIL import Image

REPO = pathlib.Path(__file__).resolve().parents[2]
UA = {'User-Agent': 'Steentijdatlas-afbeeldingen/1.0 (open atlas; python-urllib)'}
API = 'https://commons.wikimedia.org/w/api.php'
TOEGESTAAN = {'CC0', 'Public domain', 'CC BY 2.0', 'CC BY 2.5', 'CC BY 3.0', 'CC BY 4.0',
              'CC BY-SA 2.0', 'CC BY-SA 2.5', 'CC BY-SA 2.5 nl', 'CC BY-SA 3.0', 'CC BY-SA 3.0 nl', 'CC BY-SA 4.0'}

# (soort, onderwerp, Commons-bestand, korte beschrijving in het Nederlands, ook-voor)
# soort 'gebied': landschapsfoto van precies dat gebied. soort 'vondsttype': voorbeeld van dat type,
# nooit de vondst uit een gebied zelf. 'ook' = andere vondsttypen waarbij deze foto als voorbeeld mag staan.
KEUZES = [
    ('gebied', 'GB-0001', 'Wandeling over het Hulshorsterzand 001.jpg', 'Grove dennen op het stuifzand van het Hulshorsterzand', []),
    ('gebied', 'GB-0002', 'Kootwijkerzand.JPG', 'Stuifzand met grove dennen op het Kootwijkerzand', []),
    ('gebied', 'GB-0003', 'Loonse+Drunense Duinen.jpg', 'Open stuifzand in de Loonse en Drunense Duinen', []),
    ('gebied', 'GB-0008', 'Kwintelooijen 2025 (5).jpg', 'Kwintelooijen bij Rhenen: de oude zandafgraving gezien vanaf de rand', []),
    ('gebied', 'GB-0009', 'Zandmotor 16 januari 2016 overzicht naar zuid 5H6A0001.jpg', 'De Zandmotor vanuit de lucht, kijkend naar het zuiden (januari 2016)', []),
    ('gebied', 'GB-0010', 'Maasvlakte 2 Beach 01.jpg', 'Strand en duin van Maasvlakte 2', []),
    ('gebied', 'GB-0112', '20210224 Aekingerzand3.jpg', 'De Kale Duinen op het Aekingerzand', []),
    ('gebied', 'GB-0154', '20170418 Drouwenerzand.jpg', 'Stuifzand met jeneverbes en den op het Drouwenerzand', []),
    ('gebied', 'GB-0185', '20170328 Wekeromse Zand.jpg', 'Open stuifzand op het Wekeromse Zand', []),
    ('gebied', 'GB-0120', 'Beekhuizerzand,Stuifzand herstel, werk voor natuur, Saxifraga - Jan Nijendijk4486.jpg', 'Stuifzand dat weer vrij mag stuiven op het Beekhuizerzand (2010)', []),
    ('gebied', 'GB-0164', 'RivierDinkel.JPG', 'De Dinkel slingert langs de zandwanden van het Lutterzand', []),
    ('gebied', 'GB-0443', '20211008 Mantingerzand10.jpg', 'Jeneverbessen en heide op het Mantingerzand', []),
    ('gebied', 'GB-0138', 'Strabrechtse Heide P1100045.jpg', 'Bloeiende heide en een zandpad op de Strabrechtse Heide', []),
    ('gebied', 'GB-0106', '20180607 Dwingelderveld6.jpg', 'Ven bij de Leisloot in het Dwingelderveld', []),
    ('gebied', 'GB-0160', '20210419 Holtingerveld1.jpg', 'Schotse hooglander op een zandpad in het Holtingerveld', []),
    ('gebied', 'GB-0545', 'Hoogte verschil in de malpie.jpg', 'Begroeide duinhelling in De Malpie bij Valkenswaard', []),
    ('gebied', 'GB-0215', 'Houtbeekweg Kootwijksche Veld.jpg', 'De Houtbeekweg door het Kootwijksche Veld bij Stroe', []),
    ('gebied', 'GB-0192', '2014LangeDuinen07.jpg', 'Open stuifzand met grove dennen in de Lange Duinen bij Soest', []),
    ('gebied', 'GB-0150', '20160906 Otterlose Zand1.jpg', 'Het Otterlose Zand (zuidzijde) met een boomstronk op de voorgrond', []),
    ('gebied', 'GB-0556', '20160830 Pampelse Zand.jpg', 'Het Pampelse Zand in de Hoge Veluwe met bloeiende heide', []),
    ('gebied', 'GB-0687', 'Holtingerzand.jpg', 'Het Holtingerzand in de gemeente Westerveld met een bloeiende struik', []),
    ('gebied', 'GB-0206', 'Boshoverheide - Weert - 20536819 - RCE.jpg', 'Heide met grafheuvels op de Boshoverheide bij Weert', []),
    ('gebied', 'GB-0210', 'Zuiderheide-8.jpg', 'Heide en eiken op de Zuiderheide', []),
    ('gebied', 'GB-0213', 'Een mistige ochtend op de Oirschotse Heide (2021).jpg', 'Zandpad op het oefenterrein van de Oirschotse Heide op een mistige ochtend', []),
    ('gebied', 'GB-0423', 'Wandeltocht door bloeiende heidevelden en zandverstuivingen van de Schaopedobbe (Schapenpoel) 29.jpg', 'Bloeiende heide op een stuifduin in de Schaopedobbe', []),
    ('gebied', 'GB-0420', 'Lemelerberg.jpg', 'Heide met jeneverbessen op de Lemelerberg, met uitzicht over Salland', []),
    ('gebied', 'GB-0513', 'Cadettenkamp P1120703.jpg', 'Open stuifzand in het Cadettenkamp bij Teteringen', []),
    ('gebied', 'GB-0908', 'Balloërveld, natuurgebied in Drenthe 021.jpg', 'Open stuifzand met heide op het Balloërveld', []),
    ('gebied', 'GB-0477', 'Hondsrug, De Strubben-Kniphorstbosch 004.jpg', 'Oude eik op de heide van de Strubben-Kniphorstbosch', []),
    ('gebied', 'GB-0373', 'Zicht op de Gasterse Duinen - Gasteren - 20528303 - RCE.jpg', 'Heide en berken in de Gasterse Duinen', []),
    ('gebied', 'GB-0447', 'D1 op de helling van een zandheuvel.jpg', 'Hunebed D1 op de helling van een zandheuvel bij Steenbergen', []),
    ('gebied', 'GB-0465', '20200507 Hoge Stoep6.jpg', 'Heide met een eik en een zandpad op de Hooge Stoep, natuurgebied ten westen van Gees', []),
    ('vondsttype', 'vuistbijl', 'Vuistbijl Rhenen ± 200.000 v.Chr.jpg', 'Vuistbijl uit oude Maasafzettingen bij Rhenen', []),
    ('vondsttype', 'keilmesser', 'Smac Paläolithikum 034.jpg', 'Keilmesser uit Löbnitz (Duitsland), Staatliches Museum für Archäologie Chemnitz', []),
    ('vondsttype', 'kern', 'Top or Topic (CC, Maastricht), vuursteenknol uit Maastricht - 2.jpg', 'Weer in elkaar gezette vuursteenknol (kern met afslagen) uit Maastricht, ca. 250.000 jaar oud', []),
    ('vondsttype', 'afslag', 'Abschläge Deimern Landesmuseum Hannover-20220715.JPG', 'Vuurstenen afslagen van de Hamburgcultuur uit Deimern (Duitsland)', []),
    ('vondsttype', 'kling', 'Klingen Deimern Landesmuseum Hannover-20220715.JPG', 'Vuurstenen klingen van de Hamburgcultuur uit Deimern (Duitsland)', []),
    ('vondsttype', 'spits', 'Kerbspitzen Deimern Landesmuseum Hannover-20220715.JPG', 'Kerfspitsen van de Hamburgcultuur uit Deimern (Duitsland)', []),
    ('vondsttype', 'steker', 'Hamburg cultuur..jpg', 'Een kerfspits (links) en twee krombekstekers van de Hamburgcultuur', []),
    ('vondsttype', 'schrabber', 'Scraper, An early Neolithic flint end and side scraper. (FindID 595304).jpg', 'Vuurstenen schrabber uit het Vroeg-Neolithicum (Engeland)', []),
    ('vondsttype', 'microliet', 'MicrolietenWommersom.jpg', 'Microlieten van Wommersom-kwartsiet (België), collectie KU Leuven', ['trapezium', 'segment', 'microkling']),
    ('vondsttype', 'gepolijste-bijl', 'Vriesland - bijlkop.jpg', 'Geslepen vuurstenen bijl uit de Vlaardingencultuur, polder Vriesland (Rijksmuseum van Oudheden)', []),
    ('vondsttype', 'aardewerk', 'Borger Hunebedcentrum 904.jpg', 'Trechterbeker-aardewerk in het Hunebedcentrum in Borger', []),
    ('vondsttype', 'harpoen', 'Benen spits met vier weerhaken, objectnr 60059.JPG', 'Benen spits met weerhaken, bodemvondst van de Maasvlakte (Museum Rotterdam)', []),
    ('vondsttype', 'mammoet', 'Molar of Elephas primigenius from Belgium.JPG', 'Kies van een wolharige mammoet uit België', []),
]

# Maker netter schrijven waar Commons een omschrijving geeft in plaats van een naam.
# Alleen wat in de gegevens van het bestand zelf staat (beschrijving of 'Credit').
MAKER = {
    '2014LangeDuinen07.jpg': 'Dick Bos',
    'Zandmotor 16 januari 2016 overzicht naar zuid 5H6A0001.jpg': 'Rijkswaterstaat / Jurriaan Brobbel',
    'Abschläge Deimern Landesmuseum Hannover-20220715.JPG': 'Hajotthu',
    'Klingen Deimern Landesmuseum Hannover-20220715.JPG': 'Hajotthu',
    'Kerbspitzen Deimern Landesmuseum Hannover-20220715.JPG': 'Hajotthu',
    'Scraper, An early Neolithic flint end and side scraper. (FindID 595304).jpg': 'Kent County Council, Hannah Page',
}

BREEDTES = {'gebied': (400, 800, 1600), 'vondsttype': (400, 800)}


def q(**p):
    p.update(format='json', formatversion=2)
    for a in range(6):
        try:
            time.sleep(1)
            r = urllib.request.Request(API + '?' + urllib.parse.urlencode(p), headers=UA)
            return json.load(urllib.request.urlopen(r, timeout=60))
        except urllib.error.HTTPError as e:
            if e.code != 429:
                raise
            time.sleep(10 * (a + 1))
    raise SystemExit('Commons blijft "te veel verzoeken" geven')


def schoon(s):
    s = re.sub(r'<[^>]+>', ' ', s or '')
    return re.sub(r'\s+', ' ', html.unescape(s)).strip()


def haal_bytes(url):
    for a in range(6):
        try:
            time.sleep(0.5)
            return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120).read()
        except urllib.error.HTTPError as e:
            if e.code != 429:
                raise
            time.sleep(10 * (a + 1))
    raise SystemExit('download blijft mislukken: ' + url)


def main():
    vandaag = datetime.date.today().isoformat()
    img = REPO / 'img'
    img.mkdir(exist_ok=True)
    uit = []
    for soort, onderwerp, bestand, beschrijving, ook in KEUZES:
        titel = 'File:' + bestand
        d = q(action='query', titles=titel, prop='imageinfo', iiprop='url|size|extmetadata')
        pg = d['query']['pages'][0]
        if 'imageinfo' not in pg:
            raise SystemExit('niet gevonden op Commons: ' + bestand)
        ii = pg['imageinfo'][0]
        m = ii['extmetadata']
        g = lambda k: schoon(m.get(k, {}).get('value', ''))
        lic = g('LicenseShortName')
        if lic not in TOEGESTAAN:
            raise SystemExit(f'licentie {lic!r} niet toegestaan: {bestand}')
        maker = MAKER.get(bestand) or g('Artist') or g('Credit')
        if not maker:
            raise SystemExit('geen maker bekend: ' + bestand)
        naam = re.sub(r'[^a-z0-9]+', '-', onderwerp.lower()).strip('-')
        varianten = {}
        for w in BREEDTES[soort]:
            w2 = min(w, ii['width'])
            dd = q(action='query', titles=titel, prop='imageinfo', iiprop='url', iiurlwidth=w2)
            url = dd['query']['pages'][0]['imageinfo'][0].get('thumburl') or ii['url']
            im = Image.open(io.BytesIO(haal_bytes(url)))
            im = im.convert('RGB')
            if im.width > w2:
                im = im.resize((w2, round(im.height * w2 / im.width)), Image.LANCZOS)
            pad = img / f'{naam}-{w}.webp'
            im.save(pad, 'WEBP', quality=76 if w >= 1600 else 80, method=6)
            varianten[w] = im.size
        w0, h0 = varianten[BREEDTES[soort][1]]
        uit.append({
            'id': f'IMG-{naam}',
            'soort': soort,
            'onderwerp': onderwerp,
            **({'ookVoor': ook} if ook else {}),
            'bestand': f'img/{naam}-{BREEDTES[soort][1]}.webp',
            'varianten': {str(w): f'img/{naam}-{w}.webp' for w in BREEDTES[soort]},
            'breedte': w0, 'hoogte': h0,
            'beschrijving': beschrijving,
            'titel': bestand,
            'maker': maker[:160],
            'licentie': lic,
            'licentieUrl': m.get('LicenseUrl', {}).get('value', '') or ('https://creativecommons.org/publicdomain/zero/1.0/' if lic == 'CC0' else ''),
            'bron': 'https://commons.wikimedia.org/wiki/' + urllib.parse.quote(titel.replace(' ', '_')),
            'opgehaald': vandaag,
            'bewerking': 'verkleind en omgezet naar WebP',
        })
        print(f'{onderwerp:16} {lic:16} {maker[:40]}')
    (REPO / 'data' / 'afbeeldingen.json').write_text(json.dumps(uit, ensure_ascii=False, indent=1) + '\n', encoding='utf8')
    tot = sum(p.stat().st_size for p in img.glob('*.webp'))
    print(f'{len(uit)} afbeeldingen, {tot/1e6:.1f} MB in img/')


if __name__ == '__main__':
    main()
