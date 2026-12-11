# Projectnotities voor Claude: Nederlandse Steentijdatlas

## Wat dit is
Interactieve atlas en kennisbank van het Nederlandse steentijdlandschap (Midden-Paleolithicum t/m Neolithicum). Eigenaar: Bob. Repo: `mailbvandongen-eng/steentijdatlas`.

**Bewust gescheiden van Detect (detectapp.nl).** Detect is een veldinstrument voor datagedreven zoeken; de atlas is een naslagwerk met bronverantwoording. Geen code of data delen via imports. Een eventuele koppeling later alleen als Detect-laag die `data/gebieden.geojson` van de gepubliceerde atlas leest.

## Lees eerst
- `docs/STATUS.md`: wat werkt, wat ongetest is, wat ontbreekt
- `docs/ROADMAP.md`: fase 2–5
- `docs/ARCHITECTUUR.md`: datamodel
- De oorspronkelijke opdracht staat samengevat in README.md (uitgangspunten)

## Harde regels
1. **Niets verzinnen**: geen vindplaats, vondst, datering, rapport of coördinaat zonder bron. Bij twijfel status `O` met toelichting.
2. Elke bewering: status (A/B/C/O), betrouwbaarheid, bron-ID's, eventueel onzekerheid.
3. Alle registraties blijven `registratie: "voorbeeld"` tot Bob of een deskundige ze controleert.
4. Kwetsbare vindplaatsen: `gevoelig: true` en alleen een gegeneraliseerde coördinaat in de openbare data.
5. Archeologie en paleontologie gescheiden; Levallois is een techniek, geen cultuur.
6. Geen backend, geen buildstap. Statische site (Leaflet, vanilla ES-modules).

## Werkwijze
- Na elke datawijziging: `npm run validate` (moet 0 fouten geven).
- Voor UI-wijzigingen: `npm run e2e` (Playwright; eenmalig `npx playwright install chromium`).
- Publicatie: push naar `main` → GitHub Actions (`.github/workflows/pages.yml`) valideert en publiceert naar GitHub Pages. Pages-bron moet op "GitHub Actions" staan.
- Na publicatie de live site controleren, vooral de PDOK-achtergrondkaarten en WMS-lagen in `data/lagen.json` (status nog "ongetest"; zet op "getest" als ze werken).

## Openstaande eerste taken
1. Live site controleren (kaarttegels, WMS-lagen) en `lagen.json` bijwerken.
2. Te verifiëren bronnen afwerken (lijst in docs/STATUS.md).
3. Fase 2 starten: stuifzandbegrenzingen (H2330, Geomorfologische Kaart) als vlakken importeren.
