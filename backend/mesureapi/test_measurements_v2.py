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
        api.post(url, speed(location_source="manual", commune="parakou", download_mbps=d, operator="mtn", client_id=f"p{d}"),
                 format="json")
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
    for i, ok in enumerate((True, True, False)):
        api.post(url, {"kind": "ipv6", "location_source": "manual", "commune": "bohicon", "results": {"ipv6": ok},
                       "client_id": f"p{i}"}, format="json")
    assert api.get(reverse("v2:map"), {"kind": "ipv6"}).json()["communes"]["bohicon"]["share_true"] == 66.7
    assert api.get(reverse("v2:map"), {"kind": "nope"}).status_code == 400


@pytest.mark.django_db
def test_communes_geojson(api):
    j = api.get(reverse("v2:communes")).json()
    assert len(j["features"]) == 77 and j["features"][0]["geometry"]["type"] == "Polygon"
    assert api.get(reverse("v2:communes-locate"), {"lat": 6.37, "lon": 2.42}).json()["commune"]["code"] == "cotonou"


# ------------------------------------------------------------------ audit de décembre 2026
def national(api):
    cache.clear()
    return api.get(reverse("v2:map"), {"days": 0}).json()["national"]


@pytest.mark.django_db
def test_foreign_and_unknown_connections_are_not_national(api):
    url = reverse("v2:measurements")
    for i in range(4):
        r = api.post(url, speed(location_source="ip", city="Paris", lat=48.85, lon=2.35, country="FR", client_id=f"fr{i}"),
                     format="json")
        assert r.status_code == 201
        api.post(url, speed(location_source="none", client_id=f"x{i}"), format="json")
    assert national(api)["count"] == 0
    api.post(url, speed(location_source="none", country="bj", client_id="b"), format="json")
    assert national(api)["count"] == 1


@pytest.mark.django_db
def test_foreign_ip_never_gets_a_commune(api):
    r = api.post(reverse("v2:measurements"), speed(location_source="ip", city="Cotonou", country="FR"), format="json")
    assert r.json()["commune"] is None


@pytest.mark.django_db
def test_failed_test_is_refused(api):
    url = reverse("v2:measurements")
    assert api.post(url, speed(download_mbps=0), format="json").status_code == 400
    r = api.post(url, speed(upload_mbps=0, ping_ms=0), format="json")
    m = Measurement.objects.get(pk=r.json()["id"])
    assert m.upload_mbps is None and m.ping_ms is None


@pytest.mark.django_db
def test_resend_does_not_duplicate(api):
    body = speed(location_source="manual", commune="parakou", client_ref="6f1c0a2e-4f0e-4b6f-9a43-0f6b0a4d6d11")
    a = api.post(reverse("v2:measurements"), body, format="json")
    b = api.post(reverse("v2:measurements"), body, format="json")
    assert (a.status_code, b.status_code) == (201, 200) and a.json() == b.json()
    assert Measurement.objects.count() == 1


@pytest.mark.django_db
def test_one_person_one_vote(api):
    url = reverse("v2:measurements")
    for _ in range(10):
        api.post(url, speed(location_source="manual", commune="kandi", download_mbps=900, client_id="abus"), format="json")
    cache.clear()
    stats = api.get(reverse("v2:map"), {"days": 0}).json()["communes"]["kandi"]
    assert stats["count"] == 10 and "download_median" not in stats  # dix mesures, une seule personne
    for i, d in enumerate((10, 20)):
        api.post(url, speed(location_source="manual", commune="kandi", download_mbps=d, client_id=f"p{i}"), format="json")
    cache.clear()
    assert api.get(reverse("v2:map"), {"days": 0}).json()["communes"]["kandi"]["download_median"] == 20


@pytest.mark.django_db
def test_exclude_old_measurements_is_reversible(api):
    from django.core.management import call_command

    api.post(reverse("v2:measurements"), speed(), format="json")
    call_command("exclure_mesures", "--avant", "2100-01-01")
    assert Measurement.objects.get().is_valid  # simulation par défaut
    call_command("exclure_mesures", "--avant", "2100-01-01", "--appliquer")
    assert not Measurement.objects.get().is_valid
    call_command("exclure_mesures", "--avant", "2100-01-01", "--appliquer", "--reintegrer")
    assert Measurement.objects.get().is_valid
