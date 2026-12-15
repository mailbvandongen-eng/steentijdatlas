# Wat werkt en wat ontbreekt (stand 15 december 2026, versie 1.37.0)

**Nieuw in 1.37.0:** museumfoto's als kleine plaatjes: raster van 72 px-foto's per plaats in het blok "Museumvondsten uit de omgeving" (lui, vaste maat, hoogstens 8 + "+N meer"), vier foto's in het kaartje, foto's van 96 px op de museumpagina; tik op een foto opent `#museum-<groep>-<nr>`. Geen lege vakken in de rijen. Niet getest op een echte iPhone.

**Nieuw in 1.36.0:** steentijdmeldingen na 2015 uit DANS-rapportbijlagen (oogst-dans: 323 met RD). Van de 22 echt nieuwe zijn er 9 opgenomen als aparte bron in de ARCHIS-laag (oranje punt, zaaknummer, rapport, pdf-pagina en tabelregel) en 13 afgewezen na het nalopen van de rapporttekst (steentijd uit een buurrij, verwachting in plaats van vondst, drie verschillende coördinaten, enz.). Van de 238 vermoedelijke dubbelen kregen 41 (bij 39 meldingen) het zaaknummer uit het rapport als tweede bron (≤ 50 m, zelfde periode en soort in dezelfde tabelregel; 3 vindplaatsen, 36 meldingen in de laag), 197 niets (alleen geteld); geen nieuwe punten voor de dubbelen. Ook gecontroleerd: de 14 punten uit Bakker 1982 (stelsel is RD, alle punten binnen 0,9 km van de plek met dezelfde naam, alle 14 gehouden; Hazendonk ligt 0,8 km van AMK 786, niet 4 km). Niet gedaan: de 5.745 meldingen zonder coördinaat; rijen die in het rapport over meer pdf-regels lopen.

**Nieuw in 1.35.0:** 50 nieuwe gebieden uit open provinciale en gemeentelijke kaarten (de 51 "nieuw" van de oogst-kaarten, opnieuw gecontroleerd tegen ARCHIS-meldingen, AMK 2014 en de atlas: 0 samenvallend): 49 Flevoland (37 BAK Almere, Lelystad, Zeewolde, Urk; Provincie Flevoland, CC0) en 1 Den Haag (vindplaats 191, NEOL-nederzetting), met omtrek, vindplaats en letterlijk kaartcitaat; 2 nieuwe bronnen (B-200, B-201). De kaarten noemen alleen periode en type, geen vondsten; ARCHIS na 2015 is niet nagegaan. Eindhoven (paleo-ecologisch) valt af.

**Nieuw in 1.34.0:** literatuur uit open reeksen (oogst-reeksen: 863 vindplaatsen, 342 bronbestanden): 16 vindplaatsen met coördinaat en vermeld stelsel als punt (15 nieuwe puntgebieden, ca. 1 km of ca. 100 m; 21 records met kaartbladcoördinaat of zonder stelsel blijven beschrijving), 13 bestaande gebieden met literatuurbeweringen (naam gelijk, plaats past; twijfel niet gekoppeld; 27 beweringen met citaat en pdf-p.), 19 nieuwe bronnen. 96 citaten gecontroleerd op de pagina, 0 niet gevonden. De oogst is een ondergrens; 850 vindplaatsen staan alleen in de oogst.

**Nieuw in 1.33.0:** kaartlaag "Museumvondsten" (standaard uit, lazy): 4.060 steentijdvoorwerpen uit museumcollecties (Europeana / Collectie Nederland, metadata CC0; Rijksmuseum van Oudheden 3.782, Museon 213, Valkhof 33, Pakhuis 25, Noord-Holland 7) in 208 groepen per woonplaats (2.535) of gemeente (1.525); 558 zonder coördinaat worden alleen geteld. Tik geeft kaartje en een pagina `#museum-<groep>` met de lijst (periode, museum, inventarisnummer, Europeana-miniatuur met licentie, link naar het object). 144 gebieden hebben een blok "Museumvondsten uit de omgeving" (woonplaats ≤ 1 km, vindplek onbekend). Geen foto's in de repo. Niet getest: echt op Bobs iPhone; de Europeana-miniatuurdienst is een externe afhankelijkheid (zonder foto blijft een lege plek).

