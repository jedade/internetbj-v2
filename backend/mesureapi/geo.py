"""Localisation des mesures : point → commune (point dans polygone), nom de ville → commune.

Pas de PostGIS : 77 polygones simplifiés suffisent, testés en mémoire avec une boîte englobante.
"""
import json
import unicodedata
from functools import lru_cache
from pathlib import Path

from mesureapi.constants import COORD_DECIMALS

DATA_FILE = Path(__file__).resolve().parent / "data" / "communes_benin.geojson"
# Bénin : boîte englobante large (contrôle des coordonnées reçues)
BENIN_BBOX = (0.7, 6.1, 3.9, 12.5)  # lon min, lat min, lon max, lat max


def load_geojson():
    return json.loads(DATA_FILE.read_text(encoding="utf-8"))


def _in_ring(lon, lat, ring):
    inside = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i]
        xj, yj = ring[j]
        if (yi > lat) != (yj > lat) and lon < (xj - xi) * (lat - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


def _bbox(rings):
    xs = [p[0] for p in rings[0]]
    ys = [p[1] for p in rings[0]]
    return min(xs), min(ys), max(xs), max(ys)


@lru_cache(maxsize=1)
def _index():
    from mesureapi.models import Commune

    return [(c.pk, _bbox(c.geometry), c.geometry) for c in Commune.objects.all()]


def reset_cache():
    _index.cache_clear()


def in_benin(lat, lon):
    lon_min, lat_min, lon_max, lat_max = BENIN_BBOX
    return lat is not None and lon is not None and lat_min <= lat <= lat_max and lon_min <= lon <= lon_max


def locate(lat, lon):
    """Commune contenant le point, ou la plus proche à moins de ~3 km (côte, lagune, imprécision)."""
    if not in_benin(lat, lon):
        return None
    from mesureapi.models import Commune

    for pk, (x0, y0, x1, y1), rings in _index():
        if x0 <= lon <= x1 and y0 <= lat <= y1:
            if _in_ring(lon, lat, rings[0]) and not any(_in_ring(lon, lat, h) for h in rings[1:]):
                return Commune.objects.get(pk=pk)
    # hors de tout polygone (limites simplifiées) : commune dont un sommet est le plus proche
    best, best_d = None, 0.03 ** 2
    for pk, _, rings in _index():
        for x, y in rings[0]:
            d = (x - lon) ** 2 + (y - lat) ** 2
            if d < best_d:
                best, best_d = pk, d
    return Commune.objects.get(pk=best) if best else None


def normalize(name):
    s = unicodedata.normalize("NFD", name or "").encode("ascii", "ignore").decode().lower()
    return "".join(ch for ch in s if ch.isalnum())


# Quartiers et arrondissements fréquents dans les bases de géolocalisation IP → commune
IP_CITY_ALIASES = {
    "godome": "abomey-calavi",
    "calavi": "abomey-calavi",
    "akpakpa": "cotonou",
    "fidjrosse": "cotonou",
    "cadjehoun": "cotonou",
    "seme": "seme-podji",
    "ekpe": "seme-podji",
    "dogbo": "dogbo-tota",
}


def commune_from_city(city):
    """Commune correspondant à un nom de ville (géolocalisation IP), sinon None."""
    from mesureapi.models import Commune

    key = normalize(city)
    if not key:
        return None
    code = IP_CITY_ALIASES.get(key)
    if code:
        return Commune.objects.filter(code=code).first()
    for c in Commune.objects.all():
        if normalize(c.name) == key:
            return c
    return None


def round_coord(v):
    return None if v is None else round(float(v), COORD_DECIMALS)
