# Fase 2: stuifzanden uit landelijke kaarten

`scripts/fase2/bouw_stuifzand.py` maakt de stuifzandgebieden. De brondata zijn te groot voor de repo; haal ze op in een map (standaard `/root/gisdata/steentijd`):

| Bestand | Bron |
|---|---|
| `hab.json` | WFS `IMNa_NDVH:ndvh_habitat_tc_2000` van geoservices.portaalnatuurenlandschap.nl, filter `legend_code IN ('H2310','H2320','H2330')`, `srsName=EPSG:28992`, GeoJSON |
| `gmk/bro-geomorfologischekaart.gpkg` | ATOM-download https://service.pdok.nl/tno/bro-geomorfologische-kaart/atom/downloads/bro-geomorfologischekaart.zip |
| `geogebied.json`, `plaatsen.json` | PDOK OGC API TOP10NL: `geografisch_gebied_vlak`, `plaats_vlak` (`scripts/fase2/download_ogc.py`) |
| `gemeenten.json` | PDOK OGC API Bestuurlijke gebieden: `gemeentegebied` |

Daarna: `python3 scripts/fase2/bouw_stuifzand.py <map>` (±2 minuten; nodig: `pip install shapely pyproj`) en `npm run validate`.

Werking:
1. Alle stuifzandvlakken samenvoegen.
2. Opdelen langs benoemde TOP10NL-gebieden (namen met zand/duin eerst; namen > 5.000 ha zoals "Veluwe" tellen niet).
3. Restjes binnen 100 m bij het dichtstbijzijnde gebied; de rest groeperen en "Stuifzand bij <plaats>" noemen. Kleiner dan 3 ha valt weg.
4. Bestaande ID's blijven: koppeling op naam (`top10_naam`) en anders op overlap. Handwerk (beweringen zonder `auto`) blijft staan.
5. Namen (sinds 1.9.2, functie `unieke_namen`): zelfde regel als bij HGN 1900. "Stuifzand bij <plaats>" dat vaker voorkomt krijgt zijn ligging ten opzichte van die plaats, berekend uit de kaart ("Stuifzand ten noorden van Wezep", "Stuifzand in Ommen", zo nodig "ca. 2 km ten zuidwesten van Wezep"), daarna "tussen <plaats> en <dichtstbijzijnde andere woonplaats>" en ten slotte "noordelijk/zuidelijk deel" (bij meer stukken de windrichting t.o.v. het midden). Een echte TOP10NL-naam die in meer gemeenten voorkomt, krijgt de gemeente erachter ("Molenheide (Laarbeek)"); in dezelfde gemeente het deel ("Lommerheide, noordelijk deel"). Nooit "Stuifzand bij Vught (Vught)" en nooit een volgnummer.
   Alleen de namen opnieuw afleiden, zonder de brondata opnieuw te verwerken: `python3 scripts/fase2/bouw_stuifzand.py --alleen-namen` (nodig: `plaatsen.json` in de bronmap), daarna `npm run kaartbestanden`.

## Stuifzand rond 1900 en verdwenen stuifzanden (HGN 1900, versie 1.9.0)

`scripts/fase2/bouw_hgn1900.py` (draai ná `bouw_stuifzand.py`, want dat script vervangt automatische beweringen; daarna `npm run kaartbestanden`). Nodig: `pip install rasterio scipy shapely pyproj`.

| Bestand | Bron |
|---|---|
| `hgn1900/1900/HGN_1900.tif` | HGN 1900, Wageningen Environmental Research, via lgn.nl/bestanden (zip met raster, legenda en Alterra-rapport 573). CC BY 4.0, naamsvermelding "CC BY 4.0 Wageningen Environmental Research". Bob heeft de download aangevraagd (12-12-2026). |
| `gmk/…gpkg`, `plaatsen.json`, `gemeenten.json` | zoals hierboven |

