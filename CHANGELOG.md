# Changelog Steentijdatlas

## 1.21.0 — 13 december 2026: landelijke Archeologische Monumentenkaart, tikzones, startweergave
- **Bron:** AMK 2014 van de RCE, open WFS `https://data.geo.cultureelerfgoed.nl/openbaar/wfs`, laag `openbaar:Archeologische_Monumentenkaart_2014` (13.010 terreinen, RD). Metadata op data.overheid.nl (dataset 80257, uitgegeven en gewijzigd 18-7-2014): licentie **CC BY 4.0**; de RCE houdt de AMK sinds 2014 niet meer bij (statisch bestand). Detect gebruikt dezelfde laag (`amk_monumenten_full.topojson`, ook 13.010 terreinen, bestand van 30-10-2026, geen aparte bronvermelding in Detect); de atlas gebruikt de originele WFS (`scripts/fase3/amk_landelijk.py haal`). Velden: monumentnummer, toponiem, kwaliteitswaarde (zeer hoge / hoge archeologische waarde / archeologische waarde), soort en periode (`txt_label`), omschrijving. Een veld voor wettelijke bescherming zit niet in deze laag: de atlas noemt alleen de kwaliteitswaarde.
- **Steentijdterrein:** in soort en periode staat Paleolithicum, Mesolithicum of Neolithicum (2.736 terreinen), of alleen de omschrijving noemt zo'n periode of de steentijd (220 extra): **2.956 van de 13.010 terreinen**.
- **Snijden** (`amk_landelijk.py snijd`, alle 228 actieve stuifzanden en de 87 gebieden met zichtbaar zand, binnen het vlak of op ≤ 100 m): actief 210 treffers (174 terreinen, 72 gebieden, 142 binnen het vlak), zichtbaar zand 33 treffers (32 terreinen, 20 gebieden, 26 binnen het vlak).
- **Verwerkt** (`amk_landelijk.py werkbestand`, daarna `importeer.py` en `aanvullen.py`): **233 terreinen als vindplaats in 88 gebieden** (10 nieuw uitgewerkt, 78 aangevuld; 4 gebieden hadden al al hun terreinen in de atlas). Actieve stuifzanden: 7 nieuw (Gebergten, Zeven Kolken, Gastelsche Heide, Dwingeloosche Heide, Cyriasische Veld, de stuifzanden bij Pesse en Eursinge) en 61 aangevuld met 200 terreinen (De Strubben-Kniphorstbosch +29, Holtingerveld +18, Balloërveld +12, Strabrechtse Heide, Gasterse Duinen en Uffelterveen elk +7). Zichtbaar zand: 3 nieuw (Pijnenburg, Treekerduinen, Heidebloem) en 17 aangevuld met 33 terreinen (Korte Duinen +6, Heumensche Bosch +4). De open vraag "geen steentijdvondsten gevonden" verdween waar iets is gevonden. Wachtrijen bijgewerkt (notitie "AMK landelijk 2026-12-13"); actieve stuifzanden nog zonder uitwerking: 47 open, 37 doorzocht-niets, 3 later (was 50, 40, 4); zichtbaar zand nog open: 37.
- **Wat staat er per terrein:** een bewering (status A als soort en periode in de AMK helemaal in de steentijd liggen, anders O met de reden: periode breed of alleen in de omschrijving) met monumentnummer, soort en periode, waarde en de eerste zin van de omschrijving tussen aanhalingstekens; citaat (soort en periode + zin) in het werkbestand, gecontroleerd tegen precies dat terrein; een vindplaats met het middelpunt van het terrein (centroïde, of een punt binnen het vlak als de centroïde erbuiten valt) en de nauwkeurigheid naar de grootte (halve lengte van de omhullende rechthoek ≤ 70 m: ca. 100 m; ≤ 400 m: ca. 500 m; ≤ 800 m: ca. 1 km; groter: alleen gebied, geen punt). Geen vondsten: de AMK noemt geen artefacten per soort. Bron één keer als B-162 (CC BY 4.0), pagina = `AMK-<monumentnummer>`. Terreinen die al in de atlas stonden (AMK-nummers uit Drenthe en Overijssel, 1.18.0) zijn overgeslagen.
- **Tikzones:** vindplaatsen hadden een tikvak van 30 px, de ARCHIS-punten een straal van 20 px. Nu 44 × 44 px (onzichtbaar; de stip blijft 9 px) en straal 22 px. Liggen zones over elkaar, dan wint het punt het dichtst bij de tik (`dichtstePunt()` in js/app.js; ARCHIS deed dat al). Scripttikken zonder coördinaat kiezen het aangetikte punt zelf.
- **Startweergave (Bob):** de kaart start op hetzelfde niveau als Detect: centrum [5.1214, 52.0907] (lon, lat), zoom 8 (Detect: src/hooks/useMap.ts); deeplinks gaan voor; de knop "Heel Nederland" is ongewijzigd.
- **Scripts:** nieuw `scripts/fase3/amk_landelijk.py` (haal, snijd, werkbestand, wachtrij); `citaatcheck.py` controleert AMK-citaten tegen het ene terrein; `aanvullen.py` kent 'alleen gebied' zonder punt en ronde-markering `aanvulling-1.21.0` (oude werkbestanden naar `werk/fase3/aanvullen/ronde-1.19.3/`); `importeer.py` datum 13-12.
- **Tests (e2e, 4 profielen):** start op zoom 8 en centrum Utrecht, deeplink wint, Heel Nederland werkt; tikzone ≥ 44 px met stip ≤ 14 px; twee vindplaatsen met overlappende zones: elke tik kiest het eigen punt; ARCHIS-punt kiest op 21 px. Citaatcheck: 0 niet gevonden.
- **Laadtijd** (meetscript, iPhone 13, 4G 1,6 Mbit/s, 150 ms, CPU 4x, 5 runs, afwisselend met 1.20.1): 1.20.1 mediaan 3,02 en 3,05 s, 1.21.0 3,11 en 3,15 s (de startweergave zelf maakt geen verschil: met de oude passende weergave 3,13 s). Oorzaak: de 10 nieuw uitgewerkte gebieden hebben hun begrenzing in het kernbestand (+6 KB gzip, de vlakken zijn evenveel kleiner). Dat is ca. 0,07 s trager dan 1.20.1 (3,04 s). Verbeterrichting: begrenzingen van alle gebieden uit het kernbestand halen (spelden staan op `punt`), nu niet gedaan om niets om te gooien.
- **Testwijzigingen:** de test "tik op de kaart sluit het kaartje" zoekt nu meerdere lege punten (bij sterk inzoomen kan een gebiedsvlak onder het eerste punt liggen); en groepsspelden worden ook samengevoegd als alleen de hoeken van hun vakken elkaar raken (de startweergave toonde zo'n geval).
- **Niet getest:** op een echte iPhone.

## 1.20.1 — 13 december 2026: stippen in plaats van ruitjes
- **Wat:** vindplaatsen (9 px, gekozen 12 px met accentring) en de punten van de laag ARCHIS steentijd zijn ronde stippen; zelfde kleuren, grootte en dunne lichte rand. Legenda bijgewerkt. Gebiedsspelden (20 px, dikke witte rand) en groepsspelden ongewijzigd; stippen blijven daarvan te onderscheiden door formaat en rand.
- **Tests:** e2e controleert nu ronde vorm (border-radius 50%, geen rotatie).
- **Toets:** schermafbeelding iPhone 13 bij De Zanding, luchtfoto en lichtgrijs.

## 1.20.0 — 13 december 2026: kaartlaag ARCHIS steentijd (heel Nederland)
- **Wat:** nieuwe kaartlaag in Kaartlagen, standaard uit: alle ARCHIS-1- en ARCHIS-2-meldingen met een steentijdvondst en een bruikbare coördinaat, los van de gebieden. **31.129 meldingen** (30.573 ARCHIS 2, 556 alleen in ARCHIS 1), zelfde keuze als de treffers: ARCHIS 2 gaat voor, kilometerhokken en ronde hokpunten vallen weg, rapportregels niet. 1.298 punten liggen in het vlak van een gebied (link naar dat gebied in het kaartje).
- **Bestand:** `data/archis-steentijd.json`, kolomsgewijs (lat/lon in 1e-5 graad als verschil, meldingnummer, bron, periodebitmasker, periodecombinatie, soortenmasker, gebied). 1,0 MB, **317 KB gzip**. Geen namen van vinders of melders, geen toponiemen, geen beschrijvingen. Gemaakt door `scripts/fase3/archis_laag.py` (zie docs/MELDINGEN.md). Niet in de service-worker-lijst: wordt pas na de eerste keer aanzetten bewaard (offline daarna beschikbaar).
- **Tekenen:** eigen canvas-laag (`js/archis.js`, dynamisch geladen). Onder zoom 10 groepen (vaste cellen van 60 px, rustige blauwgrijze cirkels met teller), vanaf zoom 10 losse kleine ruitjes. Tik op een groep zoomt in; tik op een punt geeft het vaste kaartje (telefoon) of een popup (desktop): periode, soort vondst, meldingnummer, bron met DOI en licentie (ARCHIS 2 CC0 1.0, ARCHIS 1 CC BY-SA 4.0), nauwkeurigheidscirkel van ca. 100 m, en een link naar het gebied. De filters periode en vondsttype gelden ook voor deze laag. Bronvermelding komt in de kaartvermelding (©) en in de legenda. De keuze wordt niet bewaard.
- **Meting** (iPhone 13, 4G 1,6 Mbit/s, 150 ms, CPU 4x): laadtijd tot spelden zonder de laag **3,08 s** (zelfde sessie: 1.19.2 3,09 s; er is bij het opstarten niets bijgekomen). Laag aanzetten tot getekend: **2,1 s** (ca. 0,5 MB overdracht incl. code); tekenen heel Nederland 36–40 ms, ingezoomd (750 punten) 9–21 ms. Geheugen: de gegevens (ca. 1,5 MB aan arrays) zijn na uitzetten door de GC opgeruimd (test met WeakRef).
- **Tests (e2e, 4 profielen):** standaard uit (0 aanvragen, geen canvas), aanzetten = 2 aanvragen, groepen met teller, tik op groep, ingezoomd losse punten, tik op punt → kaartje/popup met nummer, bron en licentie, geen namen, filter Mesolithicum (753 → 41), uit = alles weg en geheugen vrij; gegevenscontrole van het bestand (kolommen, gebieden, licenties).
- Schermafbeeldingen iPhone 13 bij Harskampsche Zand, lichtgrijs, luchtfoto en donker.

## 1.19.3 — 13 december 2026: één cirkel, rustiger punten, alle ARCHIS-meldingen per gebied
- **Klacht Bob (De Zanding, luchtfoto):** tik op één ruitje zette zes gestippelde cirkels aan; zwarte ruitjes met harde zwarte ringen; het kaartje onderin viel half over het punt.
- **Eén cirkel:** alleen het aangetikte punt heeft zijn nauwkeurigheidscirkel; bij een MultiPoint-vindplaats alleen het aangetikte deelpunt (adres `#kaart-VP-0096_3`, het label van het deelpunt staat in het kaartje). De andere punten van die vindplaats lichten zacht mee, zonder cirkel. Cirkels van ca. 500 m/1 km voor alle punten zijn vervallen.
- **Rustiger tekenen:** ruit 9 px met statuskleur (A accent, rest grijs) en dunne lichte rand (was 12 px, zwart vlak met witte en zwarte rand); gekozen punt 12 px met accentring. Cirkel: lichte vulling (12 %) met dunne ononderbroken rand (was gestippeld). Legenda bijgewerkt. Gecontroleerd op Esri lichtgrijs, luchtfoto, licht en donker.
- **Kaart schuift mee:** na een tik (punt of gebied) pant de kaart zonder te zoomen tot het punt en zijn cirkel boven het kaartje staan (hoogte van het kaartje gemeten; onder de zoekbalk en links van de kaartknoppen); deeplinks vliegen met dezelfde berekening.
- **Grens weg:** `werkbestand.py --max` heeft standaard geen grens meer (voorheen 8 nieuw, 5 aanvullen). Alle ARCHIS-1/2-meldingen binnen het vlak of ≤ 100 m zijn opgenomen: **vindplaatsen 824 → 1.144 (+320 in 26 gebieden, o.a. De Strubben-Kniphorstbosch +30, Harskampsche Zand +20, Gasterse Duinen +18), vondsten 1.872 → 2.641**, bronnen 160 → 159 (een bron zonder gebruik verwijderd; `werkbestand.py` neemt alleen gebruikte bronnen op). Nieuwe stap `werkbestand.py --samenvattingen`: de zin over het aantal waarnemingen klopt weer met treffers.csv en de vindplaatsen (50 samenvattingen bijgewerkt). Citaatcheck over werk/fase3: 4.997 ok, 0 niet gevonden.
- **Beheer-werkkopie:** de grens van 2,5 MB in localStorage werd door de groei overschreden; vindplaatsen en vondsten worden nu alleen bewaard als ze afwijken van data/ (zoals gebieden al deden). Oude opslag blijft leesbaar.
- **Laadtijd:** 3,08 s (1.19.2: 3,09 s in dezelfde sessie); de vindplaatsen laden na de spelden.
- **Tests:** één cirkel na tik (ook MultiPoint, tweede deelpunt), symboolgrootte en rand, cirkel zonder streepjes, punt en cirkel boven het kaartje (bounding boxes), gebied boven het kaartje, samenvattingen en aantal vindplaatsen.

## 1.19.2 — 13 december 2026: rustige overzichtskaart met groepen
- **Probleem:** met ~190 uitgewerkte gebieden lagen de spelden ver uitgezoomd (Drenthe, Veluwe, Brabant) over elkaar tot onleesbare trossen.
- **Groepsspelden (eigen code, geen nieuwe bibliotheek; `hergroepeer()` in js/app.js):** spelden die elkaar op het scherm raken (middelpunten < 46 px) worden één neutrale ronde speld met het aantal (donker op licht, licht op donker; vak 44 px). Samenvoegen herhaalt tot geen twee groepen elkaar meer raken. Tik (of Enter) zoomt in tot de leden uit elkaar liggen (`flyTo`, minstens één zoomniveau dieper). Opnieuw groeperen na elke zoom, filterwijziging en selectie. Vanaf zoom 13 geen groepen meer. Een geselecteerd gebied (deeplink, tik, Op de kaart) staat altijd los. Vlakken, stippen, vindplaats-ruitjes en de gevoelige cirkels zijn niet veranderd. `data-spelden` op #kaartvlak = totaal aantal uitgewerkte gebieden (voor tests).
- **Laadtijd** (zelfde meting, tot spelden of groepen zichtbaar zijn; 5 runs): voor 3,13 s, na **3,01 s** (minder spelden in het DOM).
- **Tests (tests/e2e.mjs, 4 profielen):** losse + gegroepeerde spelden = alle 191; op heel Nederland geen overlappende spelden/groepen; groep ≥ 44 px en tik zoomt in; een gebied dat in een groep zit staat na deeplink los en gemarkeerd. Bestaande tests tikken nu eerst groepen open tot er losse spelden zijn.
- Schermafbeeldingen iPhone 13 (licht, echte Esri-tegels): heel Nederland 6 groepen (88, 49, 41, 6, 5, 2), ingezoomd Drenthe losse spelden met namen.

## 1.19.1 — 13 december 2026: sneller starten, standaard licht, tien citaten nagelopen
- **Laadtijd** (iPhone 13, 4G-emulatie 1,6 Mbit/s, 150 ms, processor 4x trager, gzip-server, koude cache, tot de spelden zichtbaar zijn; mediaan van 3, `/tmp/sta/laad2.mjs`): **voor 4,08 s, na 3,14 s** (doel was 3,6 s). Geen gegevens of scherpte ingeleverd.
  - De eerste kaart laadt nu alleen `classificatie`, `gebieden-kern`, `provincies` en `lagen`. `vindplaatsen.geojson`, `vondsten.json`, `bronnen.json`, `wijzigingen.json` en `afbeeldingen.json` (samen ca. 125 KB gzip) zijn uit de preloads in index.html gehaald en laden pas na het eerste scherm (`laadBijlagen` in js/data.js, `bijlagenLaden` in js/app.js); daarna volgen de begrenzingen en de details.
  - Tot de bijlagen er zijn: spelden staan er al; pagina's die vondsten, bronnen of foto's nodig hebben (gebied, bronnen, lijst, zoeken, filters, Over) tonen kort "Laden…" en tekenen zichzelf daarna (`metDetails`, uitgebreid). Een filter op periode of vondsttype (heeft de vondsten nodig) houdt het tekenen van de gebieden vast tot de bijlagen er zijn: eerst niets, dan meteen de juiste gebieden, geen tussenstand. Deeplink `#kaart-VP-…` bij koude start wacht en opent daarna alsnog (met vlucht naar het punt); `#kaart-GB-…` krijgt daarna zijn aantallen en foto.
  - Regressietests (tests/e2e.mjs): spelden vóór de bijlagen, periodefilter Mesolithicum na laden (104 gebieden, geen flikkering), deeplink naar vindplaats bij koude start.
- **Standaard licht, donker alleen via knop (opdracht Bob 13-12).** De atlas volgt niet meer de donkere stand van de telefoon (alle `prefers-color-scheme`-regels uit css/atlas.css). Een inline script in index.html (en beheer.html) zet `data-theme` en `theme-color` vóór de eerste weergave, dus geen flits. Knop met maan/zon (Lucide, 44 px) onder de legendaknop; keuze in localStorage `steentijdatlas.thema`, blijft bij updates. Wie systeem-donker had en nooit koos, krijgt licht. Donker is ongewijzigd (Esri donkergrijs + donker thema). Tests: standaard licht bij colorScheme dark, knop, bewaard na herladen, geen flits.
- **Tien citaten die citaatcheck niet meer vond (alle werk/fase3, niet op de site):**
  - Kootwijkerzand (5: drie beweringen, twee vondsten) en Loonse en Drunense Duinen (2): de tekst staat letterlijk in de bron; alleen de cache van citaatcheck bevatte voor Heidinga 1984 (njgjournal.nl) en Louwe Kooijmans & De Ridder 2010 (hdl.handle.net/1887/83209) de landingspagina in plaats van de pdf. Pdf's opnieuw opgehaald (njgjournal.nl/index.php/njg/article/download/13310/19988; scholarlypublications.universiteitleiden.nl/download/1887/83209/1) en alle citaten teruggevonden, ongewijzigd. Bij Loonse en Drunense Duinen (RAAP-rapport, datafile 2963651, tabel 2.1) breekt de pdf de tabelcel "vuursteenfragmenten" af over twee regels ("vuursteenfr" + "agmenten"); citaatcheck vindt dat nu ook (zeldzaamste splitsing in `cellen_in_tekst`). Tekst ongewijzigd; regel handmatig nagelezen in de pdf (p. 30).
  - Hunebed D52a (1, ligging): de Wikipedia-pagina is nog dezelfde zin ("D52a is een verdwenen hunebed in het Wapserveld bij Diever, dat in 1735 werd gesloopt"), maar toont de coördinaat nu als 52° 52 ′ 20 ″ NB, 6° 17 ′ 29 ″ OL (paginagegevens: 52,8723 / 6,29141); het citaat bevatte een zelf geschreven "(coördinaat 52.8723, 6.29141389)". Citaat nu letterlijk: zin [...] graden-minuten-seconden. Geen archieflink nodig (pagina niet verdwenen). De punt staat op ca. 100 m, wat bij het verschil van ca. 9 m past.
  - Drouwenerzand (2): beide pagina's en de gebiedsanalyse-pdf zeggen nog hetzelfde. Het citaat uit de pdf miste het regelnummer dat pdftotext midden in de zin zet ("verdween de 20 plantengroei"); nu "verdween de [...] plantengroei". De aanhalingen uit natura2000.nl begonnen met het label "natura2000.nl:" dat niet in de bron staat; nu als "[natura2000.nl]" buiten het citaat. Alle zinnen teruggevonden op de huidige pagina (o.a. "In 1905 werd begonnen met de beteugeling…", "In 1975 kwam het gebied in beheer bij Stichting Het Drentse Landschap", "in 1981 begonnen met begrazing"). Geen Wayback nodig.
  - Uitkomst: citaatcheck 0 niet gevonden (3.588 ok, 12 tabelcellen, 10 verdeeld over bronnen, 57 berekend). Geen bewering of vondst in de atlas hoefde te veranderen.
- Aangepast: `scripts/fase3/citaatcheck.py` (afgebroken tabelwoorden). Werkbestanden (niet in git) aangepast in werk/fase3 en de kopie /root/gisdata/steentijd/werk-fase3; de pdf's staan in de bronnencache onder de landingspagina-adressen (oude pagina's in /root/gisdata/steentijd/bronnen-oud).
- Niet getest op een echte iPhone.

