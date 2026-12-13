"""Gedeelde hulpjes voor de zoekscripts van fase 3 (gebiedsvlakken in RD, wachtrij, werkmap)."""
import json, os
import pyproj
from shapely.geometry import shape
from shapely.ops import transform

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DANS = os.environ.get('DANS_MAP') or os.path.join(REPO, 'werk', 'dans')          # tussenbestanden (niet in git)
NAAR_RD = pyproj.Transformer.from_crs(4326, 28992, always_xy=True).transform
NAAR_WGS = pyproj.Transformer.from_crs(28992, 4326, always_xy=True).transform


def wachtrij_ids(bestand='docs/wachtrij-actief-stuifzand.json', status='open'):
    w = json.load(open(os.path.join(REPO, bestand), encoding='utf-8'))
    return {g['id'] for g in w['gebieden'] if g['status'] == status}


def vlakken_rd(ids):
    """{id: (naam, vlak in RD)} voor de gevraagde gebiedsnummers."""
    g = json.load(open(os.path.join(REPO, 'data', 'gebieden.geojson'), encoding='utf-8'))
    return {f['properties']['id']: (f['properties']['naam'], transform(NAAR_RD, shape(f['geometry'])))
            for f in g['features'] if f['properties']['id'] in ids and f.get('geometry')}
