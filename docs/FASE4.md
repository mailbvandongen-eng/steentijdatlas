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

### Gertenkamp (GB-0113), ARCHIS 28462

ARCHIS 1 (stand 2002) heeft bij 28462 een grafheuvel (opmerking "Grafheuvel."), klokbeker-aardewerk met touwindrukversiering en een vuursteenfragment ("Kleines Feuersteinfragment (Schaber?)"), gedateerd Laat-Neolithicum B, coördinaat 209700/391600 (De Hamert). Dat staat zo in de atlas: geen fout bij ons. RAAP-notitie 1706 (Moonen 2006, p. 7) zegt dat 28462 een door Holwerda opgegraven Hallstatt-C-urnenveld uit de 7e eeuw voor Christus is en dat de coördinaten volgens de locatiebeschrijving en de figuren van Holwerda (1915) niet kloppen (het grafveld wordt ca. 700-1000 m naar het noordoosten vermoed). Dit is een verschil tussen bronnen; beide staan bij het gebied (bewering status O met beide bronnen, open vraag, opmerking bij VP-0129). Holwerda zelf is niet ingezien.
