# Meldingenbestand: ARCHIS-meldingen ruimtelijk snijden met de gebiedsvlakken (sinds 1.17.0)

Zoeken op naam mist veel (zie CHANGELOG 1.16.0 en 1.17.0). Daarom worden meldingen met coördinaten gesneden met de vlakken van alle categorie-1-gebieden en de al uitgewerkte gebieden (binnen het vlak of op ten hoogste 100 m).

Alles werkt vanuit `scripts/fase3/meldingen.py`. De tussenbestanden staan in `werk/meldingen/` (niet in git; kopie in `/root/gisdata/steentijd/werk-fase3/meldingen/`).

## Stappen

| Stap | Opdracht | Wat het doet |
|---|---|---|
| zoek | `python3 scripts/fase3/meldingen.py zoek` | Zoekt via de DANS-API (`archaeology.datastations.nl/api/search`, type file) open pdf's van 0,4 tot 150 MB. Vragen: regio's (Drenthe, Veluwe, Gelderland, Overijssel, Noord-Brabant, Limburg, Utrecht, Gooi, Friesland, Groningen) × zoektermen, gemeenten van de actieve stuifzanden × zoektermen en de gebiedsnamen. Schrijft `kandidaten.json` en `zoekvragen.json` (hervat waar het ophield). |
| haal | `python3 scripts/fase3/meldingen.py haal --max 1000 --tijd 1500` | Haalt de pdf's op (tijdelijk in `werk/meldingen/pdf/`, daarna gewist; `--bewaar` houdt ze), leest met `pdftotext -layout` tabelregels met meldingnummer, RD-x en RD-y (gewone vorm: nummer, x, y op één regel, vervolgregels erbij) en schrijft ze naar `ruw.jsonl` met bron (DOI, datafile, rapport), pagina en de regel als citaat. `manifest.json` onthoudt per rapport het aantal regels; 0 regels betekent: geen tabel in deze vorm, niet: er ligt niets. `--doi` haalt alle pdf's van een dataset, `--bestand` een datafile. |
| archis1 | `python3 scripts/fase3/meldingen.py archis1` | Leest de open DANS-dataset *Archis - versie 1* (Brandt & Wiemer 2002, doi 10.17026/DANS-ZAT-AZ7M, stand 1-6-2002): tabellen `waarneming` (RD-coördinaten, precisie) en `artefacten` (ABR-codes), met de verwijzingstabellen voor namen. Alleen waarnemingen met een steentijdartefact (periode PALEO*/MESO*/NEO*, of vuursteen zonder datering). Namen van vinders en melders worden niet gelezen. Schrijft `ruw-archis1.jsonl`. |
| snijd | `python3 scripts/fase3/meldingen.py snijd` | Ontdubbelt op meldingnummer (ARCHIS-1-nummers krijgen het voorvoegsel `A1-`), schrijft `meldingen.csv` (nummer, RD-x, RD-y, klasse, periode, vondstsoort, bron, pagina, citaat) en snijdt de steentijdmeldingen met de vlakken: `treffers.csv` (gebied-ID, naam, wachtrijstatus, melding, afstand in m). ARCHIS-waarnemingen met alleen een kilometerhok (precisie 0) tellen niet mee. |

## Van treffer naar atlas

1. `python3 scripts/fase3/werkbestand.py --statussen open doorzocht-niets later --max 8` maakt `werk/fase3/<GB>.json` voor gebieden die nog niet zijn uitgewerkt (de 8 dichtstbijzijnde meldingen; de samenvatting noemt het totaal). `--uitgewerkt --max 5` maakt `werk/fase3/aanvullen/<GB>.json` voor al uitgewerkte gebieden. Nummers die al in de atlas staan (ook als `15.769`) worden overgeslagen.
2. `python3 scripts/fase3/citaatcheck.py werk/fase3` controleert elk citaat, ook de liggingscitaten, tegen de brontekst (ARCHIS-1: de regel in het tekstbestand).
3. `python3 scripts/fase3/importeer.py` (nieuwe gebieden; de open vraag "niets gevonden" verdwijnt) en `python3 scripts/fase3/aanvullen.py` (aanvullingen).
4. `python3 scripts/fase3/werkbestand.py --wachtrij` zet de wachtrij bij (status `uitgewerkt`, notitie "meldingenbestand <datum>"; de andere gebieden krijgen de notitie dat er geen melding binnen 100 m ligt).
5. `npm run kaartbestanden`, `npm run validate`, `npm test`.

## Regels en beperkingen

- Alleen wat in de tabelregel staat. Periode breed of onzeker (bijvoorbeeld PALEO-IJZ, of begin en einde in een andere periode): status O, periode "niet nader gedateerd". Begin en einde in dezelfde steentijdperiode (bijvoorbeeld MESO-MESOL): die periode, status A, betrouwbaarheid middel.
- Ligging zoals de bron geeft: RD-coördinaat, nauwkeurigheid `ca. 100 m` (ARCHIS-1-precisie 1 en 2, rapportbijlagen), `exact` bij ARCHIS-1-precisie 3. In de tekst staat de nauwkeurigheid van de bron zelf.
- ARCHIS 1 is de stand van 2002. Nieuwere meldingen (ARCHIS 2 en 3, zonder open bron) ontbreken; dat staat als open vraag bij elk gebied.
- Rapportbijlagen met tabellen in deze vorm zijn zeldzaam: van 4.891 verwerkte rapporten hadden er 38 zulke tabellen (vooral RAAP 4966 en 5083, de gemeentelijke beleidskaart van Aa en Hunze). Van de overige rapporten staan de ARCHIS-waarnemingen in lopende tekst zonder coördinaten.
- Aantallen per melding: per gebied maximaal 8 (nieuw) of 5 (aanvulling) meldingen en per melding maximaal 6 soorten vondsten. Meer treffers staan in `treffers.csv`.
