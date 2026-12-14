# Roadmap

## Fase 1: Fundament (afgerond, zie STATUS.md)

Werkende app, kaart, categorieën, filters, legenda, datamodel, gebiedspagina's, bronnenregister, beheeromgeving, tests.

## Fase 2: Landelijke stuifzandinventarisatie (categorie 1, 2 en 3) — afgerond in 1.1.0

Gedaan met de habitattypenkaart en de Geomorfologische Kaart (zie docs/FASE2.md). Historische relicten via HGN 1900: gedaan in 1.9.0 (84 verdwenen stuifzanden, laag "Stuifzand rond 1900"). Nog open: oudere kaarten (TMK ca. 1850) voor stuifzand dat vóór 1900 al verdween.

Aanpak per provincie, alle twaalf, niet alleen de bekende natuurgebieden:

1. **Actieve stuifzanden**: begrenzingen van habitattype H2330 (zandverstuivingen) en H2310/H2320 uit de Natura 2000-habitatkaarten.
2. **Gefixeerde en beboste stuifzanden**: landvormen 'stuifzandduinen' en 'stuifzandvlakten' uit de Geomorfologische Kaart Nederland (BRO, via PDOK WFS), gecombineerd met de bodemkaart.
3. **Historische relicten**: stuifzand op de Topografische Militaire Kaart (ca. 1850) en Bonnebladen vergelijken met nu; waar het verdwenen is → categorie 3.
4. Een importscript (`scripts/`) dat WFS-resultaten omzet naar GeoJSON in het atlasformaat, met de dienst als bron en status C.

## Fase 3: Archeologische verdieping per stuifzandgebied — vierentwintig afgerond (1.1.0, 1.5.0, 1.8.0 en 1.11.0)

Gedaan in 1.1.0: Hulshorsterzand, Kootwijkerzand, Loonse en Drunense Duinen, Wekeromse Zand, Aekingerzand, Drouwenerzand. Gedaan in 1.5.0: Beekhuizerzand, Harskampsche Zand, Wapserzand, Lutterzand, Mantingerzand, Buurserzand (de laatste twee zonder steentijdvondsten in de bronnen). Gedaan in 1.8.0: Strabrechtse Heide, Dwingelderveld, Holtingerveld, De Malpie, Meinweg, Geeneindsche Heide (gekozen op beschikbare openbare bronnen; Gasselterveld, Elspeet en Weerterheide afgevallen, zie CHANGELOG). Gedaan in 1.11.0: Kootwijksche Veld, Lange Duinen, Boshoverheide, Zuiderheide, Oirschotse Heide, Schaopedobbe; dertien actieve stuifzanden doorzocht zonder resultaat.

**Werkwijze vanaf 1.11.0 (Bob 12-12-2026):** eerst alle actieve stuifzanden (categorie 1), per zes, volgens de wachtrij in `docs/wachtrij-actief-stuifzand.json` (statussen open / uitgewerkt / doorzocht-niets / later). Daarna alleen plekken waar echt zand op de kaart ligt. Bovenaan de wachtrij: Lemelerberg, Weerterheide, Westerzand, Heuvingerzand, Cadettenkamp, Postiljon. Oudere kandidaten: Kamperzand/Holtingerzand (Havelte, o.a. Stapert 1986), overige gebieden uit RAAP-rapport 2942; kies op bronnen, niet op naam; bij elk gebied de ligging van vindplaatsen vastleggen zoals de bron die geeft.

Per gebied: ARCHIS-onderzoeksmeldingen en -waarnemingen, DANS-rapporten, provinciale verwachtingskaarten, publicaties (Paleo-aktueel, Grondboor & Hamer, Westerheem, Archeologie in Nederland), AWN-afdelingen en PAN. Eerst de bekende stuifzanden: Kootwijkerzand, Loonse en Drunense Duinen, Hulshorsterzand, Aekingerzand, Drouwenerzand, Wekeromse Zand.

## Fase 4: Landelijke uitbreiding (zie docs/FASE4.md)

Vondstrijke akkers en dekzandruggen (categorie 4), rivierterrassen, beekdalen en duinen, zand- en grindwinningen (categorie 5), en systematisch Doggerland: suppletielocaties van Rijkswaterstaat koppelen aan herkomstgebieden van het zand.

1. **Stap 1, gedaan in 1.26.0:** vondstrijke zandgebieden (dekzandruggen e.d., stuwwallen) uit GMK + ARCHIS + AMK: 327 gebieden in categorie 4.
2. **Stap 2, gedaan in 1.27.0:** rivierduinen en donken (GMK B57), 86 gebieden (cat4, subtype rivierduin); drempel 1 AMK-steentijdterrein of 2 meldingen. **Stap 2b, gedaan in 1.28.0:** 68 extra gebieden uit AMK-omschrijvingen die zelf donk, rivierduin of stroomrug noemen (subtypes rivierduin en stroomrug).
3. **Stap 3, gedaan in 1.28.0:** kaartlagen Suppleties (RWS-database 1952-2025 plus programma 2026) en Zandwinvakken Noordzee; winvak bij een suppletie alleen waar de bron het zegt. Open: een open bron met het winvak per uitgevoerde suppletie (zou de koppeling uitbreiden); nieuwe Doggerland-gebieden alleen met bewijs uit publicaties.
4. **Stap 4, gedaan in 1.29.0:** pingoruïnes en beekdalranden: 33 gebieden rond pingoruïnes en andere ijstijdlaagten met veen (GMK N21, N11 en N22/N51 met veen; rand 150 m; ≥ 1 AMK-terrein of ≥ 2 meldingen) en 53 stroken van hoogstens 150 m aan de hoge kant van een beekdal (GMK R42, R46, M44; geknipt rond clusters; ≥ 5 meldingen op ≥ 3 plekken of de AMK-regel). Subtypes pingoruine en beekdalrand.

**Fase 4 is hiermee af.** Wat er nog mogelijk is (niet gepland, elk alleen na akkoord van Bob):
- Een onderbouwde randbreedte: de afstand van mesolithische vindplaatsen tot de oever uit gepubliceerde onderzoeken (bijv. Drenthe, Oost-Friesland) lezen en de 150 m daarmee vervangen of bevestigen.
- Hoogte erbij (AHN): de "hoge kant" van beekdalen en de randen van pingoruïnes controleren met echte hoogtegegevens in plaats van alleen landvormen.
- Een tweede route voor beekdalranden en vennen via AMK-omschrijvingen die zelf een beekdal, ven of oever noemen (zoals stap 2b voor donken).
- Verdieping per gebied: DANS-rapporten lezen voor de gebieden met de meeste vondsten (zoals bij de stuifzanden), en de vindplaatsen in de nieuwe gebieden nalopen op echte ligging.
- Open winvak per uitgevoerde suppletie (stap 3) en nieuwe Doggerland-gebieden alleen met bewijs uit publicaties.
- ARCHIS-meldingen na 2015 en een nieuwere AMK, zodra die open komen.


## Fase 5: Verdieping

Landschapsreconstructies per periode, interactieve tijdlijn over de hele atlas, AHN-hoogteprofielen, uitgebreide vondstcatalogi met afbeeldingen, en eventueel een afgeschermde laag met exacte locaties voor bevoegde onderzoekers.
