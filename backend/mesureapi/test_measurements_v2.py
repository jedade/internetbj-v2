"""Mesures citoyennes v2 : localisation par commune, envoi anonyme, carte agrégée, vie privée."""
import pytest
from django.core.cache import cache
from django.urls import reverse
from rest_framework.test import APIClient

from mesureapi import geo
from mesureapi.models import Commune, Measurement


@pytest.fixture(autouse=True)
def locmem(settings):
    settings.CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache", "LOCATION": "mesures"}}
    cache.clear()
    geo.reset_cache()


@pytest.fixture
def api():
    return APIClient()


def speed(**kw):
    return {"kind": "speed", "download_mbps": 20, "upload_mbps": 5, "ping_ms": 40, **kw}


@pytest.mark.django_db
def test_communes_loaded_and_located():
    assert Commune.objects.count() == 77
    assert Commune.objects.filter(department="Ouémé").count() == 9
    assert geo.locate(6.3654, 2.4183).code == "cotonou"
    assert geo.locate(9.3372, 2.6303).code == "parakou"
    assert geo.locate(6.13, 1.22) is None  # Lomé
    assert geo.commune_from_city("Godome").code == "abomey-calavi"
    assert geo.commune_from_city("Porto Novo").code == "porto-novo"


@pytest.mark.django_db
def test_gps_measure_is_rounded_and_has_no_ip(api):
    r = api.post(reverse("v2:measurements"), speed(location_source="gps", lat=6.367123, lon=2.418345, accuracy_m=20),
                 format="json", REMOTE_ADDR="41.138.1.2")
    assert r.status_code == 201 and r.json()["commune"]["code"] == "cotonou"
    m = Measurement.objects.get()
    assert (m.lat, m.lon) == (6.37, 2.42)
    assert m.ip_hash and "41.138" not in m.ip_hash and len(m.ip_hash) == 64


@pytest.mark.django_db
def test_manual_ip_and_validation(api):
    url = reverse("v2:measurements")
    r = api.post(url, speed(location_source="manual", commune="natitingou", lat=1, lon=1), format="json")
    assert r.json()["commune"]["code"] == "natitingou" and Measurement.objects.get().lat is None
    r = api.post(url, speed(location_source="ip", city="Godome", lat=6.39, lon=2.35), format="json")
    assert r.json()["commune"]["code"] == "abomey-calavi"
    assert api.post(url, speed(location_source="manual"), format="json").status_code == 400
    assert api.post(url, {"kind": "speed", "location_source": "none"}, format="json").status_code == 400
    assert api.post(url, speed(download_mbps=-3), format="json").status_code == 400
    # hors du Bénin : enregistrée mais pas sur la carte
    r = api.post(url, speed(location_source="gps", lat=6.13, lon=1.22), format="json")
    assert r.status_code == 201 and r.json()["commune"] is None


@pytest.mark.django_db
def test_map_hides_stats_below_threshold_and_filters(api):
    url = reverse("v2:measurements")
    for d in (10, 20, 30):
        api.post(url, speed(location_source="manual", commune="parakou", download_mbps=d, operator="mtn"), format="json")
    api.post(url, speed(location_source="manual", commune="kandi", download_mbps=99), format="json")
    data = api.get(reverse("v2:map"), {"days": 0}).json()
    assert data["communes"]["parakou"]["download_median"] == 20
    assert "download_median" not in data["communes"]["kandi"]  # 1 seule mesure
    assert data["communes"]["parakou"]["operators"]["mtn"]["count"] == 3
    assert data["national"]["count"] == 4
    cache.clear()
    assert "kandi" not in api.get(reverse("v2:map"), {"days": 0, "operator": "mtn"}).json()["communes"]


@pytest.mark.django_db
def test_map_share_for_other_kinds(api):
    url = reverse("v2:measurements")
    for ok in (True, True, False):
        api.post(url, {"kind": "ipv6", "location_source": "manual", "commune": "bohicon", "results": {"ipv6": ok}},
                 format="json")
    assert api.get(reverse("v2:map"), {"kind": "ipv6"}).json()["communes"]["bohicon"]["share_true"] == 66.7
    assert api.get(reverse("v2:map"), {"kind": "nope"}).status_code == 400


@pytest.mark.django_db
def test_communes_geojson(api):
    j = api.get(reverse("v2:communes")).json()
    assert len(j["features"]) == 77 and j["features"][0]["geometry"]["type"] == "Polygon"
    assert api.get(reverse("v2:communes-locate"), {"lat": 6.37, "lon": 2.42}).json()["commune"]["code"] == "cotonou"
