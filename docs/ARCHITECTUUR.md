# Architectuur en datamodel

## Keuzes

| Keuze | Waarom |
|---|---|
| Statische site, geen backend | Gratis te hosten (GitHub Pages), niets te onderhouden, snel op mobiel. Duizenden records passen nog ruim in JSON/GeoJSON. |
| Leaflet 1.9.4, lokaal in `vendor/` | Licht (±40 kB gzip), bewezen op iOS en Android, geen CDN-afhankelijkheid. |
| Vanilla JavaScript (ES-modules) | Geen buildstap; elke ontwikkelaar kan het lezen. |
| PDOK-achtergrondkaarten | Officiële, open Nederlandse kaarten (BRT, luchtfoto). Fallback naar ingebouwde provinciegrenzen als tegels niet laden. |
| WMS voor landschapslagen | AHN, BRO Geomorfologie en Bodemkaart zijn als WMS beschikbaar en worden pas geladen als de gebruiker ze aanzet. |
| Eén validatiemodule voor browser én Node | `js/validatie.js` draait in de beheeromgeving en in `npm test`, zodat dezelfde regels gelden. |

## Mappen

```
index.html          atlas
beheer.html         beheeromgeving
css/atlas.css       vormgeving (licht en donker)
css/beheer.css      aanvulling voor beheer
js/data.js          laden en indexeren van data, hulpfuncties
js/app.js           kaart, filters, gebiedspagina's, bronnenregister
js/beheer.js        formulieren, import/export, controle, logboek
js/csv.js           CSV lezen/schrijven en omzetten
js/validatie.js     gegevenscontrole (browser + Node)
data/               alle gegevens
scripts/validate.mjs  npm run validate
tests/e2e.mjs       browsertests (Playwright)
vendor/leaflet/     Leaflet
```

## Datamodel

Alle ID's zijn vast en worden nooit hergebruikt: `GB-0001` (gebied), `VP-0001` (vindplaats), `V-0001` (vondst), `B-001` (bron).

```
Bron ─┬─< Bewering >── Gebied ──< Vindplaats ──< Vondst >──┬─ Bron
      ├─< Periode-toekenning >─┘                           │
      └─< Tijdlijnmoment >─────┘       Vondsttype, Periode, Cultuur (codelijsten)
```

Een gebied kan meerdere vindplaatsen, perioden en beweringen hebben. Een bron kan aan willekeurig veel gebieden, vondsten, perioden en culturen gekoppeld zijn. Het bronnenregister berekent die koppelingen automatisch.

### `data/gebieden.geojson`: Gebied (GeoJSON Feature)

| Veld | Inhoud |
|---|---|
| `geometry` | Point, Polygon of MultiPolygon (WGS84). `null` als er geen kaartlocatie is (bijv. op zee). |
| `id`, `naam` | Unieke ID en naam |
| `categorie` | `cat1`–`cat5` of `dogger` (zie classificatie) |
| `provincie`, `gemeente`, `regio` | Bestuurlijke ligging; `null` = onbekend |
| `registratie` | `voorbeeld` of `gecontroleerd` |
| `locatie` | `{ nauwkeurigheid, gevoelig, bronnen[] }`. Bij `gevoelig: true` bevat de geometrie alléén een gegeneraliseerde ligging. |
| `toestand`, `toegankelijkheid`, `samenvatting` | Tekst |
| `beweringen[]` | `{ onderwerp, status, betrouwbaarheid, tekst, bronnen[], onzekerheid }`. Onderwerp: geologie, ontstaan, landschap, relatie (waterlopen/beekdalen/vennen/dekzandruggen), archeologie, paleontologie, onderzoek, toestand. |
| `perioden[]` | `{ periode, cultuur, status, betrouwbaarheid, bronnen[], opmerking }` |
| `tijdlijn[]` | `{ t, label, soort (mens/landschap/onderzoek), tekst, bronnen[], onzeker }`. `t` is alleen een sorteerwaarde in kalenderjaren; de datering staat in `label`. |
| `open_vragen[]` | Onderzoeksvragen. Foto's staan los in `data/afbeeldingen.json` (zie onder). |

Een bronverwijzing is `{ "id": "B-001", "pagina": "22081" }` (pagina optioneel).

### `data/vindplaatsen.geojson`: Vindplaats