**Nieuw in 1.32.0:** kaartlaag "Onderzocht zonder steentijdmelding" (standaard uit, lazy, in tegels): 20.801 van de 28.695 veldonderzoeken uit ARCHIS 2 (2002–2015; boring, proefsleuf, opgraving, kartering) hebben geen steentijdmelding in of op 100 m van de omtrek; lichtgrijze arcering vanaf zoom 11. Op 891 gebiedspagina's staat "Onderzoek 2002–2015: X veldonderzoeken, waarvan Y met steentijdmelding". Niet gemeld is niet hetzelfde als niet aanwezig; bureauonderzoek en meldingen na 2015 ontbreken. Niet getest: echt op Bobs iPhone. Open: de afstand van 100 m en het jaar van aanvang van de melding zijn gekozen regels.

**Nieuw in 1.31.0:** archeologische rijksmonumenten (RCE-register, CC BY 4.0, stand 14-12-2026, 1.466 met begrenzing) vergeleken met de AMK 2014: kaartlaag "AMK-extra's" (standaard uit, lazy, 37 KB gzip) met 12 nieuw na 2014, 24 bescherming gewijzigd, 112 begrenzing gewijzigd en 12 vervallen (regels in docs/MELDINGEN.md; het register heeft geen waardeklasse, dus "waarde" = bescherming). Rijksmonumenten met een steentijdperiode in de omschrijving, in of ≤ 100 m van een gebied: 189 bestaande AMK-beschrijvingen aangevuld (285 vindplaatsen), 3 nieuwe vindplaatsen. Niet getest: echt op Bobs iPhone. Open: de grenzen 0,8 (begrenzing) en 20%/50% (overlap) zijn gekozen waarden.

**Nieuw in 1.29.1 (reparatie):** rustige kaart. Namen alleen als ze passen (botsingsdetectie, voorrang gekozen gebied, bewijs, grootte; kleine gebieden pas bij hoger zoom), ARCHIS-punten pas vanaf zoom 12 en kleiner/lichter, niet dubbel binnen uitgewerkt gebied, vindplaats-stippen vanaf zoom 13 (gekozen gebied altijd), lichtere gebiedsvlakken onder zoom 13. Metingen en tests: CHANGELOG.md.

**Nieuw in 1.29.0 (fase 4, stap 4; fase 4 af):** 86 gebieden aan de rand van water (categorie 4): 33 pingoruïne/ven (GMK N21, N11 en N22/N51 met veen, rand 150 m, ≥ 1 AMK of ≥ 2 meldingen; Drenthe 22, Noord-Brabant 8, Gelderland 2, Utrecht 1) en 53 beekdalranden (strook van 150 m aan de hoge kant van R42/R46/M44, geknipt rond meldingen, ≥ 5 meldingen op ≥ 3 plekken of de AMK-regel; Limburg 23, Drenthe 22, Gelderland 4, Noord-Brabant 3, Overijssel 1), subtypes `pingoruine` en `beekdalrand` met eigen kleur, legenda en filterknop (`scripts/fase4/waterranden.py`, docs/FASE4.md). 675 vindplaatsen, 1.461 vondstregels. De randbreedte is een gekozen waarde (geen bron gevonden), de hoge kant volgt de GMK-landvormen (niet AHN). Geen overlap met bestaande gebieden. Laadtijd tot spelden 3,36 s (was 3,33). Getest: validate 0 fouten, npm test twee keer groen (775), WebKit 3x met service worker; niet getest: Bobs iPhone.

**Nieuw in 1.28.0 (fase 4, stap 2b en 3):** 68 gebieden (donk, rivierduin, stroomrug) uit AMK-terreinen waarvan de omschrijving zelf dat zegt, met het terrein als vlak en het letterlijke citaat (o.a. Hardinxveld De Bruin, Polderweg, Brandwijk-Kerkhof, Donk van Pelicaan, Klokbekertocht G71/G76; Swifterbant S2/S51 niet: oeverwal); nieuw subtype `stroomrug`. Twee kaartlagen, standaard uit: Suppleties (537 uitgevoerde 1952-2025 uit de open RWS-database, 22 geplande uit het programma 2026, met steentijdbewijs binnen 250 m) en Zandwinvakken Noordzee (134 vlakken, CC0). Winvak bij een suppletie alleen waar het programma 2026 het noemt (22). Ongetest op een echte iPhone. Zie docs/FASE4.md.

**Nieuw in 1.27.0 (fase 4, stap 2):** 86 rivierduinen en donken (categorie 4, subtype `rivierduin`) uit de geomorfologische kaart (landvorm B57, ook de met klei of veen bedekte) met minstens 1 AMK-steentijdterrein of 2 ARCHIS-meldingen binnen het vlak of op 100 m (`scripts/fase4/donken.py`, docs/FASE4.md). Gelderland 34, Zuid-Holland 23, Overijssel 14, Flevoland 8, Noord-Brabant 6, Limburg 1; 358 vindplaatsen, 600 vondstregels. Eigen kleur, legenda en filterknop. Geen open donkenkaart gevonden. Niet in de kaart: Hardinxveld De Bruin en Polderweg, Brandwijk-Kerkhof (180 m), de Swifterbant-terreinen op S2/S51. Niet getest: echt op Bobs iPhone.

