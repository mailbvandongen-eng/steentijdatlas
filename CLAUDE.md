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
4. Staat de ligging van een vindplaats in een openbare, vrij toegankelijke bron, dan mag hij op de kaart, met bronvermelding en nauwkeurigheid. Generaliseren alleen als de bron zelf de ligging afschermt. Nooit raden of afleiden; ARCHIS achter inlog is niet openbaar. (regel Bob 12-12-2026; `gevoelig: true` alleen dan, met een gegeneraliseerde coördinaat.)
5. Archeologie en paleontologie gescheiden; Levallois is een techniek, geen cultuur.
6. Geen backend, geen buildstap. Statische site (Leaflet, vanilla ES-modules).

## Indeling (sinds 1.3.0, Bobs wens: volledige schermen)
- Telefoon (≤ 800 px): óf de kaart over het hele scherm, óf een volledige pagina (`.werk[data-scherm]`). Tabbalk onderin. Nooit een onderblad, sleepvenster of half scherm terugbrengen.
- Op de kaart alleen: zoekbalk + filterknop bovenin, kaartknoppen rechts, legenda als compact blok achter een knop, vast kaartje onderin na een tik op een gebied.
- Groepsspelden (1.19.2): spelden die elkaar op het scherm raken (< 46 px) zijn één neutrale groep met aantal (`hergroepeer()` in js/app.js, klasse `kgroep`; `groep` is al de klapkaart in lijsten). Tik = inzoomen. Een geselecteerd gebied staat altijd los; vanaf zoom 13 geen groepen. Spelden gaan via `speldLijst`, niet direct naar `gebiedLaag`. De laadmeting wacht op `.speld` of `.kgroep`.
- Elk scherm heeft een adres: `#kaart`, `#kaart-<id>` (kaartje), `#gebied-<id>`, `#gebieden`, `#zoeken`, `#filters`, `#lagen`, `#bronnen`, `#bron-<id>` (bronpagina), `#over`. De terugknop gebruikt de browsergeschiedenis.
- Desktop/iPad (> 800 px): bovenbalk met tabs en een vast zijpaneel links naast de kaart (geen overlap).