## 1.19.0 — 12 december 2026: ARCHIS 2 en gebieden met zichtbaar zand
- **ARCHIS versie 2 als bron** (RCE, periode 2002–2015, DANS doi 10.17026/DANS-Z59-VTS9, CC0 1.0, 86 bestanden, ca. 1,1 GB). Alleen de tabellen `waarnemingen`, `vondsten`, `plaatsen` en `cg_ref_codes` zijn opgehaald (ca. 100 MB; de rest, waaronder de tabellen met namen en adressen, niet) na lezing van de metadata-pdf's. Nieuwe stap `meldingen.py archis2`: 31.985 waarnemingen met een steentijdvondst (beginperiode PALEO/MESO/NEO); 14.065 daarvan stonden niet in ARCHIS 1. Vuursteen zonder periode komt in ARCHIS 2 niet voor. Aantal 9999 = onbekend. Geen namen of persoons-id's gelezen of bewaard. In `snijd` gaat ARCHIS 2 voor: zelfde waarnemingnummer in ARCHIS 1 vervalt (bron blijft genoteerd); 17.756 dubbele regels samengevoegd. Weggelaten: 1.412 waarnemingen waarvan ARCHIS 1 alleen het kilometerhok kende of waarvan x en y een rond hokpunt zijn (de dataset heeft geen precisiekolom). Nu 34.937 unieke meldingen (30.573 ARCHIS 2 met steentijd).
- **Ligging**: RD-coördinaat uit de bron; de bron geeft geen nauwkeurigheid, de atlas houdt `ca. 100 m` aan en zegt dat bij elke vindplaats. Status O bij een brede of onzekere periode, A bij begin en einde in dezelfde steentijdperiode; letterlijke tabelrij als citaat (zonder de kolommen met personen).
- **Opnieuw gesneden met alle vlakken** (cat1, uitgewerkt en de 87 gebieden met zichtbaar zand; binnen of op ten hoogste 100 m): 1.283 treffers in 188 gebieden (was 916 in 129), waarvan 1.223 uit ARCHIS 2.
- **Actieve stuifzanden**: 5 van de 9 open, later of doorzocht-niets-gebieden met een treffer uitgewerkt (Rozendaalsche Zand, Trimunt, Noordlaarderbosch, Schoonloër Strubben, Stuifzand bij Blijham; "geen steentijdvondsten"-vraag vervallen). De andere 4 (Bosserheide, Boswachterij Ruinen noordelijk deel, De Moere, Witte Veen) hebben binnen 100 m alleen sporen (grondspoor, ophoging), geen vondst. Wachtrij nu: 121 uitgewerkt, 50 open, 40 doorzocht-niets, 4 later.
- **Zichtbaar zand** (Bobs regel: na de actieve stuifzanden alleen plekken met echt zand op de kaart): van de 87 gebieden (176 ha) zijn er 47 uitgewerkt (45 nieuw, 2 waren al uitgewerkt); 40 hebben geen steentijdvondst binnen 100 m (open, notitie). Per gebied maximaal 8 meldingen; de samenvatting noemt het totaal en hoeveel ha zand TOP10NL toont, met een berekende bewering (status C) en TOP10NL als bron (Kadaster, collectie `terrein_vlak` bijgewerkt 4-11-2026, opgehaald 12-12-2026, **licentie CC BY 4.0 volgens de PDOK-landingspagina**; de eerdere notitie in `werk/zandzichtbaar/LEESMIJ.md` noemde CC0, dat is gecorrigeerd). Overige categorie-2-gebieden zonder zichtbaar zand: niet uitgewerkt (Bobs regel), alleen geteld (1.114 gebieden).
- **Aangevuld**: 57 al uitgewerkte gebieden kregen samen 160 nieuwe ARCHIS-2-vindplaatsen (maximaal 5 per gebied, nummers die al in de atlas stonden zijn overgeslagen); de samenvatting noemt het totaal aantal waarnemingen in beide ARCHIS-databases.
- Nu 824 vindplaatsen (was 509), 1.872 vondsten (was 1.208), 159 bronnen (ARCHIS 2 waarnemingen en vondsten, TOP10NL zand).
- **citaatcheck.py hersteld**: crashte op een werkbestand zonder `bronnen`; loopt nu over de hele `werk/fase3` (ook `aanvullen/`), meldt overgeslagen bestanden, controleert ARCHIS-2-rijen (delen in volgorde in dezelfde rij), berekende gegevens (TOP10NL, RCE-middelpunt) apart, en probeert voor oudere werkbestanden ook de kolomvolgorde van tabellen en citaatdelen uit meerdere bronnen. Uitslag over 289 werkbestanden: 3.584 citaten letterlijk teruggevonden, 16 via tabelcellen of verdeeld over bronnen, 56 berekend, **10 niet terug te vinden**: Kootwijkerzand (GB-0002: 3 beweringen en 2 vondsten; de Leidse publicatie en het NJG-artikel zijn niet als tekst op te halen), Loonse en Drunense Duinen (GB-0003: een bewering en een vondst over de veldkartering bij Udenhout), het liggingscitaat van hunebed D52a (GB-0102; de Wikipedia-pagina is gewijzigd) en twee beweringen van het Drouwenerzand (Natura 2000-pagina's gewijzigd). Alle tien stammen uit de eerste rondes; niets in de ARCHIS-rondes. Deze citaten zijn niet verwijderd: ze zijn bij het schrijven gecontroleerd, maar de bron is nu niet meer na te lopen.
- **Laadtijd**: gemeten zoals bij 1.17.0 (iPhone 13, 4G-emulatie 1,6 Mbit/s, 150 ms, processor 4x trager, gzip-server, koude cache, spelden zichtbaar): **vóór 3,6 s, na 4,1 s**. Het kernbestand werd 28 KB (gzip) groter doordat 50 gebieden nu uitgewerkt zijn (hun begrenzing staat in de kern), en vindplaatsen.geojson en vondsten.json zijn samen 33 KB (gzip) groter. Verplaatst naar het details-bestand: de samenvatting (kern 20 KB gzip kleiner) en per periode opmerking, betrouwbaarheid en bronnen (kern nu 283 KB gzip, was 315). Meer kan alleen met aanpassing van de app (vindplaatsen en vondsten pas na het eerste scherm laden, of spelden uit het punt tekenen); dat valt buiten deze versie.
- Beheer-werkkopie: onder de opslaggrens (bestaande test groen).
- Geen UI-code aangepast, behalve het versienummer en één regel op de Over-pagina (licentie ARCHIS 2).
- Scripts toegevoegd: `scripts/fase2/zandzichtbaar.py`, `scripts/fase3/{_gezamenlijk,amk_nabij,dans_pdf_tekst,dans_trefwoord,dans_vak,drenthe_amk_haal,rce_nabij}.py` (zoekroutes uit ronde 8, verhuisd uit een tijdelijke map).

## 1.18.0 — 12 december 2026: actieve stuifzanden, ronde 8
- Eén gebied uitgewerkt: **Boswachterij Schoonloo** (GB-0793). De open kaartlaag "Archeologische monumentenkaart (AMK)" van de provincie Drenthe (kaartportaal, monument 2051, Elp, Zwarte Water / Elpermeer) beschrijft een terrein van hoge archeologische waarde met sporen van bewoning uit het Laat-Paleolithicum en het Mesolithicum en een vrij groot aantal vuurstenen artefacten. Het terrein (ca. 2,7 ha) overlapt het stuifzandvlak (afstand 0 m; ca. 1,1 ha erbinnen). Ligging: punt in het midden van het terrein, nauwkeurigheid ca. 500 m. Status A (middel) voor de bewering en de periodes; de vondst zelf status O (geen aantallen, periode niet per stuk). Citaatcheck: 4 van 4 teruggevonden (ook het liggingscitaat). De licentie staat niet op de dienst zelf; dat staat in de bronopmerking.
- **Het streefaantal van zes is niet gehaald.** Van de 62 open gebieden hadden de rijksmonumenten (PDOK, RCE) binnen 100 m geen archeologisch monument, en de AMK-lagen van Overijssel en Drenthe gaven alleen Schoonloo (de grafheuvels bij Pesse/Eursinge hebben geen steentijddatering in de bron). Algemene beschrijvingen zonder specifieke vondsten (bijvoorbeeld "bekende steentijdvindplaatsen in het Wekeromse Zand") tellen niet. Liever één echte dan zes zwakke.
- Nieuwe vindroute: DANS-datasets hebben een RD-coördinaat (`dansSpatialPointX/Y`) en zijn daarop te zoeken met een vak rond het vlak (+250 m). Voor alle 62 gebieden zijn zo 89 datasets gevonden, de pdf's gelezen en op steentijd bekeken. Resultaat: bijna alles zijn bureau- en booronderzoeken zonder vondst in het vlak; zonder coördinaten van de genoemde ARCHIS-waarnemingen is de ligging niet vast te stellen.
- Vijf doorzocht zonder resultaat (DANS-naam, DANS-rapporten bij het vlak, AMK/rijksmonument binnen 100 m, webzoekopdracht): Sahara (Ommen), Krolsbergen, Kremboong, Teesselinksveld, Molenduinen.
- Vijf op "later" met notitie in de wachtrij: Noetseleres (vondstmelding 2699101100, Neolithicum, ca. 100 m van Holterweg 88), Noordlaarderbosch (AMK-terrein met Paleolithicum, Mesolithicum en Neolithicum ten oosten van het bos), Schoonloër Strubben (waarnemingen 401910 en 214742), Hart van Drenthe/Boswachterij Grolloo (waarnemingen 214742 en 214748), Zeven Kolken (algemeen over het Wekeromse Zand).
- Geen foto's (geen foto van de plek gevonden; twijfel is geen foto). Geen UI-code aangepast, alleen versienummers en release-notes.
- Wachtrij: 51 actieve stuifzanden open, 42 doorzocht-niets, 6 later, 116 uitgewerkt. Nu 509 vindplaatsen, 1.208 vondsten, 156 bronnen.

## 1.17.0 — 12 december 2026: actieve stuifzanden, ronde 7 (meldingenbestand)
- Nieuw herhaalbaar script `scripts/fase3/meldingen.py` (documentatie: `docs/MELDINGEN.md`): zoekt via de DANS-API open rapporten, haalt tabelregels met meldingnummer en RD-coördinaten uit de pdf's (met bron, pagina en de regel als citaat), ontdubbelt op meldingnummer en snijdt alle steentijdmeldingen met de vlakken van alle categorie-1-gebieden en de al uitgewerkte gebieden (binnen het vlak of op ten hoogste 100 m). Uitvoer: `meldingen.csv` en `treffers.csv`. Daarbij `scripts/fase3/werkbestand.py`: treffers naar werkbestanden voor importeer.py en aanvullen.py, en de wachtrij bijwerken.
- Rapportroute: 4.883 open pdf's als kandidaat gevonden met 493 zoekvragen (regio's, gemeenten, gebiedsnamen); 4.891 rapporten verwerkt (4.844 gelezen, 47 niet op te halen). Maar 38 rapporten hadden een tabel met meldingnummer en RD-coördinaten (2.544 regels, vooral RAAP 4966, RAAP 5083 en de beleidskaart van Aa en Hunze); in bijna alle andere staan de ARCHIS-waarnemingen in lopende tekst zonder coördinaten. Deze route gaf 30 treffers in 11 gebieden, allemaal al bekend uit ronde 6 of aanvullingen.
- **Doorbraak: de open ARCHIS-1-database.** De DANS-dataset *Archis - versie 1* (Brandt & Wiemer 2002, doi 10.17026/DANS-ZAT-AZ7M, stand 1 juni 2002, open zonder inlog) bevat alle waarnemingen met RD-coördinaten en alle artefacten met ABR-codes als tekstbestanden. Nieuwe stap `meldingen.py archis1`: 18.285 waarnemingen met steentijdartefacten; samen met de rapportregels 20.708 unieke meldingen. Gesneden met de vlakken: 916 treffers in 129 gebieden. Alleen waarnemingsnummer, kaartblad, coördinaten, precisie, toponiem en artefactregels zijn gebruikt, geen namen van vinders of melders. Waarnemingen met alleen een kilometerhok (precisie 0) tellen niet mee. In de bron betekent aantal 9999 "niet geteld": dat staat als "aantal onbekend".
- 80 actieve stuifzanden uitgewerkt, met letterlijke bronregels als citaat (citaatcheck: 1.799 van 1.799 teruggevonden, ook de liggingscitaten; het script controleert die nu ook), vondsten als punten op de kaart (nauwkeurigheid ca. 100 m, exact bij ARCHIS-precisie 3). Per gebied de 8 dichtstbijzijnde meldingen (vondsten van vuursteen, steen en neolithisch aardewerk); de samenvatting noemt het totaal; de rest staat in `treffers.csv`. Periode breed of onzeker: status O. Waarnemingen met alleen sporen (ophogingen, graven) zonder vondsten zijn nog niet overgenomen. De open vraag "geen steentijdvondsten gevonden" verdween; nieuwe open vraag: nieuwere meldingen (na 2002) of rapporten.
  - **Eerder ten onrechte doorzocht-niets (41):** Quin (23 meldingen), Loozerheide (14), Nieuwe Heide (11), Stroesche Zand (11), Boschhuizerbergen (8), Spelderholt (7), Orvelterzand (6), Doornspijksche Heide (5), Gasselterveld, Planken Wambuis, Caitwickerzand, Het Reestdal, Kamperzand, Uddelsche Buurtveld (4 elk), Mepperdennen, Leggelderveld, Benderse Heide, Gertenkamp, Zuiderveld (Westerveld), Oosterveld, De Heetdelle, Hoog Buurlosche Heide, Kootwijkerduinen (3 elk), Hollandsche Veld, Nuilerveld, Zuursche Duinen, Oosterzand, Beerzerzand, Kraloërheide, Bedafsche Bergen, Brunstingerveld (2 elk), Ter Horsterzand, Geeserveld, Lheederzand, Berg en Dal, Dieverzand, Leuvenhorst, Paddenhoek, Echtenerzand, Junnerkoeland, Zilvense Heide (1 elk). Bij de Benderse Heide zijn de ARCHIS-waarnemingen 300055 en 300065 uit RAAP-notitie 1297 nu terug te vinden: ze liggen in dit vlak. Les: de snelle doorzoeking op naam is onbetrouwbaar; "niets in openbare bronnen gevonden" betekent hooguit "niet op naam gepubliceerd".
  - **Open (34) of later (5), nu uitgewerkt:** Weerter- en Budelerbergen (16), De Riegels (10), Stuifzand ten noordwesten van Aalden (8), Grote Zand (Midden-Drenthe) (7), Stuifzand bij Gastel (6), Boswachterij Gees, Zuid Hijkerzand, Gasselterdennen (4 elk), Noord Hijkerzand en nog 25 kleinere; Uffelterveen (27), Het Zand (Aa en Hunze) (11), Hijkerveld (9), Nieuw Milligsche Zand (8), Mosselsche Veld (1).
