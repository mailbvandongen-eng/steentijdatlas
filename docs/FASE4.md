# Fase 4: landelijke uitbreiding

## Stap 1 (1.26.0): vondstrijke zandgebieden (categorie 4)

`python3 scripts/fase4/vondstrijk.py analyse|bouw` leidt uit open data de gebieden af waar een zandige, hoge landvorm veel steentijdmeldingen heeft. Geen leesronde: alles komt uit de tabellen van de bronnen. Daarna per gebied dezelfde uitwerking als bij de stuifzanden (ARCHIS 1.17.0, AMK 1.21.0).

### Bronnen

| Bron | Gebruik | Licentie |
|---|---|---|
| BRO Geomorfologische Kaart van Nederland 1:50.000, versie V2025-01 (geometrie-id GEOM50000-V2025-1, "versie januari 2024"), WENR via PDOK | landvormen en dekking (`additional_surface_cover_code`: oud-bouwlanddek) | CC0 1.0 (PDOK-downloadservice, bijgewerkt 28-10-2025; staat in bron B-045) |
| ARCHIS 1 (2002) en ARCHIS 2 (2002-2015), `werk/meldingen/meldingen.csv` | steentijdmeldingen met RD-coördinaat | CC BY-SA 4.0 / CC0 1.0 |
| AMK 2014 (RCE) | steentijdterreinen als extra bewijs | CC BY 4.0 |
| TOP10NL (Kadaster), Bestuurlijke gebieden | namen, woonplaats, gemeente, provincie | CC BY 4.0 |

### Stap voor stap

1. **Landvormen kiezen** (GMK-legenda, code = `landform_subgroup_code`). Doel: zandige plekken die hoger liggen dan hun omgeving en dus droog waren.
   - Dekzand: B52 dekzandkop, B53 dekzandrug, B54 dekzandwelving, B55 geulranddekzandrug, B56 gordeldekzandrug, L51 complex van dekzandwelvingen, L52 complex van gordeldekzandwelvingen, F51 dekzandplateau, H51 gordeldekzandglooiing.
   - Dekzandvlaktes met ruggen: M51 dekzandvlakte en M53 vlakte van ten dele verspoelde dekzanden of löss, **alleen de delen die de kaart relatief hooggelegen noemt** (`additional_surface_relief_code` H, GH, VH of EH). De rest van die vlaktes is laag en nat.
   - Glaciaal zand: B15 smeltwaterheuvel, B16 smeltwaterrug.
   - Stuwwal: B11 stuwwal, H11 stuwwalglooiing (de flanken).
   - **Niet:** rivierduinen en donken (B57, stap 2), landduinen en stuifzandduinen (B58, L54, M54: dat zijn de stuifzanden van categorie 1-3), kustduinen en strandwallen, oeverwallen en stroomruggen (rivierengebied), terrasresten (grind en klei), löss (B51, H33).
   - Es en plaggendek zijn geen aparte landvorm in de GMK: ze staan als dekking `oud-bouwlanddek` (codes c, yc, dc, dyc, ydc, gdc, rdc, sc) op de landvorm eronder. Daarom doen ze vanzelf mee; bij elk gebied staat het aantal hectare met oud-bouwlanddek.
2. **Meldingen:** alle ARCHIS-1/2-meldingen met een steentijdvondst (zelfde keuze als de ARCHIS-laag: geen kilometerhokken, geen ronde hokpunten, geen rapportregels), en alleen die met steen, vuursteen of neolithisch aardewerk (de rest, bijvoorbeeld gewei of hout, wordt in de atlas geen vindplaats). Meldingen **binnen 100 m van een stuifzandvlak** (categorie 1, 2 of 3) vallen weg: die horen bij het stuifzandgebied (zelfde regel als `treffers.csv`). Van de 26.034 meldingen die zo overblijven liggen er 23.917 buiten de stuifzandvlakken (+ 100 m); 5.505 daarvan liggen in de gekozen landvormen.
3. **Stukken:** aansluitende GMK-vlakken van de gekozen landvormen worden samengevoegd, de stuifzandvlakken worden eruit gehaald, wat overblijft is een aaneengesloten stuk.
4. **Te groot knippen:** een stuk groter dan `--max-ha` (500 ha) wordt beperkt tot `--buffer` (250 m) rond elke melding binnen het stuk. Zo gaat het gebied over de vindplaatsen en niet over een halve stuwwal. Aaneengesloten stukken van die buffers zijn elk een eigen gebied (129 van de 327).
5. **Drempel** (instelbaar met `--min-meld`, `--min-loc`, `--amk-min-meld`, `--amk-min-meld-hoog`): een stuk is een gebied als
   - het minstens **5 meldingen** heeft op minstens **3 verschillende plekken** (verschillende RD-coördinaten; een melding is een waarneming, maar veel waarnemingen delen één coördinaat, bijvoorbeeld het middelpunt van een groot terrein), of
   - het minstens **1 AMK-terrein met steentijd in soort en periode en zeer hoge waarde** heeft met minstens **2 meldingen**, of **1 met hoge waarde** met minstens **4 meldingen**.