**Nieuw in 1.26.0 (fase 4, stap 1):** 327 vondstrijke zandgebieden (categorie 4) afgeleid uit de geomorfologische kaart (BRO V2025-01, CC0) en de ARCHIS-steentijdmeldingen buiten de stuifzanden (`scripts/fase4/vondstrijk.py`, docs/FASE4.md): dekzandrug, -kop, -welving, gordeldekzandrug, dekzandplateau, smeltwaterheuvel en stuwwal; drempel ≥ 5 meldingen op ≥ 3 plekken, of een AMK-steentijdterrein met (zeer) hoge waarde en 2 (4) meldingen; stukken > 500 ha geknipt tot 250 m rond de meldingen. Gelderland 63, Drenthe 58, Noord-Brabant 57, Limburg 50, Overijssel 42, Utrecht 29, Noord-Holland 15, Fryslân 7, Groningen 6. Elk gebied is uitgewerkt: 2.896 ARCHIS-meldingen en 634 AMK-terreinen als vindplaats (3.530), 6.773 vondstregels (2.840 status A), hoofdstatus A bij 290 gebieden en C bij 37; citaatcheck 0 niet gevonden. Vlakken staan in `gebieden-vlakken.json` (kern +18 KB gzip). Gertenkamp: ARCHIS 28462 (grafheuvel met klokbeker-aardewerk) en RAAP 1706 (Hallstatt-C-urnenveld, andere ligging) staan beide bij het gebied, status O: een verschil tussen bronnen, geen fout in de atlas. Reparatie: `vpVondsten` zocht per vindplaats in alle vondsten (bij 4.910 vindplaatsen twee keer 7 s op de emulatie); nu via de index. Niet getest: echt op Bobs iPhone.

**Nieuw in 1.25.0:** DANS-voorselectie (`scripts/fase3/dans_voorselectie.py`, zonder rapporten te lezen): van de 75 open gebieden hebben 44 geen DANS-dataset binnen 100 m, 31 wel (7 met opgraving, proefsleuven of veldkartering). DANS-ronde D4 (de zes bovenste): Stuifzand bij Blijham (Wedderbergen: stuifzand uit de late middeleeuwen, 15e-16e eeuw bij de camping, twee neolithische bijlen tweedehands); Noordlaarderbosch, Uddelsche Buurtveld, Het Reestdal, Gertenkamp en Dwingeloosche Heide: niets aanvullends. Nog 69 open.

**Nieuw in 1.24.0:** de ARCHIS-laag (standaard aan) is op de emulatie (4G 1,6 Mbit/s, CPU 4x) na ca. 5,6 s zichtbaar (was 11,5 s): het gegevensbestand wordt direct na het eerste beeld opgehaald en krijgt de lijn voor zich, bijlagen, begrenzingen en details volgen daarna; tijd tot spelden onveranderd (3,10 s). DANS-verdiepingsronde D3 (na D3 nog 75 open): Boschhuizerbergen (Synthegra 2006, Spurkterdijk: stuifzand 20-55 cm, geen indicatoren); Grote Zand, Doornspijksche Heide, Orvelterzand, Zuid Hijkerzand en Planken Wambuis doorzocht zonder nieuwe steentijdvondsten. Niet getest: echt op Bobs iPhone.

**Nieuw in 1.23.0:** DANS-verdiepingsronde D2 (na D2 nog 81 open): Stuifzand bij Gastel (BAAC A-20.0274 Oude Strijper Aa: mesolithische vuursteenclusters in deelgebied 4, ca. 70-90 m van het vlak), Nieuwe Heide (RAAP 2023: oude landduinen met podzol; Houtens 1998 verstoord) en Nieuw Milligsche Zand (Synthegra 2018: dik stuifzand, geen indicatoren); De Riegels, Hijkerveld en Aalden doorzocht zonder nieuwe steentijdvondsten. De laag ARCHIS steentijd staat nu standaard aan (na het eerste beeld geladen; uitzetten wordt onthouden). Niet getest: echt op Bobs iPhone.