- 48 al uitgewerkte gebieden aangevuld met nieuwe meldingen (maximaal 5 per gebied), onder andere Kootwijkerzand, Loonse en Drunense Duinen, Harskampsche Zand, Wapserzand, Dwingelderveld, Weerterheide, Beekhuizerzand, Meinweg, Strabrechtse Heide, Holtingerveld, Lange Duinen, Hooge Stoep, Holtingerzand, De Strubben-Kniphorstbosch, Gasterse Duinen en Mantingerveld. Nummers die al in de atlas stonden (ook als 15.769) zijn overgeslagen.
- Wachtrij: 62 gebieden staan nog op "open", 37 op "doorzocht-niets" en 1 op "later" (geen melding binnen 100 m van het vlak in ARCHIS 1 en de verwerkte rapporten; notitie "meldingenbestand 2026-12-12"). Nu 508 vindplaatsen, 1.207 vondsten, 155 bronnen.
- Beperkingen: ARCHIS 1 is de stand van 2002; de dateringen zijn die van de melding en vaak een ruim bereik (status O); de vondsten zelf zijn niet opnieuw bekeken. De nauwkeurigheid van een punt is die van de bron; het stuifzandvlak is afgeleid uit landelijke kaarten.
- Aanpassingen aan de scripts: `citaatcheck.py` controleert ook liggingscitaten, leest platte tekst (latin-1) zonder HTML-filter en onthoudt grote bronnen; `aanvullen.py` gebruikt een markering per versie (`aanvulling-1.17.0`).
- Geen UI-code aangepast (alleen versienummers en de release-notes); in de tests twee drempels aangepast die van de data afhingen (`tests/e2e.mjs`: afgeleid testgebied nu GB-0158 want Beerzerzand is uitgewerkt; lijst actieve stuifzanden > 50 in plaats van > 100).
- **Beheer, opslaggrens (opgelost):** de werkkopie van de beheeromgeving bewaart gebieden die niet afwijken van `data/` niet meer (alleen hun id); gewijzigde of nieuwe gebieden gaan volledig mee, met hun eigen vlakken. Bij laden worden ze uit `data/` teruggezet. Exports (GeoJSON, JSON, CSV) blijven volledig. Past het toch niet, dan meldt de beheeromgeving dat. Werkkopie na een bronwijziging: 1,2 MB. Twee nieuwe tests ('werkkopie klein genoeg', 'na herladen: export bevat alle gebieden met vlakken, ongewijzigd'); de oude test is niet verzwakt. `js/csv.js`: bronnen.csv heeft nu ook de kolommen licentie, licentieUrl en bronvermelding (anders gingen die bij CSV-import verloren). Met uitdrukkelijke toestemming van Bob (beheer.js).
- **Licentie:** ARCHIS versie 1 (B-156 en B-157) staat in `data/bronnen.json` met licentie CC BY-SA 4.0, licentie-URL en bronvermelding "Brandt & Wiemer 2002, ARCHIS versie 1, DANS, CC BY-SA 4.0" (ook zichtbaar op de bronpagina). Over-pagina: één regel dat de gegevens hieruit ook onder CC BY-SA 4.0 vallen. README: alinea 'Licentie van de gegevens'.
- **Laadtijd (kern was 3,4 MB geworden):** nieuw bestand `data/gebieden-details.json` (2,0 MB, 95 KB gzip) met per gebied de beweringen, tijdlijn, open vragen, toestand, toegankelijkheid en de volledige ligging met bronnen. Het kernbestand is nu 1,5 MB (261 KB gzip, was 375 KB) en houdt `status_hoofd` (hoogste bewijsniveau, voor kleur en filter) en de nauwkeurigheid van de ligging. De site laadt de details na het eerste scherm; een gebied- of bronpagina die er eerder om vraagt, wacht kort ("Laden…") en tekent daarna. `scripts/validate.mjs` controleert dat kern + vlakken + details samen precies weer `gebieden.geojson` geven. Daarnaast begint index.html het laden van de gegevens meteen (`modulepreload` + `preload as=fetch`), in plaats van pas als app.js en data.js binnen zijn. `sw.js` bewaart de details ook offline; de `cp -r data`-regel in `pages.yml` neemt het bestand vanzelf mee. Scherpte niet ingeleverd: dezelfde gegevens, dezelfde vlakken.
  - Gemeten (iPhone 13, 4G-emulatie 1,6 Mbit/s, 150 ms vertraging, processor 4x trager, gzip-server, koude cache; spelden zichtbaar): **voor 4,8 en 5,4 s, na 3,6 en 3,6 s** (de 1.4.0-meting was 2,7 s, toen met veel minder gegevens). Alles getekend: voor 5,5 s, na 4,7 s. Vaste ondergrens nu: het kernbestand (261 KB gzip, vooral de coördinaten van 1.437 gebieden) en de verwerking van 1.437 stippen.
