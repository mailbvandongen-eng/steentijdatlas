# Changelog Steentijdatlas

## 1.2.0 — 11 december 2026: kaart en startscherm opgeknapt

Waarom: Bob vond de app niet lekker ingedeeld en niet intuïtief ("ik kan er als gebruiker weinig mee").

- Kaart: de 14 uitgewerkte gebieden als duidelijke spelden (kleur = categorie, vulling = bewijsstatus), met naam vanaf zoom 9. De ruim 1.300 afgeleide stuifzanden als kleine, lichte stippen en dunne vlakken: geen groene vlek meer.
- Startscherm: zoekveld + knop Filters bovenaan, daaronder kaartjes van de uitgewerkte gebieden (categorie, provincie, aantal vondsten, perioden). Tik → kaart vliegt erheen + gebiedspagina. Zoeken toont direct een lijst met resultaten.
- Filters en kaartlagen op een eigen scherm (`#filters`) met "Toon N gebieden"; de knop Filters telt de actieve filters. Filters wissen kan ook vanaf het startscherm.
- De lange opbouwfase-uitleg is ingekort tot het label "In opbouw".
- Donker: de topografische achtergrond wordt omgekeerd en gedimd (luchtfoto niet); WMS-lagen staan in een eigen laag zodat ze niet mee-omkeren.
- Kaartknoppen 44 px, nieuwe knop "Heel Nederland". Terugknop op de gebiedspagina gaat terug naar waar je vandaan kwam.

**Getest**: `npm test` (validatie 0 fouten; Playwright iPhone 13, Pixel 7, iPad, desktop + beheer: alles groen; nieuwe tests voor spelden, kaartjes, filterscherm, filterteller, herladen, oude opgeslagen filters, knopmaten). Schermafbeeldingen iPhone licht/donker en desktop zelf beoordeeld.

## 1.1.0 — 11 december 2026: fase 2 en 3

**Fase 2: landelijke stuifzandinventarisatie**
- 1.342 stuifzandgebieden afgeleid uit open kaarten, met echte begrenzing (vereenvoudigd tot ca. 8 m):
  - Landelijke habitattypenkaarten Natura 2000 (BIJ12/NDVH): H2330 zandverstuivingen, H2310 stuifzandheiden, H2320 kraaiheibegroeiingen.
  - BRO Geomorfologische Kaart V2025-01 (WUR): L54 (stuifzandduinen met vlakten en laagten) en M54 (stuifzandvlakte). B58 "landduin" bewust weggelaten: volgens de legenda meestal een Laat-Pleistoceen duin, geen stuifzand.
  - Namen uit TOP10NL (geografische gebieden, anders "Stuifzand bij <plaats>"); gemeenten uit Bestuurlijke gebieden.
- Indeling: cat1 = ≥ 1 ha actief stuifzand (225), cat2 = begroeid (1.112), cat3 = grotendeels afgegraven/geëgaliseerd volgens de GMK (5).
- Hulshorsterzand, Kootwijkerzand en Loonse en Drunense Duinen kregen hun echte begrenzing.
- Script: `scripts/fase2/bouw_stuifzand.py` (herhaalbaar, ID's blijven vast). Uitleg: `docs/FASE2.md`.

**Fase 3: archeologische verdieping**
- Zes stuifzanden uitgewerkt: Hulshorsterzand, Kootwijkerzand, Loonse en Drunense Duinen, Wekeromse Zand, Aekingerzand, Drouwenerzand. 96 beweringen, 27 vindplaatsen, 57 vondsten, 50 nieuwe bronnen (vooral open DANS-rapporten).
- Elke bewering had een letterlijk citaat; `scripts/fase3/citaatcheck.py` haalde de bronnen opnieuw op en zocht de citaten terug. Wat niet terug te vinden was, is aangepast of weggelaten.
- Niet in de bronnen gevonden en dus niet opgenomen: Hamburgcultuur bij Drouwen; Laat-Paleolithicum op het Aekingerzand zelf (alleen "bij Appelscha", status O).
- Correcties: "700 ha Kootwijkerzand" (B-022 noemt dat niet meer) verwijderd; dode link B-019 vervangen door B-037.
- Nieuwe codes: culturen Vlaardingen, Michelsberg, Wikkeldraad (bron_nodig); vondsttypen bijl, dissel, bewerkt natuursteen.

**App**
- Kaart op canvas: ver uitgezoomd een stip per gebied (uitgewerkte gebieden groter), vanaf zoom 11 de vlakken; een geopend gebied altijd met zijn rand.
- Nieuwe kaartlaag: habitattypen duinen en stuifzand. Landvormenkaart gerepareerd (laagnaam bestond niet). Alle lagen getest.
- Versienummer, wijzigingen-venster (één keer na update, "Niet meer tonen"), update-bolletje op Over en knop "Nieuwe versie · bijwerken"; cache-busting `?v=`.
- Zoomknoppen en bronvermelding ook in donker; favicon (ook meegenomen in de publicatiestap).

**Getest**: `npm test` (validatie 0 fouten; Playwright op iPhone 13, Pixel 7, iPad, desktop + beheer, alles groen), schermafbeeldingen iPhone licht/donker.

## 1.0.0 — 11 december 2026
Fase 1: kaart, filters, legenda, gebiedspagina's, bronnenregister, beheeromgeving, tests.