Werking:
1. Klasse 9 "stuifzanden en zandplaten" (58.858 ha). Volgens het rapport (p. 32) zitten daar ook kustduinen, rivierduinen, zandplaten in de rivier en stranden in.
2. Kust eruit, met de GMK als objectieve grens: cellen op mariene landvormen (genese 7), kustduin (L53, H52), stuifdijk (B59) of afgegraven duin/strandwal (M92); elk aaneengesloten stuk binnen 1 km daarvan; en stukken die voor meer dan de helft buiten de GMK liggen binnen 2 km van open water dat met zee verbonden is (strand, opgespoten land).
3. Rivier eruit: stukken voor meer dan de helft op fluviatiele landvormen (genese 4), of voor meer dan de helft buiten de GMK en binnen 100 m van open water.
4. Over blijft ca. 14.450 ha kaal zand in het binnenland: de laag `data/stuifzand1900.geojson` (446 vlakken ≥ 1 ha, trapjesrand afgerond met +25/−50/+25 m, vereenvoudigd tot 10 m).
5. Wat rond 1900 stuifzand was en nu buiten elk huidig stuifzandgebied valt (50 m speling), stukken binnen 100 m samen en ≥ 3 ha, wordt categorie 3: 84 gebieden, samen ca. 1.380 ha, met naam "Voormalig stuifzand bij <plaats>". De meeste stuifzand van rond 1900 ligt nog binnen de huidige gebieden: de GMK kartert de landvorm, ook onder bos.
6. Elk bestaand stuifzandgebied krijgt `stuifzand1900_ha` en een automatische bewering (`auto: "hgn1900"`).

Namen: zoals fase 2 ("Voormalig stuifzand bij <woonplaats>"). Komt een naam vaker voor, dan krijgt elk gebied zijn ligging ten opzichte van die woonplaats, berekend uit de kaart: richting (8 windstreken), zo nodig met afstand in km, daarna "tussen <plaats> en <dichtstbijzijnde andere woonplaats>" en voor twee stukken vlak naast elkaar "noordelijk/zuidelijk deel". Nooit een volgnummer.

Let op: de kaartbladen achter HGN 1900 zijn verkend tussen ongeveer 1880 en 1925, gemiddeld 1888 (rapport p. 15). Brabant en Drenthe rond 1900, West- en Midden-Nederland rond 1880, Friesland rond 1925. Niet geschikt op perceelniveau.

Meldingen ruimtelijk snijden (ARCHIS-1 en rapportbijlagen): zie docs/MELDINGEN.md.

Fase 3 (`scripts/fase3/importeer.py`) leest `werk/fase3/*.json` (bronnenonderzoek met citaten; niet in git omdat de citaten coördinaten uit rapporten kunnen bevatten; kopie in `/root/gisdata/steentijd/werk-fase3`).

## Gebieden met zichtbaar zand (1.19.0)

Bob (12-12-2026): na de actieve stuifzanden alleen die plekken uitwerken waar je echt zand op de kaart ziet. `python3 -I scripts/fase2/zandzichtbaar.py haal` haalt per niet-categorie-1-gebied het TOP10NL-zand (PDOK OGC API, collectie `terrein_vlak`, `typelandgebruik = zand`) en cachet het in `werk/zandzichtbaar/cache/`; `reken` snijdt met het gebiedsvlak, laat afgravingen en kustduinen volgens de geomorfologische kaart weg (zoals `bouw_hgn1900.py`) en schrijft `werk/zandzichtbaar/resultaat.csv` (drempel 0,5 ha: 87 gebieden, 176 ha); `wachtrij` maakt `docs/wachtrij-zandzichtbaar.json` (status blijft behouden). Licentie TOP10NL volgens de PDOK-landingspagina: CC BY 4.0. Uitwerken: `docs/MELDINGEN.md` (`werkbestand.py --zand`). Gebieden zonder zichtbaar zand worden niet uitgewerkt.