**Nieuw in 1.22.0:** DANS-verdiepingsronde D1 (`docs/wachtrij-dans-verdieping.json`, 93 actieve stuifzanden met alleen ARCHIS/AMK-bronnen; na D1 nog 87 open): verhalen uit rapporten voor Stroesche Zand (BAAC Stroe-Wolweg 2021: Mesolithicum, Midden-Neolithicum A, klokbeker), Uffelterveen (RAAP 2024: vuursteen in stuifzand), Weerter- en Budelerbergen (Mildner 1996 via Hissel e.a. 2012, tweedehands) en Loozerheide (bureauonderzoek 2013); Quin en Het Zand (Aa en Hunze) doorzocht zonder nieuwe steentijdvondsten. Laadtijd mediaan 3,11 s. Niet getest: echt op Bobs iPhone.

**Nieuw in 1.21.0:** landelijke AMK 2014 (RCE, CC BY 4.0, statisch) gesneden met de actieve stuifzanden en de gebieden met zichtbaar zand: 233 steentijdterreinen als vindplaats (middelpunt, nauwkeurigheid naar grootte) in 88 gebieden, 10 gebieden nieuw uitgewerkt (7 actieve stuifzanden), 78 aangevuld; wachtrij actief stuifzand nog 47 open, 37 doorzocht-niets, 3 later. Tikzones van vindplaatsen en ARCHIS-punten 44 px (dichtstbijzijnde wint). Kaart start op Detect-niveau (zoom 8, Utrecht). Zie CHANGELOG.md.

**Nieuw in 1.20.1:** vindplaatsen en ARCHIS-punten zijn ronde stippen in plaats van ruitjes (zelfde kleur, grootte en rand); gebiedsspelden blijven groter met dikke witte rand.

**Nieuw in 1.20.0:** kaartlaag ARCHIS steentijd (heel Nederland), standaard uit: 31.129 ARCHIS-1/2-meldingen (317 KB gzip, pas geladen bij aanzetten), groepen met teller onder zoom 10, losse punten erboven, kaartje met periode, soort vondst, meldingnummer, bron en licentie, link naar het gebied; filters werken mee. Laag aanzetten 2,1 s (4G, CPU 4x); laadtijd zonder laag 3,08 s. Het zijn meldingen, geen gecontroleerde vondsten; meldingen na 2015 ontbreken. Niet getest: echt op Bobs iPhone.

**Nieuw in 1.19.3:** één nauwkeurigheidscirkel (alleen het aangetikte punt, bij MultiPoint het aangetikte deelpunt), kleinere zachte symbolen, kaart schuift mee boven het kaartje; geen grens meer van 8/5 ARCHIS-meldingen per gebied: 1.144 vindplaatsen (was 824) en 2.641 vondsten (was 1.872); samenvattingen kloppen met het aantal. Beheer-werkkopie bewaart alleen wat afwijkt. Niet getest: echt op Bobs iPhone.

**Nieuw in 1.19.2:** de overzichtskaart is weer rustig: spelden die elkaar raken zijn één groep met een getal (eigen code, `hergroepeer()`); tik = inzoomen; geselecteerd gebied altijd los. Laadtijd 3,01 s (was 3,13 s). Niet getest: echt op Bobs iPhone.

**Nieuw in 1.19.1:** laadtijd terug op 3,14 s (was 4,08 s; meting zoals bij 1.17.0): vindplaatsen, vondsten, bronnen, wijzigingen en foto's laden pas na het eerste scherm. Standaard licht met een knop voor donker (bewaard in localStorage). De tien citaten uit de eerste rondes zijn nagelopen: alle teruggevonden (bronnencache hersteld, drie citaten in werk/ letterlijker gemaakt); citaatcheck 0 niet gevonden. Ongetest: weergave op een echte iPhone.

**Nieuw in 1.19.0:** ARCHIS versie 2 (RCE, 2002–2015, CC0) als bron via `meldingen.py archis2` (30.573 steentijdwaarnemingen, 14.065 niet in ARCHIS 1; ARCHIS 2 gaat voor bij hetzelfde nummer) en de 87 gebieden met zichtbaar zand (TOP10NL): 45 nieuw uitgewerkt, 5 actieve stuifzanden uitgewerkt, 57 gebieden aangevuld (160 vindplaatsen). Nu 824 vindplaatsen, 1.872 vondsten, 159 bronnen. Wachtrij actieve stuifzanden: 121 uitgewerkt, 50 open, 40 doorzocht-niets, 4 later; wachtrij zichtbaar zand: 47 uitgewerkt, 40 open (geen steentijdvondst binnen 100 m). `citaatcheck.py` hersteld en over de hele werkmap gedraaid (in 1.19.1 zijn de tien toen niet gevonden citaten afgehandeld). Laadtijd toen 4,1 s (in 1.19.1 hersteld naar 3,1 s). ARCHIS 2 heeft geen precisiekolom: punten staan op ca. 100 m. Ongetest: weergave op een echte iPhone.