`{ id, gebied_id, naam, context, locatie_nauwkeurigheid, gevoelig, registratie, opmerking, ligging }`. `ligging = { tekst, nauwkeurigheid (exact / ca. 100 m / ca. 500 m / ca. 1 km / alleen gebied), bronnen[{ id, pagina?, citaat?, figuur? }], labels? }`. Geometrie: Point of MultiPoint (bijv. alle stippen van een verzamelrecord), `null` bij 'alleen gebied'. Een punt zonder bron of bij 'alleen gebied' keurt de validatie af. `context` geeft aan of materiaal in situ ligt, een oppervlaktevondst is, verspoeld is of opgezogen/opgespoten.

### `data/vondsten.json`: Vondst

`{ id, vindplaats_id, domein (archeologie|paleontologie), vondsttype, aantal, determinatie, periode, cultuur, status, betrouwbaarheid, bronnen[], omschrijving, onzekerheid, registratie }`.

`determinatie` onderscheidt een **gedetermineerd artefact**, een **algemene melding** en een **niet nader gedateerde vondst**. Vondsttypen zijn per domein gescheiden; de validatie weigert een paleontologisch type bij een archeologische vondst en omgekeerd.

### `data/bronnen.json`: Bron

`{ id, type, betrouwbaarheid, auteurs, titel, jaar, uitgave, pagina, doi, url, opmerking }`. Typen o.a. wetenschappelijk-artikel, onderzoeksrapport, proefschrift, archis-melding, pan-melding, historische-publicatie, overheid, nieuwsbericht, website.

### `data/classificatie.json`: codelijsten

Categorieën (met kleur), statussen A/B/C/O, betrouwbaarheidsniveaus, perioden, culturen, technieken (Levallois staat apart: het is een techniek, geen cultuur), determinatieniveaus, contexten en vondsttypen. Een periode of cultuur zonder bron draagt `bron_nodig: true` en krijgt geen datering.

### Overige bestanden

- `lagen.json`: achtergrond- en themalagen met URL, attributie en teststatus.
- `provincies.geojson`: vereenvoudigde provinciegrenzen (CBS 2025) voor de fallback-kaart en de provinciecontrole.
- `wijzigingen.json`: logboek.

## Statussen

| | Betekenis |
|---|---|
| **A** Bevestigde vondst | Er is daadwerkelijk materiaal vastgesteld. |
| **B** Archeologische verwachting | Het landschap maakt een vindplaats aannemelijk; geen vondstbewijs. |
| **C** Landschappelijke context | Relevant om geologie, geomorfologie of landschapsontwikkeling. |
| **O** Onvoldoende onderbouwd | Genoemd, maar geen bruikbare bron gevonden. Vereist een toelichting. |

Op de kaart bepaalt de *hoogste* status van een gebied het symbool: gevuld (A), gestreept (B), ring (C), gestippeld grijs (O).

## Gevoelige locaties

Regel sinds 1.7.0 (Bob, 12-12-2026): Staat de ligging van een vindplaats in een openbare, vrij toegankelijke bron, dan mag hij op de kaart, met bronvermelding en nauwkeurigheid. Generaliseren alleen als de bron zelf de ligging afschermt. Nooit raden of afleiden; ARCHIS achter inlog is niet openbaar. Alleen dan staat `gevoelig: true`, met een gegeneraliseerde coördinaat (bijv. dorpskern) die de kaart als cirkel van 4 km toont, zonder coördinaat in de tekst.

## Schaalbaarheid

Tot enkele duizenden punten werkt dit model zonder aanpassing. Daarboven:

1. Data per provincie splitsen (`data/gebieden/<provincie>.geojson`) en laden wat in beeld is.
2. Puntclustering toevoegen (Leaflet.markercluster).
3. Voor vlakken: vereenvoudigde geometrie per zoomniveau of vectortegels (PMTiles), nog steeds statisch te hosten.

## Foto's (`data/afbeeldingen.json`, sinds 1.6.0)

Eén record per foto: `id` (IMG-…), `soort` (`gebied` of `vondsttype`), `onderwerp` (gebied-ID of vondsttype-ID), optioneel `ookVoor[]` (andere vondsttypen waarbij de foto als voorbeeld mag), `bestand` + `varianten` (WebP in `img/`, 400/800/1600 px breed), `breedte`/`hoogte`, `beschrijving`, `titel` (bestandsnaam op Commons), `maker`, `licentie`, `licentieUrl`, `bron` (Commons-pagina), `opgehaald`, `bewerking`.

Regels (gecontroleerd door `npm run validate`): maker, bron en beschrijving verplicht; licentie uit de lijst `LICENTIES` in `js/validatie.js`; elk bestand bestaat; een kwetsbaar gebied (`gevoelig`) krijgt geen foto. Een vondsttype-foto is altijd een voorbeeld van het type, nooit de vondst uit een gebied.
