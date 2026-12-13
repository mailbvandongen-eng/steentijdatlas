"""1.26.0: vindplaats VP-0129 (Gertenkamp, ARCHIS 28462) krijgt een opmerking over het verschil tussen ARCHIS 1 en RAAP-notitie 1706 (zie docs/FASE4.md).
De bewering zelf komt uit werk/fase3/aanvullen/GB-0113.json (aanvullen.py). Herhaalbaar."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'fase3'))
import importeer as I
d = I.laad('vindplaatsen.geojson')
for f in d['features']:
    if f['properties']['id'] == 'VP-0129':
        f['properties']['opmerking'] = ("Complextype en context niet overgenomen. Let op: de bronnen verschillen over dit nummer; zie de bewering over ARCHIS-waarneming 28462 bij Gertenkamp "
                                        "(ARCHIS 1: grafheuvel met klokbeker-aardewerk; RAAP-notitie 1706: Hallstatt-C-urnenveld, ligging mogelijk ca. 700-1000 m ten noordoosten).")
I.bewaar('vindplaatsen.geojson', d)