**In 1.18.0:** ronde 8 van de actieve stuifzanden. Eén gebied uitgewerkt: Boswachterij Schoonloo (AMK-monument 2051, Elpermeer, Laat-Paleolithicum en Mesolithicum, uit de open kaartlaag AMK van de provincie Drenthe; terrein overlapt het vlak). Nieuwe vindroute: open provinciale AMK-lagen (Drenthe en Overijssel; Overijssel gaf geen treffer) en DANS-rapporten gezocht op de RD-coördinaat van het onderzoeksgebied (veld `dansSpatialPoint`), niet op naam. Vijf doorzocht zonder resultaat (Sahara, Krolsbergen, Kremboong, Teesselinksveld, Molenduinen), vijf op "later" met notitie. Nu 509 vindplaatsen, 1.208 vondsten, 156 bronnen. Nog open: 51 actieve stuifzanden, 42 doorzocht-niets, 6 later.

**Nieuw in 1.17.0:** ronde 7 van de actieve stuifzanden, via het meldingenbestand (`scripts/fase3/meldingen.py`, zie docs/MELDINGEN.md). 80 gebieden uitgewerkt met waarnemingen uit de open ARCHIS-1-database (DANS, stand 2002, RD-coördinaten, status O bij een ruime periode); 41 daarvan stonden ten onrechte als doorzocht-niets. 48 al uitgewerkte gebieden aangevuld. Rapportbijlagen met meldingentabellen zijn zeldzaam (38 van 4.891 rapporten). Nu 508 vindplaatsen, 1.207 vondsten, 155 bronnen. Nog open: 62 actieve stuifzanden zonder melding binnen 100 m, 37 doorzocht-niets, 1 later. Beheer-werkkopie past weer in de browseropslag (gebieden zonder wijziging worden niet bewaard); ARCHIS 1 is CC BY-SA 4.0 (bron, Over, README); snel laden: kern 1,5 MB plus `data/gebieden-details.json` op de achtergrond (spelden zichtbaar op trage 4G: was 4,8-5,4 s, nu 3,6 s). Niet gedaan: waarnemingen met alleen sporen of graven (zonder vondsten), meldingen na 2002 (ARCHIS 2/3 niet open).

**Nieuw in 1.16.0:** ronde 6 van de actieve stuifzanden. Uitgewerkt: Mooi Zeegse, Zeegserduinen, Stuifzand bij Taarlo, Stuifzand ten zuidwesten van Zuidlaren en Mantingerveld (ARCHIS-vondstmeldingen uit bijlage 3 van RAAP 5083 en 4966, status O waar de periode een bereik is); Mantingerzand aangevuld met een vondstmelding; Benderse Heide niet vast te stellen (notitie). Tien doorzocht zonder resultaat. Nu 114 vindplaatsen, 196 vondsten, 153 bronnen, 45 foto's. Van de actieve stuifzanden staan er 96 nog open in de wachtrij.

**Nieuw in 1.15.0:** ronde 5 van de actieve stuifzanden. Uitgewerkt: Hooge Stoep (Van der Kley 1939, Laat-Paleolithicum, laag betrouwbaar), Hullenzand, Balingerzand en Spaarbankbosch (Hoogeveen) (ARCHIS-vondstmeldingen met RD-coördinaten uit RAAP 4966, Mesolithicum), Uilenbergjes (rijksmonument, grafheuvels Neolithicum en/of Bronstijd, status O) en Voorste Veen (hunebed D10, 20 m buiten het vlak). Veertien doorzocht zonder resultaat, vijf op "later" met werkbestand. Aanwijzing: Benderse Heide (RAAP-notitie 1297). Nu 105 vindplaatsen, 176 vondsten, 151 bronnen, 45 foto's. Van de actieve stuifzanden staan er 108 nog open in de wachtrij.

**In 1.14.0:** ronde 4 van de actieve stuifzanden. Uitgewerkt: De Zanding, Otterlose Zand, Pampelse Zand, De Hoge Veluwe, Mosselse Zand, Holtingerzand (Havelte Groep). Vijftien doorzocht zonder resultaat. Let op: de volgorde in de wachtrij (DANS-vermeldingen bij de naam) werd bij de bovenste gebieden vervuild door naamgenoten elders. Nu 98 vindplaatsen, 162 vondsten, 148 bronnen, 44 foto's. Van de actieve stuifzanden staan er 133 nog open in de wachtrij.