## Snel laden en offline (sinds 1.4.0)
- `data/gebieden.geojson` is de enige bron (beheer, scripts). De site laadt `data/gebieden-kern.geojson` en daarna `data/gebieden-vlakken.json` en `data/gebieden-details.json` (beweringen, tijdlijn, ligging met bronnen; `laadDetails` in js/data.js, pagina's wachten via `metDetails` in app.js). Na elke wijziging van gebieden.geojson: `npm run kaartbestanden` (validate faalt anders).
- **Laadvolgorde (1.19.1):** eerst alleen `classificatie`, `gebieden-kern`, `provincies`, `lagen` (de preloads in index.html), spelden meteen. Daarna `laadBijlagen` (vindplaatsen, vondsten, bronnen, wijzigingen, foto's; in js/data.js `BIJLAGEN`, in de eerste kaart leeg), dan vlakken en details. Pagina's die bijlagen of details nodig hebben wachten via `metDetails(opnieuw, pagina, alleenBijlagen)`; een periode- of vondsttypefilter houdt `tekenGebieden` vast tot de bijlagen er zijn (geen flikkering); `#kaart-VP-…` bij koude start wacht (`vpWacht`). Nieuw bestand dat de eerste kaart niet nodig heeft: niet preloaden, in `BIJLAGEN` zetten. Meten: iPhone 13, 4G 1,6 Mbit/s, 150 ms, CPU 4x, gzip-server, koude cache, tot `.speld` zichtbaar is (3,01 s sinds 1.19.2, was 3,14 s; niet slechter maken).
- **Licht/donker (Bob 13-12-2026):** standaard altijd licht (Esri lichtgrijs), ook als de telefoon donker is; donker alleen via de maan/zon-knop bij de kaartknoppen. Keuze in localStorage `steentijdatlas.thema`; `data-theme` en `theme-color` worden vóór de eerste weergave gezet door een inline script in index.html en beheer.html. Geen `prefers-color-scheme` meer in CSS of JS; nieuwe donkere stijlen onder `:root[data-theme=dark]`.
- `sw.js`: cache per versie, versie uit `sw.js?v=` (door app-update.js uit release-notes.js). Nooit vanzelf herladen. Nieuwe bestanden die de app nodig heeft offline: toevoegen aan `SCHIL` of `DATA` in sw.js én aan de `cp`-regel in `.github/workflows/pages.yml`.
- Iconen opnieuw maken: `CHROMIUM_PAD=/usr/bin/chromium node scripts/iconen.mjs` (uit het favicon-ontwerp).

## Werkwijze
- Na elke datawijziging: `npm run validate` (moet 0 fouten geven).
- Voor UI-wijzigingen: `npm run e2e` (Playwright; eenmalig `npx playwright install chromium`).
- Publicatie: push naar `main` → GitHub Actions (`.github/workflows/pages.yml`) valideert en publiceert naar GitHub Pages. Pages-bron moet op "GitHub Actions" staan.
- Achtergrondkaart (1.10.0): standaard Esri lichtgrijs uit `data/lagen.json` (`labelUrl`, `donkerUrl`, `donkerLabelUrl`, `maxNativeZoom` 16). Labels in pane `basislabels` (z 450). Opslag: `basis` + `basisBewust`; alleen een keuze in Kaartlagen telt als bewust. Esri-tegels zonder Leaflets plus-lighter (CSS `[data-basis-id^=esri]`), anders lichte naden bij halve zoom.
- Na publicatie de live site controleren, vooral de PDOK-achtergrondkaarten en WMS-lagen in `data/lagen.json` (status nog "ongetest"; zet op "getest" als ze werken).
- Bewaking: `npm run bewaak` (scripts/bewaak.mjs) controleert alle bron-URL's en kaartlagen. Draait elke maandag 03:23 via de systemd-timer `steentijdatlas-bewaking` op de thuisserver (kopie in `systemd/`; installeren: kopiëren naar /etc/systemd/system, `systemctl enable --now steentijdatlas-bewaking.timer`). Fout → na 10 min opnieuw, blijft het mis → issue met label `storing`, weer goed → issue dicht. Niet via GitHub Actions: Nederlandse kaartdiensten zijn vanaf GitHub (VS) soms niet bereikbaar. Werkt een link echt niet meer en is er geen nieuwe plek: zet in bronnen.json `"linkStatus": {"werkt": false, "gecontroleerd": "JJJJ-MM-DD"}` (de app toont dan "link werkt niet"); nooit een vervangende bron verzinnen. Archisarchief.cultureelerfgoed.nl heeft een verkeerd certificaat: gebruik de documentpagina op cultureelerfgoed.nl/documenten of de DOI.
  - Controleren: `systemctl list-timers | grep steentijd` (volgende run), `systemctl status steentijdatlas-bewaking.service` (laatste uitslag). Service draait `node scripts/bewaak.mjs --meld --uit werk/bewaking.json` in /root/apps/steentijdatlas; rapport in `werk/bewaking.json`.
  - Met de hand starten: `systemctl start steentijdatlas-bewaking.service` (met melding) of `npm run bewaak` (alleen rapport).
- Beheer-CSV van bronnen: `linkStatus` gaat mee als kolommen `link_werkt` (ja/nee) en `link_gecontroleerd` (JJJJ-MM-DD).

## Foto's (1.6.0)
- Alleen echte foto's met een vrije licentie (Wikimedia Commons). Keuzes staan in `scripts/afbeeldingen/haal.py` (KEUZES); draai `python3 -I scripts/afbeeldingen/haal.py` om `img/` en `data/afbeeldingen.json` opnieuw te maken. Maker en licentie komen uit Commons zelf.
- Gebiedsfoto: alleen als titel/beschrijving/categorie echt dat gebied noemen. Liever geen foto dan een verkeerde. Gebieden met `locatie.gevoelig` (ligging afgeschermd door de bron) nooit (validatie weigert het).
- Vondsttype-foto: voorbeeld van het type (bij voorkeur Nederlands of Noordwest-Europees museumstuk), in beeld gelabeld "Voorbeeld van dit type".
- `img/` moet in de publicatiestap (`pages.yml`) staan; de service worker bewaart bekeken foto's (cache-eerst).

## Versie en publicatie
- Versienummer staat alleen in `js/release-notes.js` (bovenste item). Bij een nieuwe versie ook `?v=` in index.html, beheer.html, js/app.js, js/beheer.js en package.json gelijk zetten (de test controleert dat).
- Tests lokaal zonder eigen Playwright-browser: `CHROMIUM_PAD=/usr/bin/chromium npm test`.
- Fase 2/3-scripts: zie docs/FASE2.md. **Meldingenbestand (1.17.0, ARCHIS 2 sinds 1.19.0): zie docs/MELDINGEN.md.** Bronnen in volgorde van voorrang: ARCHIS 2 (`meldingen.py archis2`, DANS Archis versie 2, RCE 2002–2015, CC0 1.0, doi 10.17026/DANS-Z59-VTS9) boven ARCHIS 1 (`meldingen.py archis1`, 2002, CC BY-SA 4.0) boven rapportbijlagen (`meldingen.py haal`); dan `meldingen.py snijd`, `werkbestand.py ...`, `citaatcheck.py werk/fase3` (hele map, ook `aanvullen/`), `importeer.py`, `aanvullen.py`, `werkbestand.py --wachtrij`. Fase 3 per gebied: onderzoek in `werk/fase3/<GB-id>.json` (niet in git; kopie in /root/gisdata/steentijd/werk-fase3), `python3 scripts/fase3/citaatcheck.py werk/fase3`, dan `python3 scripts/fase3/importeer.py`, `npm run kaartbestanden`, `npm run validate`.
- **Volgorde fase 3 (Bob 12-12-2026):** eerst alle actieve stuifzanden (cat1), per zes, volgens `docs/wachtrij-actief-stuifzand.json` (bovenste open gebieden mét bronnen uitwerken; daarna status bijwerken). Daarna alleen plekken waar echt zand op de kaart ligt: `docs/wachtrij-zandzichtbaar.json` (87 gebieden met minstens 0,5 ha zand volgens TOP10NL, gemaakt met `python3 -I scripts/fase2/zandzichtbaar.py haal|reken|wachtrij`; werkbestanden met `werkbestand.py --zand`). **Overige categorie-2-gebieden zonder zichtbaar zand niet uitwerken** (Bob 12-12-2026). Doorzocht zonder resultaat = DANS (naam in metadata + volledige tekst van de gevonden pdf's) én een webzoekopdracht; zet status `doorzocht-niets` met datum en draai `python3 scripts/fase3/doorzocht.py` (open vraag + samenvatting). Liggingscitaten apart nalopen (citaatcheck controleert alleen beweringen en vondsten). Foto: regel in `scripts/afbeeldingen/haal.py` (KEUZES), daarna `python3 -I scripts/afbeeldingen/haal.py`; foto altijd zelf bekijken (geen infobord of bord).
- Ligging van vindplaatsen (regel Bob 12-12-2026): leg de plek vast zoals de openbare bron die geeft, in `ligging` (`tekst`, `nauwkeurigheid`: exact / ca. 100 m / ca. 500 m / ca. 1 km / alleen gebied, `bronnen` met `citaat` of `figuur` + `pagina`, bij meerdere punten `labels`). Geometrie: Point of MultiPoint, of `null` bij 'alleen gebied'. Coördinaat alleen als de bron die noemt (ook een kaartfiguur met RD-raster mag, afgelezen; figuur + pagina vastleggen), of als de bron een afstand en richting geeft vanaf een coördinaat die in dezelfde bron staat (dan ruime nauwkeurigheid, ca. 500 m of ca. 1 km); verder nooit raden of afleiden. In `werk/fase3/*.json` mag een vindplaats `coordinaat_rd` [x, y] of `punten_rd` [[label, x, y], …] hebben; `importeer.py` rekent om naar WGS84 en zet `labels` en het liggingscitaat. Citaten controleren tegen de bron (zoals citaatcheck.py). ARCHIS achter inlog telt niet als openbaar. `gevoelig` alleen als de bron de ligging zelf weglaat of afschermt.

- Vindplaatsen op de kaart (1.7.0): ruitjes vanaf zoom 11 (`VP_ZOOM` in js/app.js) en altijd binnen een geopend gebied; cirkel = nauwkeurigheid (100 m alleen bij de gekozen vindplaats). Adres `#kaart-VP-xxxx` (telefoon: kaartje; desktop: gebiedspagina met de vindplaats gemarkeerd). Laag "Vindplaatsen" in Kaartlagen, standaard aan; filters periode/bewijs/vondsttype gelden ook voor de punten.
- **Vindplaatsen tekenen (1.19.3):** kleine zachte ruit (9 px, statuskleur, dunne lichte rand; gekozen 12 px met accentring). Alleen het aangetikte punt heeft een nauwkeurigheidscirkel (lichte vulling, dunne ononderbroken rand); bij een MultiPoint-vindplaats alleen het aangetikte deelpunt (adres `#kaart-VP-0012_3`, `vpDeel` in app.js, label in het kaartje), de andere punten lichten zacht mee (`.mee`). Na een tik schuift de kaart mee (`schuifBoven`/`doelPunt` in app.js: punt en cirkel boven het kaartje, onder de zoekbalk, rechts van de knoppen, zonder te zoomen); bij een deeplink vliegt de kaart er met dezelfde berekening heen (`vliegDoel`).
- **Kaartlaag ARCHIS steentijd, heel Nederland (1.20.0):** `data/archis-steentijd.json` (kolomsgewijs, 31.129 meldingen, 317 KB gzip; `scripts/fase3/archis_laag.py`, zie docs/MELDINGEN.md) en `js/archis.js` (eigen canvas-laag). Standaard uit; aanzetten in Kaartlagen haalt pas dan code en gegevens op (geen opslag van de keuze); uitzetten geeft het geheugen vrij (test met WeakRef `window.__archisWeak`). Onder zoom 10 groepen van 60 px met teller, vanaf zoom 10 losse punten. Tik op een punt: vast kaartje (telefoon, `#kaartje[data-archis]`) of popup (desktop) met periode, soort vondst, meldingnummer, bron (DOI, licentie) en een link naar het gebied waarin het punt ligt. Filters periode en vondsttype gelden ook hier. Nooit namen van vinders/melders in het bestand. Service worker: bestand en code worden na de eerste keer aanzetten vanzelf bewaard (niet in `SCHIL`/`DATA`, bewust).
- **Aantal vindplaatsen per gebied (1.19.3):** geen grens meer; `werkbestand.py` neemt alle ARCHIS-1/2-treffers (standaard `--max` 0). `werkbestand.py --samenvattingen` zet de zin over het aantal waarnemingen in de samenvattingen recht.

## Openstaande eerste taken (oud, fase 1)
1. ~~Live site controleren en `lagen.json` bijwerken~~ (gedaan 1.1.0).
2. Te verifiëren bronnen afwerken (lijst in docs/STATUS.md).
3. ~~Fase 2~~ (gedaan 1.1.0). ~~HGN 1900 voor categorie 3~~ (gedaan 1.9.0, `scripts/fase2/bouw_hgn1900.py`, draai na `bouw_stuifzand.py`). Volgende: fase 3 voor meer stuifzanden.