6. **Naam:** een TOP10NL-naam (streek/veld, heuvel, heide, duin, bos) als die minstens de helft van het gebied dekt (of voor minstens 80% in het gebied ligt en minstens 40% ervan dekt); anders "<landvorm> bij <woonplaats>" (landvorm = de landvorm met de meeste hectare: Dekzandrug, Dekzandwelving, Dekzandkop, Gordeldekzandrug, Dekzandplateau, Smeltwaterheuvel, Stuwwal). Dubbele namen worden onderscheiden zoals bij de stuifzanden (`bouw_stuifzand.py`, `unieke_namen`): ligging ten opzichte van de woonplaats ("ten noordoosten van X", "in X"), "tussen X en Y", daarna "noordelijk deel"; een TOP10-naam die ook al elders in de atlas staat, krijgt de gemeente erachter. Nooit een volgnummer. Alle namen in de atlas zijn uniek (test).
7. **ID's** blijven bij herhalen: een stuk krijgt het ID van het bestaande cat4-gebied (`import: fase4-vondstrijk`) waarmee het voor meer dan 30% overlapt; een bestaand gebied houdt zijn naam. Gebieden die de drempel niet meer halen blijven staan (waarschuwing).

### Verdeling en keuze van de drempel

Stukken met minstens één melding: 1.990. Aantal meldingen per stuk: 1: 1.071, 2: 375, 3: 197, 4: 94, 5: 64, 6: 43, 7: 20, 8: 28, 9: 12, 10 of meer: ca. 85 (vanaf 15: 45).

| Drempel (en ≥ 3 plekken) | Stukken |
|---|---|
| ≥ 3 meldingen | 500 |
| ≥ 4 | 340 |
| **≥ 5 (gekozen)** | **252** |
| ≥ 6 | 188 |
| ≥ 8 | 125 |
| ≥ 10 | 85 |

Er zit een duidelijke knik tussen 4 en 5: onder de 5 gaat het om verspreide enkele vondsten (1 tot 3 meldingen: 1.643 stukken), vanaf 5 om een concentratie. De eis van 3 plekken verandert weinig (253 tegen 252) maar sluit gebieden uit waar alle meldingen één punt delen. De AMK-route voegt 75 gebieden toe met 2 tot 4 meldingen (waarvan 1+ in een steentijd-AMK-terrein met hoge waarde). Met alleen "hoge of zeer hoge waarde + 2 meldingen" waren het 97 extra gebieden, vooral met een hoog gewaardeerd terrein maar nauwelijks een melding; daarom de strengere regel voor "hoge waarde".

### Uitkomst

327 gebieden (252 via meldingen, 75 via AMK), samen ca. 33.000 ha, mediaan 53 ha, grootste 493 ha. Per provincie: Gelderland 63, Drenthe 58, Noord-Brabant 57, Limburg 50, Overijssel 42, Utrecht 29, Noord-Holland 15, Fryslân 7, Groningen 6 (geen gebied in Zeeland, Zuid-Holland of Flevoland). Landvorm: dekzandrug 116, dekzandwelving 100, stuwwal 70, gordeldekzandrug 31, dekzandplateau 7, smeltwaterheuvel 3. Daarin: 2.896 meldingen als vindplaats (48 ARCHIS 1, 2.848 ARCHIS 2), 634 AMK-terreinen als vindplaats (601 verschillende terreinen), samen 3.530 vindplaatsen (18 zonder punt: groot AMK-terrein) en 6.773 vondstregels (2.840 status A). Hoofdstatus: 290 gebieden A, 37 gebieden C.

### Uitwerking per gebied

`werkbestand.py --vondstrijk` (treffers uit `werk/fase4/treffers.csv`) maakt per gebied `werk/fase3/<GB>.json`; `citaatcheck.py` (0 niet gevonden), `importeer.py`; daarna `amk_landelijk.py werkbestand --groep vondstrijk` (AMK-terreinen binnen het vlak of op ≤ 100 m, als aanvulling), `citaatcheck.py werk/fase3/aanvullen`, `aanvullen.py` (markering `aanvulling-1.26.0`). Regels zoals bij de stuifzanden (MELDINGEN.md): letterlijke tabelregel als citaat, ligging ca. 100 m. Verschil met de stuifzanden: de bewering over een melding krijgt status **A** als de melding een vondst heeft die binnen één steentijdperiode valt (anders O), zodat de status van het gebied C (landschap) plus A waar vondsten bevestigd zijn. De samenvatting noemt de landvorm, het aantal waarnemingen, de AMK-terreinen en de perioden die in één steentijdperiode gedateerd zijn.