**Nieuw in 1.13.0:** ronde 3 van de actieve stuifzanden. Uitgewerkt: De Strubben-Kniphorstbosch (Hamburgcultuur, Mesolithicum, TRB, hunebedden D7/D8), Boswachterij Sleenerzand (hunebed D49), Balloërveld, Gasterse Duinen (hunebed D10), Noorderduinen (hunebed D1), Holtesch (status O). Veertien doorzocht zonder resultaat, twee op "later". Nu 89 vindplaatsen, 147 vondsten, 143 bronnen, 41 foto's. Van de actieve stuifzanden staan er 154 nog open in de wachtrij.

**In 1.12.0:** ronde 2 van de actieve stuifzanden. Uitgewerkt: Weerterheide, Westerzand, Cadettenkamp, Postiljon (Trechterbekercultuur, rijksmonument, punt ca. 100 m), Lemelerberg (status O), Heuvingerzand (status O). Veertien doorzocht zonder resultaat. Nu 73 vindplaatsen, 137 vondsten, 132 bronnen. Van de actieve stuifzanden staan er 176 nog open in de wachtrij.

**Nieuw in 1.11.0:** wachtrij voor alle actieve stuifzanden (categorie 1) in `docs/wachtrij-actief-stuifzand.json` (Bob 12-12: eerst alle actieve stuifzanden, daarna alleen plekken waar echt zand op de kaart ligt). Zes uitgewerkt: Kootwijksche Veld (Hamburgcultuur, RAM 184, exact punt), Lange Duinen, Boshoverheide (RAM 209), Zuiderheide (RAM 271), Oirschotse Heide (Ahrensburgcultuur, BAAC 2023 en RAAP 1394), Schaopedobbe (CMA 8228, punt ca. 100 m). Dertien doorzocht zonder resultaat (open vraag in de data, `scripts/fase3/doorzocht.py`). Nu 32 uitgewerkte gebieden, 67 vindplaatsen, 131 vondsten, 124 bronnen. Van de actieve stuifzanden staan er 196 nog open in de wachtrij.

**Nieuw in 1.9.0:** kaartlaag "Stuifzand rond 1900" en 84 verdwenen stuifzanden (categorie 3) uit HGN 1900; bij elk stuifzandgebied de oppervlakte kaal zand rond 1900. Zie docs/FASE2.md.

**Nieuw in 1.8.1:** filters duidelijker; alle perioden aan = geen periodefilter (zie CHANGELOG).

**Nieuw in 1.8.0:** 17 vindplaatsen zonder punt kregen een ligging (kaartfiguren met RD-raster afgelezen, of afstand en richting bij een coördinaat in de bron); 43 van de 54 vindplaatsen staan nu met een ligging uit de bron op de kaart (138 punten). Zes gebieden extra uitgewerkt: Strabrechtse Heide, Dwingelderveld, Holtingerveld, De Malpie, Meinweg, Geeneindsche Heide (26 uitgewerkte gebieden, 113 vondsten, 112 bronnen). Vier nieuwe gebiedsfoto's. Zie CHANGELOG 1.8.0.

**Nog te doen voor vindplaatsen (na 1.8.0):** zonder plek blijven Oppenheim 1929 en Ten Pierick (Hulshorst), Schelmeer, Appelscha, vuistbijl Drouwen, De Vijfsprong, Maasvlakte 2, Geertjesgolf, Zeeland Ridges, de Holtingerhoek-vondsten (bijlage niet leesbaar) en de 22 vindplaatsen van RAAP 2902 op de Strabrechtse Heide (kaartbijlage nog niet afgelezen).

**Nieuw in 1.7.0:** vindplaatsen als eigen punten (stippen) op de kaart, volgens de nieuwe regel van Bob: staat de ligging in een openbare bron, dan mag hij op de kaart, met bron en nauwkeurigheid. 15 van de 41 vindplaatsen hebben nu een ligging op de kaart (57 punten): exact uit een coördinaat in de bron (Kootwijk 2, Drouwen 3×, Wekeromse Zand A3, D52a), afgelezen van een kaartfiguur met RD-raster (Kootwijkerzand: 37 + 8 punten uit figuur 13 van RAAP 7988), afgeleid van een beschrijving bij een coördinaat in de bron (Harskamp 2×, Beekhuizerzand) of de bekende plek zelf (Zandmotor, Kwintelooijen, Esbeek-onderzoeksgebied). 26 vindplaatsen hebben alleen een beschrijving ('alleen gebied'); zie CHANGELOG 1.7.0 voor waarom. Esbeek is niet meer gegeneraliseerd (RAM 243 publiceert het onderzoeksgebied); Assen blijft gegeneraliseerd (de bron schermt de ligging af).