- Geen nieuwe bestanden anders dan `data/gebieden-details.json`; versie blijft 1.17.0 (nooit gepubliceerd; release-notes aangepast).

## 1.16.0 — 12 december 2026: actieve stuifzanden, ronde 6
- Correcties uit ronde 5:
  - **Benderse Heide**: RAAP-notitie 1297 noemt ARCHIS-waarnemingen 300055 en 300065 (vuursteen Paleolithicum-Mesolithicum) "ten oosten van de plangebieden 1 t/m 4 in een stuifzandvlakte", zonder coördinaten of kaart. Het vlak ligt ca. 250 m ten oosten van de plangebieden (RD 222.050-222.375 / 532.725-533.050), maar ook Dwingelderveld (ca. 500 m) en Stuifzand bij Ruinen (ca. 700 m) liggen in de buurt; de waarnemingen staan niet in open bronnen. Niet vast te stellen, dus niet uitgewerkt; notitie in de wachtrij bijgewerkt.
  - **Mantingerzand** (GB-0443): ARCHIS-vondstmelding 3173875100 uit bijlage 3 van RAAP 4966 ligt in het vlak (vuursteen: afslagen, kernen, klingen; Laat-Paleolithicum tot Mesolithicum, status O). Nieuw script `scripts/fase3/aanvullen.py` (werkbestand in `werk/fase3/aanvullen/`) voegt dit toe aan een al uitgewerkt gebied. De andere meldingen uit die bijlage liggen op 128 m of meer van het vlak.
- Nieuwe vindroute: de vondstmeldingen in bijlage 3 van twee RAAP-bureauonderzoeken (4966 en 5083, Beekdalen Zeegser Loopje, Taarlosche Diep, Anlooërdiepje en Amerdiep) met RD-coördinaten, gesneden met alle actieve stuifzanden (binnen 100 m). Het rapport Tusschenwater (RAAP 5284, 379 meldingen) gaf geen treffer.
- Vijf uitgewerkt, met letterlijke citaten (citaatcheck: 25/25 teruggevonden, plus 4/4 voor Mantingerzand; liggingscitaten 8/8 nagelopen, plus 1/1 voor Mantingerzand):
  - **Mooi Zeegse**: melding 1080066 (RAAP 5083), 16 afslagen, schrabber, 2 kernen, 4 brokken vuursteen, Paleolithicum-Neolithicum (status O), ca. 26 m buiten het vlak.
  - **Zeegserduinen** (eerder ten onrechte doorzocht-niets): melding 1080087 (57 m; 137 afslagen, 156 afval, 16 klingen, 8 kernen, 5 schrabbers, schaaf, B-spits Mesolithicum, periode MESO-IJZ), melding 1080191 (79 m; PALEO-NEO) en grafheuvel 1111488 in het vlak (Neolithicum-IJzertijd).
  - **Stuifzand bij Taarlo** (was "later"): melding 1068716 in het vlak (houtskool en vuursteen, PALEOL-NEO, status O) plus hunebed D15 op ca. 200 m.
  - **Stuifzand ten zuidwesten van Zuidlaren**: melding 1029180 (diabaas, Neolithicum, type onbekend, status O) op ca. 28 m. Zwakke uitwerking.
  - **Mantingerveld** (eerder doorzocht-niets): melding 3001895100 (RAAP 4966), stenen bijl (Fels-Rechteckbeil, Midden-Neolithicum tot Bronstijd, status O) op ca. 88 m. De vuursteenmelding op 70 m staat bij het Hullenzand en is hier niet gerekend. Zwakke uitwerking.
  - Een zesde gebied is niet gehaald: de rest van de wachtrij gaf geen vondst binnen of op ca. 100 m van een vlak (ook Uffelterveen, Hijkerveld en Stuifzand bij Stuifzand blijven op "later").
- Tien actieve stuifzanden doorzocht zonder resultaat (DANS-naam, geen rapport; webzoekopdracht): Leuvenhorst, Vierhoutensche Heide, Willemsbosch, De Heetdelle, Lheebroekerzand, Zwiggelterveld, Hoog Buurlosche Heide, Waterse Veld, Echtenerveld, Zilvense Heide.
- Geen nieuwe foto's (geen foto gevonden die de plek zelf toont; twijfel = geen foto).
- Les: ARCHIS-vondstmeldingen met RD-coördinaten in bijlagen van RAAP-bureauonderzoeken (wAARDEvol Drenthe-reeks) zijn de beste route; per rapport het hele bijlage-3-overzicht met de vlakken snijden in plaats van op naam zoeken.
- Wachtrij: 96 actieve stuifzanden nog open. Nu 114 vindplaatsen, 196 vondsten, 153 bronnen.

## 1.15.0 — 12 december 2026: actieve stuifzanden, ronde 5
- Zes uitgewerkt, met letterlijke citaten (citaatcheck: 24/24 teruggevonden; liggingscitaten: 3 RD-punten uit bijlage 3 en 1 locatiezin in de tekst nagelopen, 3 punten uit de RCE-open data):
  - **Hooge Stoep** (Gees): K. van der Kley, De Levende Natuur 43 (1939): amateurs vonden op de Hooge Stoep vuursteen en groeven op een plekje van enkele m2 veel werktuigen van rode vuursteen op (steelschrabbers, pijlspitsen, mesjes, stekers), toegeschreven aan het Laat-Paleolithicum ('type Zonhoven', verouderde naam); ook vermoedelijk neolithische messen en kernen (status O). Ligging alleen gebied (kaartje zonder coördinaten). Betrouwbaarheid laag.
  - **Hullenzand**, **Balingerzand** en **Spaarbankbosch (Hoogeveen)**: RAAP-rapport 4966 (Van der Veen & Van Popta 2021), bijlage 3, met de ARCHIS-vondstmeldingen en hun RD-coördinaten. Per gebied een melding in het stuifzandvlak: mesolithische vuursteen (afslagen, kernen, klingen, schrabber, spits; Hullenzand ook twee stukken Laat-Paleolithicum tot Mesolithicum, status O). Punten ca. 100 m (RD afgerond op 25 of 50 m).
  - **Uilenbergjes** (Hilversum): rijksmonument 45545, vier grafheuvels, Neolithicum en/of Bronstijd (status O), overlapt het gebied; rijksmonument 45546 ligt op ca. 200 m.
  - **Voorste Veen**: hunebed D10 (rijksmonument 45015, Neolithicum) ca. 20 m buiten het gebied; het hunebed staat ook bij de Gasterse Duinen.