Registratie van alle gebieden: `voorbeeld`. Ze staan in `gebieden-vlakken.json` (kaartbestanden.mjs: ook cat4 met `import: fase4-vondstrijk`), zodat het kernbestand klein blijft.

### Beperkingen

- De GMK is een kaart 1:50.000: de randen van een landvorm zijn grof (op enkele honderden meters). Een melding op de rand kan net buiten het vlak vallen en telt dan niet mee.
- ARCHIS 1 en 2 gaan tot 2015; het AMK-bestand is van 2014. Latere meldingen ontbreken.
- Aantallen zeggen iets over waar onderzocht en gemeld is, niet alleen over waar vroeger veel mensen kwamen. De atlas noemt dat in de samenvatting niet apart; "vondstrijk" is hier een afgeleide indeling uit de bronnen.
- Rapportregels (bijlagen met ARCHIS-meldingen in rapporten) tellen niet mee in de drempel.
- Stuwwalgebieden (70) liggen vooral rond Rhenen, Amerongen, Doorwerth en op de Veluwe; de stuwwal is geen dekzand en de landschapsbeschrijving is dus apart.

## Stap 2 (1.27.0): rivierduinen en donken (categorie 4, subtype rivierduin)

`python3 scripts/fase4/donken.py analyse|bouw` (naar het voorbeeld van vondstrijk.py, hergebruikt zijn functies; ID's blijven bij herhalen, `import: fase4-donken`).

### Landvormen en bronnen

- **GMK V2025-01, landvorm B57 Rivierduin** (451 vlakken; CC0 1.0, bron B-045). De kaart heeft geen aparte landvorm "donk" of "begraven duin". Wel noemt ze de dekking: 375 van de 451 vlakken hebben een dekking met klei, veen of overstromingsmateriaal (vooral `yov` "al dan niet bedekt met overstromingsmateriaal en/of veen", 375; `s` 1, `yc` 5, geen dekking 70). Rivierduinen onder klei of veen (donken) zitten dus in B57. Naam: "Donk" als meer dan de helft van het vlak zo'n dekking heeft, anders "Rivierduin"; de samenvatting zegt dat de kaart dekking "al dan niet" noemt. Niet gekozen: B73 getij-riviermondrug, H44 rivierstrandglooiing, oeverwallen en stroomruggen (geen duinen).
- **Donken die niet in de GMK staan:** alleen opnemen als een open landelijke donkenkaart bestaat. Zoekronde 14-12-2026 (data.overheid.nl, PDOK, Nationaal Georegister, DANS, regionale kaarten Alblasserwaard/Rivierenland): niets gevonden dat donken als vlak of punt open geeft (wel de archeologische verwachtingskaart uiterwaarden rivierengebied, RCE, CC BY 4.0, maar dat is een verwachting, geen donkenkaart). Er is dus niets toegevoegd en niets getekend. Vindt iemand later een open donkenkaart (met licentie in de metadata), dan kan die als extra laag in donken.py.
- **Bewijs:** ARCHIS 1+2 (zelfde selectie als stap 1: steen, vuursteen, neolithisch aardewerk; niet binnen 100 m van stuifzand) en AMK-steentijdterreinen (soort of periode steentijd), binnen het vlak of op ten hoogste 100 m (`--rand`).

### Drempel

Verdeling over 127 stukken (aaneengesloten B57-stukken min stuifzand, minstens 0,5 ha, met minstens een melding of terrein): meldingen per stuk 0: 20, 1: 49, 2: 17, 3: 13, 4: 6, 5: 9, 7: 2, 8: 2, 9: 4, 10 of meer: 5; AMK-steentijdterreinen 0: 73, 1: 39, 2: 10, 3: 2, 4: 3.

| Regel | Stukken |
|---|---|
| ≥ 1 melding (alleen meldingen) | 107 |
| ≥ 2 meldingen, of ≥ 1 AMK | **86 (gekozen)** |
| ≥ 3 meldingen, of ≥ 1 AMK | 77 |
| ≥ 5 meldingen, of ≥ 1 AMK | 66 |
| 1 melding en geen AMK | 41 (valt af) |

Donken zijn klein (mediaan 16 ha) en vaak goed onderzocht (AMK-terreinen, boringen); daarom een lagere drempel dan bij dekzand (5 meldingen op 3 plekken). Met 1 AMK of 2 meldingen valt het kleine aantal enkelvoudige meldingen af, dat te weinig draagt; de aantallen lopen daarboven geleidelijk (geen knik). Een eis van meerdere plekken is hier niet gesteld: donken zijn zo klein dat meerdere meldingen vaak op één punt vallen.

### Uitkomst

86 gebieden (54 via AMK, 32 via meldingen; 20 alleen AMK), 2.671 ha, mediaan 16 ha, grootste 476 ha (Donk ten zuidoosten van Puiflijk). Gelderland 34, Zuid-Holland 23, Overijssel 14, Flevoland 8, Noord-Brabant 6, Limburg 1. 75 Donk, 11 Rivierduin (of TOP10NL-naam). 273 ARCHIS-meldingen + 85 AMK-vindplaatsen (59 terreinen) = 358 vindplaatsen, 600 vondstregels (193 status A).

Bekende vindplaatsen: wel Hazendonk (AMK 786; Donk bij Hardinxveld-Giessendam met ARCHIS 26171 en 26173, Neolithicum) en het rivierduingebied Swifterbant bij Kamperhoek (AMK 12510). Niet, omdat de kaart er geen rivierduin heeft: Hardinxveld De Bruin (AMK 10506, 3,5 km van het dichtstbijzijnde B57-vlak) en Polderweg (AMK 10505, 2,7 km), Brandwijk-Kerkhof (AMK 10485, 180 m, net buiten de 100 m), Swifterbant S2/S51 en de Klokbekertocht-terreinen (AMK 1696-1699, 12499, 12500: 3,7 tot 4,5 km), Donk van Pelicaan (AMK 739, 1,6 km), Kijfhoek (AMK 6584, 8,8 km). Deze liggen onder dikke klei of veen of buiten het gekarteerde duin; zonder open bron die ze als vlak geeft komen ze er niet in.

### Subtype

`data/classificatie.json` `subtypes`: `rivierduin` (van cat4; kleur #5f8f78; kort "Rivierduin/donk"). Gebieden met `subtype: "rivierduin"` houden `categorie: "cat4"`, dus bestaande filters, tellingen en kleuren van de categorieën blijven gelden. Het subtype heeft een eigen kleur, een eigen regel in de legenda en een eigen knop onder Soort gebied (aan; uitzetten verbergt alleen de donken, `F.subUit`). Rustigste oplossing: geen nieuwe categorie (die zou de tellingen en de categorielijsten breken).

### Beperkingen

- GMK 1:50.000: randen grof. Een donk onder dikke klei is vaak niet gekarteerd; de kaart toont alleen wat de boringen als rivierduin hebben gegeven.
- "Donk" volgt de dekking in de kaart (`yov` is "al dan niet bedekt"), niet een eigen donkenkaart.
- Een melding binnen 100 m van zowel een rivierduin als een vondstrijk zandgebied staat bij beide.
- ARCHIS tot 2015, AMK 2014.

### Gertenkamp (GB-0113), ARCHIS 28462

ARCHIS 1 (stand 2002) heeft bij 28462 een grafheuvel (opmerking "Grafheuvel."), klokbeker-aardewerk met touwindrukversiering en een vuursteenfragment ("Kleines Feuersteinfragment (Schaber?)"), gedateerd Laat-Neolithicum B, coördinaat 209700/391600 (De Hamert). Dat staat zo in de atlas: geen fout bij ons. RAAP-notitie 1706 (Moonen 2006, p. 7) zegt dat 28462 een door Holwerda opgegraven Hallstatt-C-urnenveld uit de 7e eeuw voor Christus is en dat de coördinaten volgens de locatiebeschrijving en de figuren van Holwerda (1915) niet kloppen (het grafveld wordt ca. 700-1000 m naar het noordoosten vermoed). Dit is een verschil tussen bronnen; beide staan bij het gebied (bewering status O met beide bronnen, open vraag, opmerking bij VP-0129). Holwerda zelf is niet ingezien.

## Stap 2b (1.28.0): donken, rivierduinen en stroomruggen uit de AMK-omschrijving

Tweede route in `scripts/fase4/donken.py` (`amk_stukken()`, import `fase4-donken-amk`), voor de bekende vindplaatsen die niet op een GMK-rivierduinvlak (B57) liggen. Alles uit het AMK 2014 (RCE, CC BY 4.0); niets getekend.

- **Regel:** een AMK-terrein met steentijd in soort en periode (zoals `lees_amk`) waarvan de **omschrijving zelf** een van deze woorden noemt: donk, donken, donkje; rivierduin en samenstellingen (rivierduintje, rivierduincomplex, rivierduinengebied, ...); stroomrug; kreekrug (komt niet voor). De naam van een milieubeschermingsgebied ("Rivierduingebied Swifterbant", "... Zuidelijk Flevoland") telt niet (`AMK_NAAM`). Het woord moet het terrein zelf beschrijven.
- **Begrenzing:** het AMK-terrein zelf (randen vereenvoudigd tot 2 m); terreinen die elkaar raken zijn één gebied. Terreinen die een bestaand gebied raken (van welke soort ook) tellen niet: 38 terreinen lagen al in een gebied.
- **Bewijs:** ARCHIS 1+2 binnen of op ten hoogste 100 m (zelfde selectie als stap 2) en het AMK-terrein zelf. Per gebied een bewering (`auto: amk-donken`, onderwerp geologie, status C) met het **letterlijke citaat** (de zin uit de AMK-omschrijving met het woord) in de bronverwijzing (`citaat`, `pagina: AMK-<nr>`); gecontroleerd tegen het AMK-bestand: 71 citaten, 0 niet gevonden.
- **Soort en subtype:** noemt de omschrijving een donk, dan "Donk" (ook als er "rivierduin" staat; beide horen bij hetzelfde verschijnsel in het rivierengebied); anders rivierduin; subtype `rivierduin`. Alleen stroomrug: nieuw subtype `stroomrug` (kleur #9a8a52, kort "Stroomrug", eigen filterknop). Een stroomrug is een hogere rug van een oude rivierloop, geen duin; daarom apart gehouden en niet onder donk/rivierduin geschaard.
- **Handmatig nagelopen en niet opgenomen** (`UITGESLOTEN` in donken.py, reden erbij): 3666 ("mogelijk"), 10471 ("donkzand"), 11202 (aan de rand van een rivierduincomplex), 11966 (rivierduin alleen vermoed), 12435 (de omschrijving zegt dat het vermeende rivierduin verspoeld zand bleek), 13377 en 13728-13731 (alleen "rivierengebied met ... rivierduinen"), 15830 (alleen het beschermingsgebied; 0,1 ha).
- **Swifterbant S2/S51 (AMK 1696, 1697, 1699) staan er bewust niet in:** hun omschrijving zegt dat de vindplaats op een **oeverwal** ligt; "rivierduingebied" is alleen de naam van het beschermingsgebied. Wel opgenomen: 1698 (G76), 12499 (G71), 12500 en de rivierduinen bij Kamperhoek (1703, 1704).
- **Uitkomst:** 68 gebieden, 893 ha: 25 Donk, 25 Rivierduin, 18 Stroomrug. Zuid-Holland 28, Flevoland 19, Gelderland 14, Utrecht 2, Groningen 2, Drenthe, Limburg en Noord-Brabant elk 1. 264 vindplaatsen (162 ARCHIS-meldingen, 102 AMK-terreinen), 383 vondstregels (162 status A).
- **Beroemde vindplaatsen nu wel:** Hardinxveld De Bruin (AMK 10506) en Polderweg (10505), Brandwijk-Kerkhof (10485), Donk van Pelicaan (739), Klokbekertocht G76 en G71 (1698, 12499), Rivierduingebied Swifterbant (12500), Kijfhoek (6584), Schokland (1417). Hazendonk (786) en Swifterbant bij Kamperhoek (12510) stonden al in 1.27.0.
- **Pijplijn:** zoals stap 2 (`donken.py bouw` bouwt beide routes; ID's blijven bij herhalen), daarna `werkbestand.py --donken`, citaatcheck, importeer, `amk_landelijk.py werkbestand --groep donken`, aanvullen (MARKER `aanvulling-1.28.0`). Let op: `amk_landelijk.al_in_atlas` slaat de `amk-donken`-beweringen over, anders telt het terrein al als "in de atlas" en komt de AMK-vindplaats er niet bij. Bij een nieuwe bouw met gewijzigde namen of teksten: eerst `data/` terugzetten en de werkbestanden `werk/fase3/GB-<id>.json` van de nieuwe gebieden wissen (anders gebruikt importeer de oude samenvatting).

## Stap 3 (1.28.0): suppleties en zandwinvakken (Doggerland-zand)

Twee aparte kaartlagen, standaard uit, lazy geladen (`js/kust.js`, `data/suppleties.json`, `data/zandwinvakken.json`; bouwen met `python3 -I scripts/fase4/kust.py haal|bouw`).

### Bronnen
| Bron | Gebruik | Licentie |
|---|---|---|
| Suppletiedatabase van Rijkswaterstaat, `nourishments.nc` (versie 0.4, stand 25-3-2026) op Deltares OPeNDAP (opendap.deltares.nl/thredds/.../rijkswaterstaat/suppleties) | 537 suppleties 1952-2025: kustvak, plaats, type, begin- en einddatum, volume, volume per meter, raaibereik; ligging van de rijksstrandpalen per raai | volgens de metadata: vrij te gebruiken voor onderzoek mits de bron (RIJKSWATERSTAAT) wordt genoemd, zonder garantie |
| Wingebieden op de Noordzee (RWS Zee en Delta, WFS `wingebieden_noordzee`, data.overheid.nl 61432) | 132 vergunde en 2 niet-vergunde zandwingebieden (vlakken) met bestemming, uitgeput, winningsdiepte (`m__windiep`) | CC0 1.0 |
| Bijlage 1 Geactualiseerd suppletieprogramma 2026 (RWS, Programma Kustlijnzorg, noordzeeloket.nl) | 22 geprogrammeerde suppleties (2025-2026 t/m 2027-2028) met per suppletie het **zandwinvak** | RWS-publicatie; alleen feiten overgenomen |
| ARCHIS 1+2, AMK 2014 | steentijdmeldingen en -terreinen binnen 250 m van een suppletievak | zie boven |

Geen open suppletie-dataset op data.overheid.nl of PDOK gevonden (zoek "suppleties", "suppletie", "kustlijnzorg", "strandsuppletie": 0 treffers; de Basiskustlijn en Jarkus zijn raaien, geen suppleties). De RWS-database staat open via Deltares.

### Suppletielaag
- Elk vak is een lijn door de rijksstrandpalen van het raaibereik (`stretch` in decameter vanaf de kustvakcode); jaar uit begin- en einddatum, volume en volume per meter uit de database, type (strand, vooroever, duin, geulwand, overig). De ligging is die van de palen (ca. 100 m), niet de werkelijke vorm van het zand.
- Geplande suppleties (stippellijn): raaibereik uit het programma, op dezelfde manier omgezet.
- **Koppeling met een winvak: alleen als de bron het zegt.** De database geeft geen herkomst; alleen het programma 2026 noemt een `Zandwinvak` per suppletie. Dus 22 geplande suppleties hebben een winvak, de 537 uitgevoerde niet (de popup zegt dat). Is de naam ook een vlak in de winvakkenlaag (18 van 22; "Q2B1-ZO" is "Q2B1 ZO", "Q13C3-N/-Z" is alleen een deel van Q13C3 en blijft tekst), dan staat de winningsdiepte erbij (alleen als het bronveld groter is dan 0). De winvakpopup noemt omgekeerd de suppleties uit het programma. Niets geraden: ook niet voor de Zandmotor of Maasvlakte 2.
- **Steentijdbewijs:** per vak het aantal ARCHIS-meldingen met steentijdvondst (zelfde selectie als de laag ARCHIS steentijd) en de AMK-steentijdterreinen binnen 250 m (`AFSTAND` in kust.py; de palen liggen aan de duinvoet en ARCHIS-punten zijn ca. 100 m nauwkeurig). Ook "geen" wordt gezegd. Uitkomst: 50 van de 559 vakken hebben een ARCHIS-melding, 12 een AMK-terrein. Het zijn meldingen langs de kust, geen strandvondsten uit suppletiezand: de bronnen zeggen niet dat een melding uit opgespoten zand komt.
- **Doggerland-gebieden:** vakken binnen 2 km van een bestaand Doggerland-gebied (Zandmotor GB-0009, Maasvlakte 2 GB-0010) verwijzen daarheen (30 vakken). Nieuwe Doggerland-gebieden: geen toegevoegd. In de open bronnen die de atlas gebruikt (ARCHIS, AMK, de Doggerland-bronnen in bronnen.json) is er geen nieuw, door een bron bevestigd vondstgebied op een suppletiestrand gevonden; zonder bewijs geen gebied (regel 1).

### Laden
Pas bij aanzetten (of na herladen als je haar bewust aanzette, 4 s na het eerste beeld). Bestanden: suppleties 250 KB (40 KB gzip), winvakken 37 KB (8 KB gzip). `js/kust.js` en de gegevens komen via de service worker in de cache bij eerste gebruik (netwerk-eerst/cache-eerst, lege bestanden geweigerd), niet in `SCHIL`/`DATA`. Tijd tot spelden onveranderd (3,33 s).

### Beperkingen
Database tot en met 2025; het programma 2026 plant vooruit en kan wijzigen. Winningsdiepte is het bronveld `m__windiep` (bij veel vakken leeg of 0). Een winvak in het programma zegt niet dat het zand bij een vindplaats ligt. Geen zandwinning uit de Zeeuwse en Waddenzee-geulen apart.

## Stap 4 (1.29.0): pingoruïnes en beekdalranden (categorie 4, subtypes pingoruine en beekdalrand)

`python3 -I scripts/fase4/waterranden.py analyse|bouw` (hergebruikt vondstrijk.py; ID's blijven bij herhalen, `import: fase4-waterranden`). Idee van Bob: jagers uit het Laat-Paleolithicum en Mesolithicum zaten graag aan de rand van open water. Dat idee is niet apart bewezen in de atlas; de gebieden zijn afgeleid, en de randbreedte is een gekozen waarde.

### Bronnen
GMK V2025-01 (landvormen, CC0 1.0, bron B-045), ARCHIS 1+2 en AMK 2014 (bewijs), TOP10NL waterdeel_vlak en waterdeel_lijn (PDOK, CC BY 4.0; alleen de namen van vennen en beken, opgehaald per gebied en bewaard in `/root/gisdata/steentijd/waternamen/`; de bron B-047 noemt dit sinds 1.29.0). Nieuw in de GMK-bron: de gekozen landvormen in de opmerking.

### 1. Pingoruïnes en ijstijdvennen (subtype `pingoruine`)
- **Landvormen** (codes uit de GMK-legenda, toelichting WENR/legendageomorfologie.wur.nl): N21 Pingoruïne (152 vlakken) en N11 Doodijsgat (8): altijd. N22 Periglaciale laagte en N51 Uitblazingskom (2.329 en 4.101 vlakken, meest droge laagten): **alleen als de kaart de toevoeging v of w heeft (bedekt of opgevuld met veen)**: 2 en 105 vlakken, voormalige vennetjes. De legenda zegt zelf dat pingoruïnes en uitblazingskommen op vorm niet te onderscheiden zijn ("Op basis van alleen de landschapsvorm is het onderscheid ... niet te maken") en dat N22 de cirkelvormige laagten omvat waarvan de herkomst niet is vastgesteld; een N51 kan "gevuld zijn met water of venig materiaal (toevoeging v)". De gebieden uit N51 heten daarom "Uitblazingskom bij ..." en vallen toch onder het subtype Pingoruïne/ven (9 van de 33: 8 in Noord-Brabant en 1 in Utrecht; daarnaast 1 doodijsgat bij Apeldoorn en 23 pingoruïnes). Niet gekozen: N22 en N51 zonder veen (droge laagten; ca. 6.300 vlakken, zou het subtype uitwateren).
- **Rand:** de laagte plus 150 m (`--rand-pingo`). **Bron voor die afstand: niet gevonden.** Zoekronde 14-12-2026: er is wel literatuur die mesolithische vindplaatsen aan de rand van pingoruïnes en vennen noemt (o.a. Mahlstedt, Hüser en Kegler over Oost-Friesland; Koops, masterscriptie RUG 2020, over pingoruïnes in Drenthe), maar in de gevonden samenvattingen staat geen typische afstand tot de oever. Daarom een voorzichtige, ronde waarde die ruim past bij de nauwkeurigheid van ARCHIS (ca. 100 m) en de grofheid van de GMK (1:50.000); gelezen is die literatuur niet. Gebieden vlak bij elkaar vloeien samen; een samengevoegd stuk groter dan 100 ha (`--max-ha`) wordt geknipt tot 250 m rond de meldingen en terreinen.
- **Drempel (instelbaar):** minstens 1 AMK-steentijdterrein of minstens 2 meldingen in het gebied (zoals stap 2). Verdeling over 49 stukken met bewijs: meldingen per stuk 0: 7, 1: 19, 2: 9, 3: 4, 4: 2, 5: 1, 6: 2, 8: 1, 9: 1, 10 of meer: 3; ≥ 1 melding of AMK 49, ≥ 2 melding of ≥ 1 AMK **33 (gekozen)**, ≥ 3: 27, ≥ 5: 24. 16 stukken met één melding en geen AMK vallen af.
- **Naam:** het benoemde water (TOP10NL waterdeel_vlak, geen waterloop) dat de laagte raakt: "Rand van Klein Kraanven" ("de/het" alleen als de naam het zelf heeft); anders "Pingoruïne bij <plaats>", "Pingoruïnes bij ...", "Uitblazingskom bij ..." of "Doodijsgat bij ...". Bij gelijke namen afstand en richting ten opzichte van de woonplaats ("ca. 150 m ten noordwesten van Gieten"); nooit volgnummers.

### 2. Beekdalranden (subtype `beekdalrand`)
- **Beekdal:** GMK R42 Beekdalbodem, R46 Beekdalbodem met meanderruggen en -geulen, M44 Beekoverstromingsvlakte (2.280 vlakken).
- **Hoge kant:** een strook van 150 m (`--rand-beek`) langs het dal, **zonder het dal en zonder andere lage landvormen**: alle M-, N- en R-landvormen, behalve de hooggelegen delen van M51/M53 (relatief hoog H/GH/VH/EH, zoals in stap 1). Wat overblijft is op de kaart hoger gelegen grond: dekzandruggen, glooiingen (ook H42 Glooiing van beekdalzijde, volgens de legenda de flauwe rand van het beekdal), terrassen en stuwwal. Totaal 70.748 ha langs alle beken, na aftrek van bestaande gebieden en 100 m rond stuifzand.
- **Knippen:** geen hele beken: 250 m (`--buffer`) rond elke melding en elk AMK-steentijdterrein in de strook, binnen de strook; aaneengesloten stukken zijn een gebied.
- **Drempel (zoals stap 1):** ≥ 5 meldingen op ≥ 3 plekken, of een AMK-terrein met zeer hoge waarde en ≥ 2 meldingen, of met hoge waarde en ≥ 4 meldingen. Verdeling over 847 clusters met bewijs: meldingen per cluster 0: 88, 1: 477, 2: 158, 3: 56, 4: 25, 5: 12, 6: 8, 7: 4, 8: 2, 9: 1, 11+: 16. Met ≥ 5 meldingen op ≥ 3 plekken 37, plus 16 via de AMK-route = **53 (gekozen)**; ≥ 4 meldingen zou 57 geven, ≥ 3 meldingen 103.
- **Naam:** "Beekdalrand <beek> bij <plaats>" met de naam van de beek (TOP10NL waterloop, waterdeel_vlak of -lijn; kanalen, lossingen, vennen en grote rivieren tellen niet als beeknaam, `KUNSTMATIG`), anders "Beekdalrand bij <plaats>"; bij gelijke namen afstand en richting.

### Geen overlap
Alles wat al in een gebied ligt (cat1-4 inclusief alle subtypes, zoals opgeslagen) gaat eraf, en 100 m rond stuifzand (daar horen de meldingen bij het stuifzand); meldingen en AMK-terreinen die in die gebieden liggen tellen niet mee (AMK alleen als minder dan de helft al in een gebied ligt). Na het vereenvoudigen (8 m) gaat de bestaande vorm er nogmaals af met 1,5 m marge: gemeten maximale overlap met bestaande gebieden 0 m², onderling 0 m². De test controleert dit met de opgeslagen vlakken.

### Uitkomst
86 gebieden: 33 pingoruïne/ven (Drenthe 22, Noord-Brabant 8, Gelderland 2, Utrecht 1; 785 ha, mediaan 17 ha, grootste 92 ha) en 53 beekdalranden (Limburg 23, Drenthe 22, Gelderland 4, Noord-Brabant 3, Overijssel 1; 988 ha, mediaan 16 ha, grootste 46 ha). 675 vindplaatsen (535 ARCHIS-meldingen, 140 AMK-terreinen) en 1.461 vondstregels (614 status A). Perioden komen uit de meldingen (status A als de melding binnen één steentijdperiode valt, anders O); de samenvatting noemt de perioden.

### Beperkingen
- De randbreedte (150 m) is een gekozen waarde; GMK 1:50.000 is grof (randen op enkele honderden meters), ARCHIS tot 2015, AMK 2014.
- "Hoge kant" is afgeleid uit de landvormen van de kaart, niet uit hoogtegegevens (AHN); een strook kan dus grond bevatten die in werkelijkheid nauwelijks hoger ligt (bijvoorbeeld een terras in een Maasdal).
- Voor de beekdalranden zijn meldingen buiten de strook (net naast de rand, of in het dal zelf) niet meegeteld. Beekdalbodems die onder veen of klei liggen staan niet altijd in de kaart.
- Niet alle ijstijdvennen zijn gekarteerd; N51 met veen is een voorzichtige keuze (de kaart kan het onderscheid met pingoruïnes niet maken).
- Namen van beken komen uit TOP10NL; een naam geeft niet aan dat de beek in de steentijd er al lag.
- Pijplijn: `waterranden.py bouw`, `werkbestand.py --waterranden`, `citaatcheck.py werk/fase3` (0 niet gevonden), `importeer.py`, `amk_landelijk.py werkbestand --groep waterranden`, `citaatcheck.py werk/fase3/aanvullen`, `aanvullen.py` (MARKER `aanvulling-1.29.0`; oude werkbestanden in `ronde-1.28.0/`), `importeer.py`, `npm run kaartbestanden`, `python3 scripts/fase3/archis_laag.py`. Bij een nieuwe bouw met gewijzigde namen: `data/` terugzetten (behalve de subtypes in classificatie.json) en `werk/fase3/GB-<id>.json` van de nieuwe gebieden wissen.