**Nog te doen voor vindplaatsen (stand 1.7.0, grotendeels gedaan in 1.8.0):** Loonse en Drunense Duinen (9), Wekeromse Zand 238/259/260/732/733, Hulshorsterzand, Kootwijk 3/4, Lutterzand: de ligging staat alleen op kaartfiguren (IKAW-kaarten met RD-raster) of nergens; figuren aflezen zoals bij Kootwijk kan nog. Schelmeer (klokbeker) staat niet op een open kaart.

**Nieuw in 1.6.0:** echte foto's met een vrije licentie (Wikimedia Commons). 12 gebieden met een landschapsfoto (gebiedspagina, kaartjes, kaartje op de kaart), 13 voorbeeldfoto's van vondsttypen (ook gebruikt voor trapezium, segment en microkling). Registratie in `data/afbeeldingen.json`, bestanden in `img/` (4,3 MB), ophalen met `python3 -I scripts/afbeeldingen/haal.py`. Geen foto: Den Hout (status O), Esbeek en Omgeving Assen (kwetsbaar, bewust), Geertjesgolf, Zeeland Ridges, Harskampsche Zand, Wapserzand, Buurserzand (geen passende foto op Commons).

**Nieuw in 1.5.0:** zes stuifzanden extra uitgewerkt (Beekhuizerzand, Harskampsche Zand, Wapserzand, Lutterzand, Mantingerzand, Buurserzand). Nu 41 vindplaatsen, 93 vondsten, 105 bronnen. Nieuwe vindplaatsen hebben een veld `ligging` (plek volgens de bron, nauwkeurigheid, bron-ID's); alleen D52a heeft een coördinaat. De kaart toont vindplaatsen nog niet als punten (volgende ronde).

**Nieuw in 1.4.0:** op het beginscherm te zetten (manifest, iconen), opent offline (service worker), laadt sneller (kernbestand eerst, vlakken later), namen binnen beeld, rustiger gebiedspagina met bronknopjes en snel-naar-knopjes, bronnen als lijst met eigen bronpagina's, teller op Kaartlagen. Zie CHANGELOG.md.

**Nieuw in 1.3.0:** geen onderblad meer. Telefoon: kaart over het hele scherm of een volledige pagina, tabbalk onderin, vast kaartje bij een tik op een gebied, terugknop en "Op de kaart" op gebiedspagina's. Zie CHANGELOG.md.

**Nieuw in 1.2.0:** nieuw startscherm (zoeken, filterknop, kaartjes van uitgewerkte gebieden), spelden voor uitgewerkte gebieden, lichte stippen voor de rest, donkere kaart. Zie CHANGELOG.md.

**Nieuw in 1.1.0:** 1.342 stuifzandgebieden uit landelijke kaarten (fase 2) en zes uitgewerkte stuifzanden (fase 3). Alle kaartlagen getest. Zie CHANGELOG.md.


**1.9.2:** 169 stuifzandnamen uit fase 2 leesbaar en uniek (geen "bij Vught (Vught)" meer).

**1.9.1:** bronvermelding op de telefoon achter een ©-knopje; verdwenen stuifzanden zonder volgnummers in de naam.

## Werkt en is getest

Getest met `npm test` op iPhone 13, Pixel 7, iPad (gen 7) en desktop (Chromium-emulatie; nog niet op fysieke toestellen).

- Interactieve kaart van Nederland met zoomen, schaal en vijf categorieën plus de Doggerland-laag, elk aan/uit te zetten.
- Startscherm met zoekveld, knop Filters (met teller) en kaartjes van de uitgewerkte gebieden.
- Filters op categorie, bewijsstatus, periode, provincie, vondsttype (eigen scherm `#filters`) en vrije tekst; tellers per categorie; filters worden onthouden.
- Legenda achter een knop op de kaart (compact blok), met categorie én bewijsstatus.
- Gebiedspagina's met ID, ligging en nauwkeurigheid, toestand, toegankelijkheid, perioden, tijdlijn van landschap en mens, beweringen per onderwerp met status, betrouwbaarheid, bron en onzekerheid, archeologische en paleontologische vondsten apart, open vragen, ontbrekende onderwerpen en bronnen.
- Gevoelige vindplaatsen alleen als gegeneraliseerde cirkel, zonder coördinaat.
- Bronnenregister: compacte lijst met zoeken en filter op type; elke bron een eigen pagina (`#bron-<id>`) met de gebieden en vondsten die hem gebruiken.
- Beginscherm-app en offline (1.4.0): manifest, iconen, service worker met cache per versie; getest in Chromium (Playwright), niet op een echte iPhone.
- Telefoon (1.3.0): tabbalk onderin, kaart over het hele scherm met zoekbalk en filterknop, vast kaartje bij een tik op een gebied, volledige pagina's met terugknop, browser-terug/veeg-terug via adressen per scherm, geen overlap en geen horizontale overloop.
- Achtergrond: Esri lichtgrijs (donker: Esri donkergrijs) met plaatsnamen boven de gebieden (1.10.0); BRT, luchtfoto en OSM kiesbaar.
- Fallbackkaart met provinciegrenzen als de achtergrondtegels niet laden.
- Beheeromgeving: gebieden, vondsten, vindplaatsen en bronnen toevoegen en wijzigen met directe controle; CSV- en GeoJSON-import met voorcontrole; export naar GeoJSON, JSON en CSV; logboek.
- Gegevenscontrole (`npm run validate`): 0 fouten, 10 waarschuwingen (7 bronnen zonder online versie, 2 zonder jaartal, B-019 link werkt niet).
- Bronnenbewaking (1.4.1): `npm run bewaak`; elke maandag 03:23 via een systemd-timer op de thuisserver; kapotte bron of kaartlaag → issue met label `storing`. Sinds 1.4.2 gaat de linkstatus ook mee in de beheer-CSV.

## Nog niet getest

- ~~PDOK- en OSM-achtergrondkaarten en de WMS-lagen~~: getest op 11-12-2026, werken (geomorfologie had een verkeerde laagnaam, gerepareerd).
- (oud) **PDOK- en OSM-achtergrondkaarten en de WMS-lagen (AHN, geomorfologie, bodem).** De ontwikkelomgeving had geen toegang tot die servers. De URL's volgen de PDOK-documentatie, maar zijn gemarkeerd als *ongetest*. Controleer ze na publicatie; laadt een laag niet, dan toont de app een melding.
- De gepubliceerde GitHub Pages-versie: er is nog geen repository. De workflow staat klaar.
- Fysieke iPhone en Android (alleen emulatie).

## Data: bewust klein

11 voorbeeldregistraties, 8 vindplaatsen, 22 vondsten, 41 bronnen. Alles staat op *voorbeeld*.

| Gebied | Categorie | Status | Opmerking |
|---|---|---|---|
| Hulshorsterzand | 1 | A (laag) | Microlithen alleen uit een amateurbron van 1929 |
| Kootwijkerzand | 1 | C | Archeologie nog niet geïnventariseerd |
| Loonse en Drunense Duinen | 1 | C | Archeologie nog niet geïnventariseerd |
| Den Hout (Oosterhout) | 4 | **O** | Geen bron gevonden voor steentijdvondsten; mogelijke verwarring met een andere vindplaats 'Oosterhout' |
| Esbeek | 4 | A | Gevoelig, gegeneraliseerd |
| Omgeving Assen | 4 | A | Gevoelig, gegeneraliseerd |
| Geertjesgolf / Westplas | 5 | A | Mammoetresten alleen uit nieuwsbericht |
| Kwintelooijen | 5 | A | Puntlocatie onnauwkeurig (typefout in bron) |
| Zandmotor | Doggerland | A | Berkenpek-vondst, PNAS 2019, met tegenreactie |
| Maasvlakte 2 | Doggerland | A | Paleontologie deels uit nieuwsberichten |
| Zeeland Ridges ('Krijn') | Doggerland | A | Geen kaartlocatie |

Te verifiëren bronnen: afgewerkt op 12-12-2026 (zie CHANGELOG 1.4.1). Nog open: jaartal van B-069 en B-086 (staat niet in de pdf); B-039 inhoudelijk nalezen (pdf weigert robots); geen online versie van B-051, B-052, B-053, B-058, B-059, B-097, B-098.

## Ontbreekt nog

- Categorie 3 (stuifzandrelicten): 89 gebieden (5 uit de GMK, 84 uit HGN 1900). Stuifzand dat vóór ca. 1890 al verdween (TMK 1850) ontbreekt nog.
- Historische kaartlaag (bijv. TMK 1850): open bron nog kiezen.
- Datering van Laat-Paleolithicum, Mesolithicum en Neolithicum: bewust leeg tot er een bron (ABR van de RCE) is gekoppeld.
- Culturen zonder bron (Hamburg, Federmesser/Tjonger, Ahrensburg, neolithische culturen) staan als `bron_nodig`.
- Foto's: 8 uitgewerkte gebieden zonder foto (zie boven). Vondsttypen zonder voorbeeldfoto: o.a. Levallois, bijl/dissel, berkenpek, megafauna, menselijke resten (bewust niet).
- Puntclustering en opsplitsing per provincie (pas nodig bij honderden records).
- Publicatie vanuit de beheeromgeving gaat nu via export → commit. Rechtstreeks publiceren kan later via de GitHub API.