- Veertien actieve stuifzanden doorzocht zonder resultaat: Worth-Rhederzand, Rheder- en Worth-Rhederheide, Gebergten, Ossendrechtse Duinen, Kootwijkerduinen, Bakelsbosch, Brunstingerveld (Grontmij-rapporten: alleen natuurlijke vuursteen), De Moraine, Dwingeloosche Heide, Deelense Zand, Heukelomsche Heide, Bergerheide (Bergen), Junnerkoeland (alleen een grafveld uit de Bronstijd/IJzertijd), Schoonloërveld.
- Op "later" gezet (kandidaten met ligging net buiten het vlak, werkbestanden in /root/gisdata/steentijd/werk-fase3/_later): Uffelterveen (bureauonderzoek Havelterberg noemt laat-paleolithische vondsten in het Uffelterveen, naar Jager 2013; rijksmonument 508040 op ca. 380 m), Stuifzand bij Taarlo (hunebed D15 op ca. 200 m), Mosselsche Veld (grafheuvel op ca. 360 m), Stuifzand bij Stuifzand (ARCHIS-melding 3024104100 met mesolithische/neolithische vuursteen op ca. 245 m), Hijkerveld.
- Aanwijzing: bij Benderse Heide (eerder doorzocht-niets) noemt RAAP-notitie 1297 ARCHIS-waarnemingen 300055 en 300065 (vuursteen Paleolithicum-Mesolithicum) in een stuifzandvlakte oostelijk van de plangebieden; waarschijnlijk dit stuifzand, nog uitzoeken. Ook staan de vondstmeldingen in RAAP 4966 bijlage 3 nog niet bij Mantingerzand (GB-0443).
- Les: de volgorde in de wachtrij (0 DANS-vermeldingen) zegt niets meer; werkzaam bleek: bijlagen met vondstmeldingen in landschapsrapporten (RAAP 4966) en de RCE-open data (rijksmonumenten binnen 300 m van het vlak).
- Foto: Hooge Stoep (Commons, CC BY-SA 4.0, bestandsbeschrijving noemt de Hooge Stoep). Geen foto voor de andere vijf (geen foto van die plek gevonden; 'Voorste Veen' op Commons is een ven bij Gasteren, twijfel).
- Wachtrij: 108 actieve stuifzanden nog open. Nu 105 vindplaatsen, 176 vondsten, 151 bronnen.

## 1.14.0 — 12 december 2026: actieve stuifzanden, ronde 4
- De wachtrij is op naam gesorteerd op "steentijdvermeldingen bij de naam in DANS". Bij de bovenste gebieden bleken dat bijna allemaal naamgenoten (Zuiderveld in Nijmegen, Oosterveld bij Norg, Berg en Dal bij Nijmegen, Molenheide bij Soerendonk). Die zijn dus niet uitgewerkt maar doorzocht-niets. Echte bronnen vonden we via het Hoge Veluwe-cluster.
- Zes uitgewerkt, met letterlijke citaten (citaatcheck: 31/31 teruggevonden; liggingscitaten 9/9):
  - **De Zanding** (Otterlo): amateurartikel van D. Vonhof met RD-coördinaten: Kremser-spits (Laat-Paleolithicum, status O voor cultuur), drie mesolithische trapezia, drie transversaalspitsen, twee neolithische spitsen, concentratie A II (22 knoopschrabbers) en A III. Betrouwbaarheid laag/middel: alles ligt op uitgestoven plekken, dateringen typologisch.
  - **Otterlose Zand**, **Pampelse Zand** en **De Hoge Veluwe**: Cultuurhistorische Visie NPDHV 2023: vuurstenen werktuigen in uitgestoven delen van het Pampelse en Otterlose Zand, volgens het park uit het Neolithicum. Zonder details; ligging alleen gebied.
  - **Mosselse Zand**: ARCHIS2-gegevens in een SOB-rapport over een vakantiepark (DANS XVP-6FHT): terrein met twee haardplaatsen en Gravette-spitsen (AMK 3268) en een opgraving met bewoningssporen; het rapport spreekt zichzelf tegen over de periode (tekst Mesolithicum, tabel Laat-Paleolithicum), status O.
  - **Holtingerzand** (Havelte): Voerman (De Levende Natuur 1937): werkplaats met ca. 700 werktuigjes in een stuifzandkuil, 1935-1936; Stapert (2005, De Steentijd van Nederland): de vindplaats gaf de Havelte Groep (Hamburgien II) zijn naam. Voermans Magdalénien-toeschrijving is verouderd.
- Vijftien actieve stuifzanden doorzocht zonder resultaat: Zuiderveld (Westerveld), Oosterveld (Midden-Drenthe), Het Reestdal, Berg en Dal (Ede), Molenheide (Heeze-Leende), Oosterzand, Westerveld (Tynaarlo), Beerzerzand, Boschhuizerbergen, Doornspijksche Heide, Kriekelareduinen, Quin, Paddenhoek, Gemeenteheide, Bosserheide (Bergen).
- Aanwijzing genoteerd: Hijkerveld (grafheuvelterrein ARCHIS 8612 ca. 500 m van een plangebied; ligging t.o.v. het stuifzand nog uitzoeken).
- Foto's (Commons, CC0/PD, plek in beschrijving gecontroleerd): Otterlose Zand, Pampelse Zand, Holtingerzand. Geen foto voor De Zanding (alleen een extreme panorama), Mosselse Zand en De Hoge Veluwe.
- Wachtrij: 133 actieve stuifzanden nog open. Nu 98 vindplaatsen, 162 vondsten, 148 bronnen.

## 1.13.0 — 12 december 2026: actieve stuifzanden, ronde 3
- Kandidaten ook gezocht via de open linked data van de RCE: archeologische rijksmonumenten met steentijdtermen (933) gesneden met de open actieve stuifzanden.
- Zes uitgewerkt, met letterlijke citaten (citaatcheck: 33/33 teruggevonden; liggingscitaten handmatig nagezocht):
  - **De Strubben-Kniphorstbosch** (Anloo): Hamburgcultuur (vier vindplaatsen, drie op verzoek van verzamelaars geheim → `gevoelig`), mesolithisch kernbijltje en pijlpunten bij het Boekweitenveentje, TRB-aardewerk, hunebedden D7 en D8, Enkelgrafcultuur (vijf graven), aanwijzingen Klokbeker (status O). Bron: NAR 7 (Jager 1988, kartering 1986) en rijksmonument 522161. Onderzoeksgebied = oefenterrein Anloo (238 ha), groter dan het stuifzand: als onzekerheid vermeld.
  - **Boswachterij Sleenerzand**: hunebed D49 (Papeloze Kerk, rijksmonument 45998, punt ca. 100 m, ca. 300 m buiten de stuifzandgrens), 34 grafheuvels (45999, Neolithicum–IJzertijd, status O), mesolithische vindplaats op de rand van een mogelijke pingoruïne (AMK 9582), mesolithische werktuigen in de landduinen (1989), vuursteen uit booronderzoek 2010 (RAAP 7544).
  - **Balloërveld**: oppervlaktevondsten Mesolithicum en Trechterbekercultuur, mesolithische vindplaatsen bij de pingoruïne (Transect-rapport 188, via Spek & Zomer).
  - **Gasterse Duinen**: hunebed D10 (rijksmonument 45015) en grafheuvels Neolithicum en/of Bronstijd (45014, 45032), punten ca. 100 m.
  - **Noorderduinen** (Steenbergen): hunebed D1 (rijksmonument 467460), punt ca. 100 m.
  - **Holtesch** (Hooghalen): veldkartering 2005 met vuursteen Mesolithicum–Bronstijd (klingen, schrabberfragment, afslagen) en klop-, wrijf- en maalsteen (RAAP 6377); perioden status O.
- Veertien actieve stuifzanden doorzocht zonder resultaat: Trimunt (afslagbijl komt van een akker), Mantingerveld (alleen wijdere omgeving), Dieverzand, Echtenerzand, Beerzerveld, Kraloërheide, Orvelterzand, Uddelsche Buurtveld, Rozendaalsche Zand, Kamperzand, De Pollen, Loozerheide, Bedafsche Bergen, Stroesche Zand (rijksmonument 45112 ligt grotendeels in het Kootwijksche Veld).
- Op "later": Nieuw Milligsche Zand (Plättbolzen-artikel in Notae Praehistoricae 44 staat achter een inlog), Het Zand (Aa en Hunze) (deels in rijksmonument 522161).
- Foto's: Balloërveld, Strubben-Kniphorstbosch, Gasterse Duinen, Noorderduinen (hunebed D1). Geen passende foto voor Sleenerzand en Holtesch.
- Wachtrij: 154 actieve stuifzanden nog open.

## 1.12.0 — 13 december 2026: actieve stuifzanden, ronde 2
- Zes uitgewerkt, met letterlijke citaten (citaatcheck: 26/26 teruggevonden):
  - **Weerterheide** (Weerter- en Budelerbergen): verspreide vuursteenvondsten Laat-Paleolithicum B t/m Neolithicum op het oefenterrein (BAAC V-11.0218, 2011); Federmesser, Ahrensburg, Mesolithicum en Midden-Neolithicum volgens Mildner (via RAM 209); afslag uit booronderzoek 2012 (BAAC V-12.0309). Punt: midden van het onderzochte terrein uit de RD-hoekpunten, ca. 1 km.
  - **Westerzand** (Havelte): atelier met werktuigjes die Voerman in 1933 raapte en aan het 'Magdalénien' toeschreef (De Levende Natuur 41, 1936); laag betrouwbaar, geen moderne herdeterminatie bekend.
  - **Cadettenkamp** (Teteringen): steentijdvindplaatsen in het Cadettenkamp (ErfgoedRapport Breda 5), AMK 4885 met Laat-Paleolithicum en Mesolithicum, vijf mesolithische waarnemingen; proefsleuf 2009 in het bos zelf leverde niets op (ErfgoedRapport Breda 35).
  - **Postiljon** (Laren): nederzetting van de Trechterbekercultuur, Midden-Neolithicum B (RAM 271), rijksmonument 45641 sinds 1983. Ligging uit het Rijksmonumentenregister (open linked data RCE), ca. 100 m.
  - **Lemelerberg**: alleen een losse vuurstenen dolk, Laat-Neolithicum t/m Midden-Bronstijd (RAAP 1573); periode status O.
  - **Heuvingerzand**: urn met een krans van twaalf pijlspitsen, ca. 1880 (Bezaan & Popping 1931); status O, datering onbekend.
- Veertien actieve stuifzanden doorzocht zonder resultaat (DANS-naam + volledige tekst van gevonden rapporten, webzoekopdracht): Steenbergeroosterveld, Zuursche Duinen, Spelderholt, Zinkgat, Gertenkamp, Benderse Heide, Molenveen, Leggelderveld, Gasselterveld (rapporten gaan over terreinen ca. 700 m buiten het stuifzand), Zeegserduinen, Langeloër Duinen, Lheederzand, Planken Wambuis, Caitwickerzand.
- Aanwijzingen genoteerd in de wachtrij (bovenaan): Trimunt (mesolithische afslagbijl), Mantingerveld, Holtesch, Nieuw Milligsche Zand (Plättbolzen).
- Foto's: Lemelerberg, Cadettenkamp. Geen passende foto voor Weerterheide, Westerzand, Postiljon, Heuvingerzand.
- Wachtrij: 176 actieve stuifzanden nog open.

