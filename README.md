# Nederlandse Steentijdatlas

Interactieve atlas en kennisbank van het Nederlandse steentijdlandschap, van het Midden-Paleolithicum tot en met het Neolithicum. De atlas verbindt het **landschap** (stuifzanden, dekzandruggen, rivierterrassen, de verdronken Noordzee) met de **archeologie** (vindplaatsen, vondsten, perioden) en legt bij elke bewering de **bron** en de **bewijsstatus** vast.

> **Status: fase 1 (fundament).** De applicatie werkt. De data bestaat uit 11 voorbeeldregistraties met 41 bronnen. Alles is gemarkeerd als *voorbeeldregistratie, nog te controleren*. Zie [docs/STATUS.md](docs/STATUS.md).

## Snel starten

De site is volledig statisch (HTML, CSS en JavaScript, data in JSON/GeoJSON). Er is geen backend en geen buildstap.

```bash
npm install                     # alleen nodig voor de tests
npx playwright install chromium # eenmalig, voor de browsertests
npm run serve                   # http://localhost:8080
```

Open de site altijd via een webserver, niet door `index.html` dubbel te klikken: de data wordt met `fetch` geladen.

| Opdracht | Doel |
|---|---|
| `npm run validate` | Controleert alle data: ID's, verwijzingen, bron bij elke bewering, coördinaten binnen Nederland, provincie klopt met de ligging |
| `npm run e2e` | Browsertests op iPhone 13, Pixel 7, iPad en desktop, plus de beheeromgeving |
| `npm test` | Beide |

## Publiceren op GitHub Pages

1. Maak een repository (bijvoorbeeld `steentijdatlas`) en push deze map.
2. Zet onder *Settings → Pages* de bron op **GitHub Actions**.
3. De workflow `.github/workflows/pages.yml` draait eerst `npm run validate` en publiceert alleen als de data foutloos is.

Onder een eigen domein (bijvoorbeeld als submap van een bestaande site) werkt het ook: alle paden zijn relatief.

## Onderdelen

- `index.html`: de atlas (kaart, filters, legenda, gebiedspagina's, bronnenregister).
- `beheer.html`: beheeromgeving (toevoegen, wijzigen, CSV/GeoJSON importeren en exporteren, controle, logboek).
- `data/`: alle gegevens. Zie [docs/ARCHITECTUUR.md](docs/ARCHITECTUUR.md) voor het datamodel.
- `docs/`: architectuur, beheerhandleiding, status en roadmap.

## Uitgangspunten

1. Niets verzinnen: geen vindplaats, vondst, datering, rapport of coördinaat zonder bron.
2. Onzekerheid zichtbaar maken: status A/B/C/O, betrouwbaarheid per bron, een veld voor kanttekeningen.
3. Een oppervlaktevondst is niet automatisch de oorspronkelijke vindplaats; de context wordt geregistreerd.
4. Staat de ligging van een vindplaats in een openbare, vrij toegankelijke bron, dan mag hij op de kaart, met bronvermelding en nauwkeurigheid. Generaliseren alleen als de bron zelf de ligging afschermt. Nooit raden of afleiden; ARCHIS achter inlog is niet openbaar.
5. Archeologie en paleontologie gescheiden houden.

## Licenties van kaartmateriaal

Achtergrondkaarten via PDOK (Kadaster, Beeldmateriaal Nederland) of OpenStreetMap. Provinciegrenzen: CBS/PDOK 2025, vereenvoudigd via [cartomap/nl](https://github.com/cartomap/nl). Leaflet 1.9.4 (BSD-2).

## Licentie van de gegevens

De gebieds- en vindplaatsgegevens die zijn afgeleid van ARCHIS versie 1 (Brandt & Wiemer 2002, doi 10.17026/DANS-ZAT-AZ7M, DANS Data Station Archeologie) vallen onder [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Wie die gegevens hergebruikt, vermeldt "Brandt & Wiemer 2002, ARCHIS versie 1, DANS, CC BY-SA 4.0" en deelt bewerkingen onder dezelfde licentie. Bron en licentie staan bij B-156 en B-157 in `data/bronnen.json`. Gegevens uit ARCHIS versie 2 (Rijksdienst voor het Cultureel Erfgoed, 2002–2015, doi 10.17026/DANS-Z59-VTS9, DANS) vallen onder [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/); vermelding: "Rijksdienst voor het Cultureel Erfgoed, Archis versie 2 (2002–2015), DANS, CC0 1.0". De oppervlakte zichtbaar zand komt uit TOP10NL (Kadaster, via PDOK, CC BY 4.0: "Kadaster, BRT TOP10NL (PDOK), CC BY 4.0"). Andere bronnen houden hun eigen licentie (zie de bronpagina's en Over).
