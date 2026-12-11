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

Fase 3 (`scripts/fase3/importeer.py`) leest `werk/fase3/*.json` (bronnenonderzoek met citaten; niet in git omdat de citaten coördinaten uit rapporten kunnen bevatten; kopie in `/root/gisdata/steentijd/werk-fase3`).