## 1.11.0 — 12 december 2026: actieve stuifzanden, ronde 1
- Wachtrij voor alle actieve stuifzanden (categorie 1, 215 nog niet uitgewerkt): `docs/wachtrij-actief-stuifzand.json` (kopie in `werk/fase3/wachtrij.json`). Volgorde: eerst gebieden met aanwijzingen in bronnen, dan steentijdvermeldingen bij de naam in DANS-rapporten (metadata + volledige tekst van de gevonden pdf's), dan oppervlakte. Statussen: open / uitgewerkt / doorzocht-niets / later.
- Zes uitgewerkt, met letterlijke citaten (citaatcheck: 52/52 teruggevonden; liggingscitaten 13/13):
  - **Kootwijksche Veld**: kampje van de Hamburgcultuur bij Stroe (RAM 184, RCE 2010): 259 artefacten, 59 werktuigen, krombekstekers, Havelter-steelspitsen; exacte RD-coördinaat uit de bron.
  - **Lange Duinen** (Soest): vuursteenateliers, vooral mesolithisch (Bouwman 1934, De Levende Natuur); Hamburg- en Tjongervindplaatsen (ADC 4116); zeven mesolithische ateliers (gemeente Soest).
  - **Boshoverheide** (Weert): regelmatig vuursteen uit Laat-Paleolithicum, Mesolithicum en Neolithicum (RAM 209); microlieten (gebroeders Houben), verzameling Slenders.
  - **Zuiderheide** (Laren): grafheuvels 3 en 6 met EGK-beker en hamerbijl, klokbekergraven (koperen tongdolk, barnstenen knopen), klokbekerscherven op het stuifzand (RAM 271).
  - **Oirschotse Heide**: Ahrensburgvindplaats (AMK 1516/2989/3013, opgraving 1948, 2000 artefacten uit de stortgrond), AMK 2987 en 2990, mesolithisch AMK 1515 (BAAC V-22.0464, RAAP 1394).
  - **Schaopedobbe** (Elsloo): mesolithische bewoningssporen (CMA 8228, punt ca. 100 m) en vuursteen (De Steekproef 2010 en 2004).
- Dertien actieve stuifzanden doorzocht zonder resultaat (DANS + webzoekopdracht): open vraag "Geen steentijdvondsten gevonden in openbare bronnen (doorzocht 12-12-2026)" en een aangepaste samenvatting (`scripts/fase3/doorzocht.py`, herhaalbaar).
- Foto's (Commons, gecontroleerd op plek): Kootwijksche Veld, Lange Duinen, Boshoverheide, Zuiderheide, Oirschotse Heide, Schaopedobbe.
- `scripts/fase3/importeer.py` slaat bestanden zonder `gebied_id` over (wachtrij).

## 1.10.0 — 13 december 2026: Esri lichtgrijs als achtergrondkaart
- Standaard achtergrond is nu Esri World Light Gray (zoals Detect), met de labellaag World Light Gray Reference in een eigen laag (z-index 450): plaatsnamen boven de gebiedsvlakken, onder spelden en vindplaatsen. Tegels tot niveau 16, daarna vergroot (maxNativeZoom 16, zoals Detect). Naamsvermelding: "© Esri, HERE, Garmin, OpenStreetMap contributors en de GIS-community".
- Donker: Esri World Dark Gray (+ Reference) in plaats van de omgekeerde lichte kaart. Wisselt mee als het systeem van licht naar donker gaat.
- BRT grijs/pastel, luchtfoto en OSM blijven kiesbaar in Kaartlagen. Een bewuste keuze blijft staan (nieuw veld `basisBewust`); oude opslag met de vorige standaard (brt-grijs) gaat naar Esri, een andere oude keuze blijft.
- Naden: Leaflet legt tegels met `mix-blend-mode: plus-lighter`; bij halve zoomstappen gaf dat lichte lijnen op de Esri-kaart. Voor Esri gewoon over elkaar, met de zeekleur als ondergrond.
- Bewaking controleert ook de Esri-labellaag en de donkere variant (12/12 lagen werken).
- **Getest**: validatie 0 fouten; `npm test` twee keer groen, met nieuwe tests (Esri-basis + labellaag, laagvolgorde, donker = Dark Gray zonder omkeerfilter, oude opslag, bewuste keuze OSM/pastel blijft, naamsvermelding). Schermafbeeldingen iPhone 13 licht/donker (heel Nederland, Kootwijkerzand met punten).

## 1.9.2 — 12 december 2026: betere namen (reparatie)
- 169 namen van stuifzanden uit fase 2 aangepast. Weg: "Stuifzand bij Vught (Vught)" en andere herhalingen. Dubbele "Stuifzand bij <plaats>" heten nu naar hun ligging t.o.v. de woonplaats, berekend uit de kaart ("Stuifzand ten noorden van Bennekom", "Stuifzand ca. 2 km ten zuidwesten van Wezep", "Stuifzand tussen Bakel en Milheeze"); een echte TOP10NL-naam in meer gemeenten houdt de gemeente ("Molenheide (Laarbeek)"), in dezelfde gemeente het deel ("Lommerheide, noordelijk deel"). ID's, vlakken en gegevens ongewijzigd; uitgewerkte gebieden niet aangeraakt.
- Regel in `scripts/fase2/bouw_stuifzand.py` (`unieke_namen`, zelfde als HGN 1900), herhaalbaar; alleen namen opnieuw: `--alleen-namen`.
- Getest: validatie 0 fouten; `npm test` groen met regressietests (geen "bij X (X)", geen volgnummers, alle namen uniek).

## 1.9.1 — 12 december 2026: rustiger kaart
- Bronvermelding van de kaart op de telefoon compact achter een ©-knopje linksonder (44 px). Tik toont de volledige vermelding in een vast blok boven de tabbalk; tik op de kaart, schuiven of het kaartje sluit hem. Met het kaartje open staat er niets meer achter het kaartje. Desktop ongewijzigd.
- Dubbele namen bij verdwenen stuifzanden: geen volgnummers meer ("bij Deelen (Ede) 2"), maar de echte ligging t.o.v. de woonplaats, berekend uit de kaart: "ten noorden van Deelen", zo nodig met afstand ("ca. 3 km ten westen van Deelen"), "tussen Beekbergen en Ugchelen" of "noordelijk/zuidelijk deel" voor twee stukken vlak naast elkaar. ID's en verder alle gegevens ongewijzigd. In `scripts/fase2/bouw_hgn1900.py`, dus herhaalbaar.
- Getest: validatie 0 fouten; `npm test` groen met regressietests (©-knopje ≥ 44 px, bronvermelding boven de tabbalk, niets onder het kaartje, geen namen met volgnummer, unieke namen); schermafbeeldingen iPhone 13 licht en donker.



## 1.9.0 — 12 december 2026: stuifzand rond 1900 (HGN 1900)
- Nieuwe kaartlaag "Stuifzand rond 1900": 446 vlakken, samen ca. 14.450 ha kaal zand in het binnenland, uit Historisch Grondgebruik Nederland 1900 (Wageningen Environmental Research, CC BY 4.0). Laadt pas als je hem aanzet; in de legenda en met naamsvermelding.
- 84 verdwenen stuifzanden toegevoegd als categorie 3 (samen ca. 1.380 ha): rond 1900 open stuifzand, nu op geen enkele huidige kaart meer stuifzand. De vijf cat3-gebieden uit fase 2 blijven.
- Kust en rivier objectief verwijderd met de Geomorfologische Kaart (mariene landvormen, kustduinen, stuifdijken, afgegraven duinen; stukken binnen 1 km daarvan; zand buiten de GMK dicht bij zee of open water; fluviatiele landvormen). Zie docs/FASE2.md.
- Elk stuifzandgebied krijgt "Rond 1900: ca. X ha kaal stuifzand" en een automatische bewering met bron (B-115 HGN 1900, B-116 Alterra-rapport 573, met citaat p. 32 en de kanttekening over de verkenningsjaren 1880–1925, p. 15).
- Script: `scripts/fase2/bouw_hgn1900.py` (herhaalbaar, vaste ID's). Bewaakscript slaat lagen uit een eigen bestand over.
- Getest: validatie 0 fouten; `npm test` groen met nieuwe tests (laag aan/uit, legenda, naamsvermelding, cat3-gebied opent met bron HGN, telling cat3, geen kustduinen in de laag); schermafbeeldingen iPhone 13 licht en donker.

## 1.8.1 — 12 december 2026: filters duidelijker (spoedreparatie)
- Fout: alle perioden aantikken liet maar ~23 van de 1.353 gebieden zien. Elke gekozen periode filterde op gebieden mét die periode, dus "alles aan" verborg alle stuifzanden zonder bekende periode. Nu: alle perioden aan = geen periodefilter, en een nieuwe eerste knop "Alle".
- Opgeslagen filters van vóór 1.8.1 met alle perioden aan worden bij het openen rechtgezet.
- Gekozen filterknoppen zijn gevuld met de accentkleur en hebben een vinkje, in licht én donker (eerst zag je in donker niet wat aan stond). Filterknoppen 44 px hoog.
- De teller zegt kort "alleen gebieden met de gekozen periode" als een periodefilter aan staat.
- Getest: nieuwe regressietests (oude opslag genormaliseerd, alle perioden aan = alle gebieden, contrast gekozen/niet-gekozen in donker ≥ 3, vinkje, 44 px); `npm test` groen; schermafbeeldingen iPhone 13 licht en donker.

## 1.8.0 — 12 december 2026: liggingen aangevuld en zes gebieden extra uitgewerkt

**Liggingen** (17 van de 26 vindplaatsen zonder punt kregen een plek; 31 punten erbij):
- Afgelezen van kaartfiguren met RD-raster (ca. 100 m): Kootwijk 3 en 4 (rode stippen 13 en 14 op figuur 13 van RAAP 7988; bijlage 5 koppelt ze aan de opgravingen), Hulshorsterzand AMK 3222 (11 ARCHIS-waarnemingen op afb. 9 van ADC 1672; 43134 staat niet op de kaart), De Brand (waarnemingen 14386, 14387, 17833, 34886 en 34901 in AMK 4296 op afb. 6), Lutterzand (ster bij label 2701190100 op de waardenkaart van het Dinkeldal).
- Uit een afstand en richting bij een coördinaat in de bron: Drunen 34713 (1740 m ZO, ca. 1 km), Giersbergen 34766 (580 m ZO, administratieve coördinaat, ca. 1 km), Udenhout 2897309100 (500 m W, ca. 500 m), N261/AMK 4295 (binnen 500 m ten noorden van het plangebied), Harskamp AMK 3080 (vanaf 750 m O van schietbaan Golf), Wekerom 238 (180 m W van deelgebied B; 259/260/732/733 'in de directe nabijheid', ca. 1 km), Aekingerzand 1102740 (binnen 500 m van plangebied Terwisscha).
- Plangebied uit de bron: Giersbergen booronderzoek 2010, Drouwen Steenhopenweg 3 (hoekcoördinaten B-082). AMK 4292 alleen de zuidrand (ca. 1 km). Kasteellaan Loon op Zand: midden van de straat (PDOK), ca. 1 km.
- Niet gevonden (blijft 'alleen gebied'): Oppenheim 1929, vondsten Ten Pierick, Schelmeer, 'bij Appelscha', vuistbijl Drouwen, Celtic field De Vijfsprong, Maasvlakte 2, Geertjesgolf, Zeeland Ridges.
- Alle liggingscitaten teruggevonden in de bronnen.

**Fase 3: zes gebieden** (gekozen op beschikbare openbare bronnen; 35 beweringen, 13 vindplaatsen, 20 vondsten, 7 nieuwe bronnen; alle 55 citaten teruggevonden met citaatcheck):
- Strabrechtse Heide (GB-0138): RAAP-rapport 31 (1989) met 26 vindplaatsen en RD-coördinaten per vindplaats, RAAP-rapport 2902 (2014, 22 steentijdvindplaatsen). 21 vuursteenvindplaatsen op de kaart. Wommersom-kwartsiet, steker, kernstukje (Mesolithicum), bijlafslagen (Laat-Neolithicum).
- Dwingelderveld (GB-0106): Steekproefrapport 2006-08/17 met CAA-meldingen en RD-coördinaten: kling van de Hamburgcultuur, vier mesolithische meldingen, standvoetbeker.
- Holtingerveld (GB-0160): Steekproefrapport 2024-12/14, RAAP-notitie 3482 (2010), Steekproefrapport 2018-09/07 (Uffelterzand): spits van de Havelterberg (Midden-Paleolithicum), microlieten Holtingerhoek, AMK 9513/9542/9543, vuursteen in een begraven podzol.
- De Malpie (GB-0545), Meinweg (GB-0134), Geeneindsche Heide (GB-0270, Stiphoutse Bossen): RAAP-rapport 2942 (2016, oppervlaktekarteringen na plaggen), met RD-coördinaten per vondst. De Malpie: mesolithische vindplaats in stuifzand (Wommersom-kwartsiet) en neolithische bladspits.
- Afgevallen kandidaten: Gasselterveld (bronnen liggen 1,8 km buiten het stuifzandvlak), Elspeet I (ligging niet in een stuifzandvlak), Weerterheide (alleen negatieve booronderzoeken).
- Foto's (Commons, zelfde controle): Strabrechtse Heide, Dwingelderveld, Holtingerveld, De Malpie. Geen passende foto: Meinweg, Geeneindsche Heide.

**Getest:** `npm run validate` 0 fouten (10 bekende waarschuwingen); `npm test` groen (regressietest validatie omgezet naar VP-0015 omdat VP-0013 nu een ligging heeft; nieuwe tests voor de liggingen en de zes gebieden). Schermafbeeldingen iPhone 13 licht en donker van de twaalf gebieden uit 1.5.0 en 1.8.0 (gebiedspagina en kaart): geen overlap, geen horizontale overloop, geen scriptfouten.

## 1.7.0 — 12 december 2026: vindplaatsen op de kaart (Bob: "als het in openbare bronnen staat, mag het in de kaart, met vermelding")

**Regel** (CLAUDE.md regel 4, README, ARCHITECTUUR, BEHEER, Over-pagina): staat de ligging van een vindplaats in een openbare, vrij toegankelijke bron, dan mag hij op de kaart, met bronvermelding en nauwkeurigheid. Generaliseren alleen als de bron zelf de ligging afschermt. Nooit raden; ARCHIS achter inlog is niet openbaar.

**Data** (alle 41 vindplaatsen nagelopen; veld `ligging` = tekst, nauwkeurigheid, bronnen met citaat of figuur):
- Coördinaat uit de bron: Kootwijk 2 (centrumcoördinaat 182,70–465,90, Louwe Kooijmans & De Ridder 2010, p. 195); Drouwen AMK 12G-A73, hunebedden D19/D20 en het urnenveldterrein (RD-tabel in B-081); Wekeromse Zand deelgebied A (hoekcoördinaten B-090); Esbeek (hoekcoördinaten onderzoeksgebied RAM 243, p. 12).
- Afgelezen van figuur 13 van RAAP 7988 (kaart met RD-raster, ca. 2,6 m per pixel): 37 stippen inventarisatie Barneveld (vindplaatsen 37–75; 76–79 met onbekende periode weggelaten) en 8 ARCHIS-vindplaatsen (1, 3, 7, 18, 19, 20, 21, 32). Nauwkeurigheid ca. 100 m.
- Uit een beschrijving bij een coördinaat in de bron: Harskamp (185 m Z en ca. 1200 m W van schietbaan Golf), Beekhuizerzand (net ten noorden van RD 175,20/483,78).
- Bekende plek: Zandmotor en groeve Kwintelooijen (coördinaat Wikipedia).
- Alleen gebied (26): de bron geeft geen plek, alleen een kaartfiguur zonder raster, of een plek die niet op een open kaart staat (Schelmeer: volgens de bron >1 km NO van de administratieve ARCHIS-coördinaat). Assen: bron schermt de ligging af → blijft `gevoelig`.
- Alle citaten van liggingen teruggevonden in de bron (eigen controle naar het voorbeeld van citaatcheck.py).
- Esbeek (GB-0005) niet meer gegeneraliseerd.

**App**
- Vindplaatsen als ruitjes (gevuld = vondst met status A), vanaf zoom 11 en altijd binnen een geopend gebied; cirkel bij onzekere ligging (100 m alleen bij de gekozen vindplaats). Tik → vast kaartje met perioden/culturen, vondsten, nauwkeurigheid en bron (tik → bronpagina) en het gebied. Adres `#kaart-VP-xxxx`; desktop: gebiedspagina met de vindplaats gemarkeerd.
- Gebiedspagina: lijst "Vindplaatsen" met nauwkeurigheid, ligging en bron; knop "Op de kaart" per vindplaats met punt.
- Kaartlagen: "Vindplaatsen met ligging uit de bron", standaard aan (ook voor wie de oude, uitgezette instelling bewaarde). Teller op Kaartlagen telt alleen de landschapslagen. Legenda met ruitjes en cirkel. Filters (periode, bewijs, vondsttype) gelden ook voor de punten.
- Validatie: `ligging` verplicht; geen punt zonder bron of bij 'alleen gebied'; MultiPoint toegestaan; labels per punt. Beheer: nieuwe vindplaats zonder punt, teksten bij 'gevoelig' aangepast.

**Getest:** `npm run validate` 0 fouten (10 bekende waarschuwingen); `npm test` groen (nieuwe tests: geen punten uitgezoomd, punten bij gekozen vindplaats, cirkel, kaartje met bron → bronpagina, tik op punt, knop op gebiedspagina zoomt naar de 8 ARCHIS-punten, filter Neolithicum op punten, laag uit/aan, validatie weigert punt zonder bron; Esbeek/Assen-tests aangepast). Schermafbeeldingen iPhone 13 licht en donker.

## 1.6.0 — 12 december 2026: echte foto's (akkoord Bob: "Foto's en meer gebieden uitwerken")

**Foto's** (Wikimedia Commons, alleen vrije licenties; maker en licentie uit Commons zelf):
- 12 gebiedsfoto's: Hulshorsterzand, Kootwijkerzand, Loonse en Drunense Duinen, Kwintelooijen, Zandmotor (luchtfoto Rijkswaterstaat), Maasvlakte 2, Aekingerzand, Drouwenerzand, Wekeromse Zand, Beekhuizerzand, Lutterzand, Mantingerzand. Elke foto gecontroleerd op titel, beschrijving en categorie op Commons.
- Geen foto: Den Hout (status O, geen goede foto), Esbeek en Omgeving Assen (kwetsbaar: bewust geen foto), Geertjesgolf/Westplas, Zeeland Ridges, Harskampsche Zand, Wapserzand en Buurserzand (niets passends op Commons; Wapserzand alleen een onderduikershol, Buurserzand alleen een bord).
- 13 voorbeeldfoto's van vondsttypen: vuistbijl (Rhenen, RMO), keilmesser, kern (Maastricht-Belvédère), afslag, kling, spits en steker (Hamburgcultuur), schrabber, microliet (ook voor trapezium, segment, microkling), gepolijste bijl (Vriesland, RMO), aardewerk (Trechterbeker, Hunebedcentrum), harpoen (Maasvlakte, Museum Rotterdam), mammoet. Niet: Levallois (alleen tekeningen), bijl/dissel, berkenpek, megafauna; menselijke resten bewust niet.
- `data/afbeeldingen.json` + `img/` (WebP 400/800/1600 px, 4,3 MB); script `scripts/afbeeldingen/haal.py`.

**App**: foto van rand tot rand bovenaan de gebiedspagina (vaste verhouding 3:2, niets verspringt), naamsvermelding (maker · licentie) die naar Commons linkt, tik = volledig scherm met sluiten (kruisje, Escape of tik ernaast). Kleine foto op de kaartjes in de lijst en op het vaste kaartje bij een speld. Voorbeeldfoto in de vondstentabel, groot met "Voorbeeld van dit type". Over: lijst met herkomst van alle foto's. Lazy loading en srcset. Service worker: bekeken foto's uit de cache, ook offline. Zonder `afbeeldingen.json` werkt de atlas gewoon (vangnet). Oude lege sectie "Foto's en afbeeldingen" weg.

**Validatie**: elke foto heeft maker, bron, beschrijving, bestaand bestand en een licentie uit de lijst; foto van een kwetsbaar gebied = fout.

**Getest**: `npm run validate` (0 fouten), `CHROMIUM_PAD=/usr/bin/chromium npm test` groen, nieuwe tests: foto + naamsvermelding, geen verspringen bij traag laden, volledig scherm openen/sluiten (kruisje, Escape), voorbeeldlabel, kleine foto's in de lijst, Over-lijst, geen foto bij kwetsbare vindplaats, offline foto uit de cache, publicatiestap neemt img/ mee, validatie weigert foto zonder licentie/maker of van kwetsbaar gebied.

## 1.5.0 — 12 december 2026: fase 3, tweede zes stuifzanden (akkoord Bob: "Foto's en meer gebieden uitwerken")

**Gebieden** (bestaande fase 2-vlakken, nu `registratie: voorbeeld`):
- Beekhuizerzand (GB-0120): TRB-nederzetting Vroeg-Havelte, opgraving Leiden 1964 (Modderman, Bakker & Heidinga 1976, APL IX). 9 beweringen, 1 vindplaats, 7 vondsten.
- Harskampsche Zand (GB-0100): mesolithisch vuursteenafval en microlieten, vuurstenen mes (ARCHIS via RAAP-notitie 6306, 2018); militaire functie (ADC 2021). 7 beweringen, 3 vindplaatsen, 3 vondsten.
- Wapserzand (GB-0102): hunebed D52a met ca. 15.800 TRB-scherven, transversale spitsen, bijl (De Steekproef 2019); ligging uit Wikipedia. 5 beweringen, 1 vindplaats, 3 vondsten.
- Lutterzand (GB-0164): vuursteenvindplaats Lutterzand, ARCHIS 2701190100 (Sweco SWAR 2072, 2018). 4 beweringen, 1 vindplaats, 1 vondst.
- Mantingerzand (GB-0443): landschap, Franse kaart 1811–1813, heidereservaat 1921 (RAAP-rapport 4966). Geen steentijdvondsten in het zand zelf gevonden. 4 beweringen.
- Buurserzand (GB-0295): landschap en geschiedenis (Pratensis 2015; RAAP-rapport 1954). Geen steentijdvondsten gevonden. 3 beweringen.
- 9 nieuwe bronnen: B-099 t/m B-107.

**Werkwijze**: elk citaat met `scripts/fase3/citaatcheck.py` teruggevonden in de bron (51/51 ok), ook de citaten voor de ligging. Paginanummers zijn gecontroleerd tegen de pdf (bij APL IX de gedrukte pagina's, bij de rapporten pdf-pagina's).

**Ligging van vindplaatsen** (nieuwe regel Bob 12-12): elke nieuwe vindplaats heeft een veld `ligging` met de plek zoals de bron die geeft, de nauwkeurigheid (exact / ca. 100 m / ca. 500 m / alleen gebied) en de bron-ID's. Alleen een coördinaat als een openbare bron die noemt (D52a). Geen ligging geraden of afgeleid. `gevoelig` niet gezet: geen van de bronnen schermt de ligging af.

**Importscript**: `importeer.py` verwerkt nu ook bestaande fase 2-gebieden met eigen gegevens (`nieuw_gebied`) en schrijft `ligging`.

**Tests**: twee e2e-tests aangepast: klik op de eerste speld via het markericoon (spelden kunnen elkaar raken; Beekhuizerzand ligt dicht bij Hulshorsterzand) en de "afgeleid gebied"-test gebruikt nu GB-0104 (GB-0100 is uitgewerkt).

## 1.4.2 — 12 december 2026: reparatie beheer-CSV

- Beheer: `linkStatus` van bronnen ging verloren bij CSV-export → -import. Gaat nu mee als kolommen `link_werkt` (ja/nee) en `link_gecontroleerd`; een ongeldige waarde valt op in de voorcontrole. JSON-export had het al.
- Bewakingstimer nagekeken (volgende run maandag 14-12 03:23, juiste map) en beschreven in CLAUDE.md.
- Getest: `npm run validate` (0 fouten, 10 bekende waarschuwingen); rondgang van alle 96 bronnen door CSV zonder verschil; regressietest in tests/e2e.mjs (export → import → B-019 houdt "link werkt niet"); `npm test` twee keer achter elkaar.

## 1.4.1 — 12 december 2026: bronnen nagelopen en bewaakt

Waarom: gegevenskwaliteit en standaard §7 (apps met externe bronnen bewaken hun bronnen). Geen nieuwe gebieden, vondsten of teksten.

**Links gerepareerd** (alle 89 bron-URL's gecontroleerd)
- B-002: wees naar het PNAS-artikel (B-001). Nu naar RAM 276 bij de RCE; reeksnummer, auteurs en jaar uit het colofon.
- B-026 (RAM 243 Esbeek): archisarchief.cultureelerfgoed.nl geeft een certificaatfout (certificaat van een ander domein). Nu de documentpagina van de RCE; jaar 2017 uit het colofon.
- B-096: zelfde certificaatfout; nu de DOI (DANS).
- B-019 (After-LIFE plan Hulshorsterzand): 404 bij Natuurmonumenten. Het Internet Archive noemt een kopie (juni 2024), maar die liet zich niet openen; geen nieuwe plek gevonden → `linkStatus.werkt=false`, de app toont "link werkt niet".

**Aangevuld uit de bron zelf**
- B-004 auteurs (Schmidt, Rageot, Blessing & Tennie; Crossref). B-014 titel en pagina's (Crossref). B-007 titel en auteurs (pdf). B-016 auteurs, jaar 2005, nr. 17, p. 18–26 (tijdschriftgegevens). B-039 auteur, titel, jaar 1981 (CORE/Universiteit Leiden). B-040 titel, auteurs, jaar 2018, rapportnummer en DOI (pdf). Datums B-012 (26-2-2023), B-038 (12-2-2025), B-043 (12-10-2021) uit de pagina's.
- Niet te vinden en dus open gelaten: jaar B-069 en B-086 (staat niet in de pdf); geen online versie van B-051, B-052, B-053, B-058, B-059, B-097, B-098.
- B-039: de pdf weigert geautomatiseerde verzoeken; dat de genoemde groeven erin staan, is niet opnieuw nagelezen (vermeld bij de bron).

**Bewaking**
- `scripts/bewaak.mjs` (`npm run bewaak`): controleert alle bron-URL's en alle kaartlagen (één tegel of één WMS-kaartje) en schrijft een rapport. 403 (site weigert robots) telt als onzeker, niet als kapot.
- Systemd-timer op de thuisserver (`systemd/steentijdatlas-bewaking.timer`, elke maandag 03:23): `bewaak.mjs --meld`. Fout → na 10 minuten opnieuw; blijft het mis → GitHub-issue met label `storing` (zelfde route als de bobvindt-controle); alles weer goed → issue dicht. Eerst als GitHub Action geprobeerd: vanaf de Amerikaanse servers van GitHub gaf de habitatkaart (portaalnatuurenlandschap.nl) een time-out die er vanuit Nederland niet is, en `| tee` verborg de foutcode. Daarom vanaf de server in Nederland.
- Nieuw veld `linkStatus` (`werkt`, `gecontroleerd`) in bronnen.json; de app toont dan een rustig kenmerk "link werkt niet". Validate controleert het veld.
- Melding bij een kaartlaag die niet laadt: bij een geteste laag "laadt nu niet. Probeer het later opnieuw." (eerst stond er altijd "nog niet getest").

**Fout gerepareerd**: een lange link zonder spaties in een bronblok gaf horizontale overloop op de gebiedspagina (regressietest bestond al en sloeg aan).

**Getest**: validate 0 fouten (10 waarschuwingen: 7 bronnen zonder online versie, 2 zonder jaartal, B-019 link werkt niet); `tests/bewaak.test.mjs` met nep-server (13 controles); Playwright groen (333 controles, nieuw: B-002/archisarchief, kenmerk "link werkt niet" op bronpagina en lijst).

## 1.4.0 — 12 december 2026: beginscherm-app, sneller, gladder op de telefoon

Waarom: Bob: "Ontwikkel de rest van de nacht verder." Binnen het akkoord (bruikbaarheid en indeling; geen foto's, geen nieuwe gebieden).

- **Beginscherm-app:** `manifest.webmanifest` (Steentijdatlas / korte naam "Steentijd", standalone, relatieve start en scope, dus ook onder bobvindt.nl/steentijdatlas), apple-touch-icon 180 px en iconen 192/512 + maskable, gemaakt van het bestaande favicon (`scripts/iconen.mjs`). theme-color voor licht en donker, statusbalk "default".
- **Offline openen:** `sw.js`. Per versie een eigen cache (`steentijdatlas-<versie>`; versie uit het adres `sw.js?v=`, dat app-update.js uit release-notes.js haalt). Pagina en gegevens: netwerk eerst, cache als vangnet. Bestanden met `?v=`: uit de cache. De versiecontrole (`?t=`) gaat er altijd langs. Herlaadt nooit vanzelf; oude caches worden bij het overnemen opgeruimd; localStorage blijft. Kaarttegels en beheer.html blijven buiten de service worker.
- **Sneller laden:** `data/gebieden.geojson` blijft de enige bron, maar de site laadt eerst `data/gebieden-kern.geojson` (142 KB gzip: alle gebieden met eigenschappen, afgeleide vlakken zonder begrenzing maar met bbox en stip) en daarna op de achtergrond `data/gebieden-vlakken.json` (572 KB gzip, begrenzingen ongewijzigd). Gemaakt met `npm run kaartbestanden`; `npm run validate` faalt als ze niet gelijk lopen. Gemeten (trage 4G 1,6 Mbit/s, 150 ms, CPU ×4, gzip): spelden na 2,7 s in plaats van 5,9 s. Geen scherpte ingeleverd.
- **Namen binnen beeld:** een naam die rechts achter de kaartknoppen zou vallen, staat links van zijn speld.
- **Kaartje en schaalbalk:** de schaalbalk verdwijnt zolang het kaartje open is.
- **Gebiedspagina:** "Ligging" met korte bronknopjes (B-044) in plaats van lange verwijzingen; knopjes bovenaan om direct naar Tijdlijn, Vondsten of Bronnen te gaan (alleen als er meer dan één is).
- **Bronnen:** compacte lijst (titel, ID, auteur en jaar, soort, aantal gebieden), zoeken en soort op één regel, teller. Tik op een bron = eigen pagina (`#bron-<id>`) met "Open de bron" en de gebieden die hem gebruiken; terug werkt (ook vanaf een gebiedspagina).
- **Terugknop** noemt het scherm waar je echt naartoe gaat (bijv. "Zoeken").
- **Kaartlagen:** teller op de knop met het aantal lagen dat aan staat; gekozen lagen gemarkeerd op de lagenpagina.
- **Getest:** `npm run validate` 0 fouten; `CHROMIUM_PAD=/usr/bin/chromium npm test` twee keer achter elkaar groen (326 controles), met nieuwe tests voor manifest en iconen, kernbestand eerst en vlakken later, kaartje/schaalbalk, namen binnen beeld, bronknopjes en bronpagina, kaartlagen-teller, en de service worker (offline herladen met lege browsercache, oranje bolletje, nieuwe versie ruimt oude cache op zonder herladen, filters blijven). De service-workertest draait tegen `tests/pages-server.mjs` (apart proces, gzip en max-age zoals GitHub Pages).

## 1.3.0 — 11 december 2026: volledige schermen, tabbalk onderin

Waarom: Bob na 1.2.0: "Ik wil het liefst een volledige pagina, zeker op telefoon. Ik zit maar te klooien met dat halve scherm eronder. Schuivende vensters over elkaar: kap daarmee."

- **Onderblad weg.** Op de telefoon zie je óf de kaart over het hele scherm, óf een volledige pagina. Geen slepen, geen halve vensters.
- **Tabbalk onderin** (Kaart · Gebieden · Bronnen · Over) met Lucide-iconen en label, 60 px hoog plus de iPhone-thuisbalk. De bovenbalk is op de telefoon weg; op iPad en desktop blijft de bovenbalk met een vast zijpaneel naast de kaart.
- **Kaart:** zwevende zoekbalk en filterknop (met teller) bovenin; rechts zoomen, heel Nederland, kaartlagen en legenda. De legenda is een compact blok achter een knop.
- **Tik op een gebied:** vast kaartje onderin (naam, soort, provincie, vondsten, bewijs). Tik erop voor de gebiedspagina; kruisje of tik op de kaart sluit het.
- **Gebiedspagina:** volledig scherm, terugknop linksboven (noemt waar je vandaan kwam) en "Op de kaart" rechtsboven. Elk scherm heeft een eigen adres, dus browser-terug en veeg-terug werken, deeplinks ook. Terug komt op dezelfde scrollplek uit.
- **Zoeken, filters en kaartlagen** zijn eigen pagina's. Zoeken filtert de kaart niet meer, maar geeft een lijst (namen die beginnen met de zoekterm eerst). Een oude zoekterm uit 1.2.0 telt niet meer als filter.
- **Gebieden-tab:** uitgewerkte gebieden als kaartjes, daaronder de overige gebieden per soort in openklapbare groepen.
- Kleine punten: de actieve tab klopt altijd (een gebied via de kaart houdt Kaart actief, via de lijst Gebieden); "Steentijd, niet nader gedateerd" heet op kaartjes en in filters "Steentijd (ongedateerd)" (data ongewijzigd); wijzigingen-venster is op de telefoon een volledig scherm; update-bolletje op Over in de tabbalk, "Nieuwe versie · bijwerken" bovenaan elke pagina.
- Reparaties tijdens het bouwen: gesloten wijzigingen-venster ving tikken op (CSS); melding over de achtergrondkaart lag over de legenda; kaart werd na het wisselen van paneelbreedte niet bijgewerkt vóór het vliegen (iPad).

**Getest:** `npm test`: validatie 0 fouten; Playwright 281 controles groen op iPhone 13, Pixel 7, iPad, desktop en beheer. Nieuwe tests: tabbalk wisselt schermen, speld → kaartje → gebiedspagina → terug, kruisje en tik op kaart sluiten het kaartje, browser-terug/vooruit, "Op de kaart" zoomt in, zoekpagina, kaartlagenpagina, filterpagina, herladen, oude opslag (ook oude zoekterm), geen overlap kaart/tabbalk, kaartje boven de tabbalk, terugknop blijft staan bij scrollen, geen horizontale overloop. Schermafbeeldingen iPhone 13 licht en donker beoordeeld.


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
