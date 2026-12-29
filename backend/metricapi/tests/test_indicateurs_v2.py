"""Tests de l'import « format long », de l'API v2 et de l'admin des indicateurs."""
import io

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import connection
from django.urls import reverse
from openpyxl import Workbook, load_workbook
from rest_framework.test import APIClient

from metricapi.constants import VISIBILITY
from metricapi.importers import import_rows, parse_period, period_label, read_rows
from metricapi.models import Category, ImportLog, Metric, MetricValue

HEADER = ["theme", "code", "indicateur", "unite", "periode", "type_periode", "valeur", "source", "note"]


@pytest.fixture(autouse=True)
def locmem_cache(settings):
    settings.CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache", "LOCATION": "tests-v2"}}
    from django.core.cache import cache

    cache.clear()


def rows(*lines):
    return [dict(zip(HEADER, line)) for line in lines]


SAMPLE = rows(
    ("Internet mobile", "mi_total", "Abonnements Internet mobile", "abonnements", "2025-T3", "trimestre", 10624169, "ARCEP", ""),
    ("Internet mobile", "mi_total", "Abonnements Internet mobile", "abonnements", "2025-T4", "trimestre", 10814141, "ARCEP", ""),
    ("Internet mobile", "mi_total", "Abonnements Internet mobile", "abonnements", "2026-T3", "trimestre", 11648158, "ARCEP", ""),
    ("Synthèse", "wb_users", "Personnes utilisant Internet", "%", "2023", "année", 32.394, "UIT", ""),
    ("Synthèse", "wb_users", "Personnes utilisant Internet", "%", "2024", "année", 33.984, "UIT", ""),
    ("Pulse", "iri", "IRI – Sécurité", "score /100", "2026-T1", "trimestre", 56, "Pulse", ""),
    ("Pulse", "iri", "IRI – Infrastructure", "score /100", "2026-T1", "trimestre", 37, "Pulse", ""),
)


# ------------------------------------------------------------------ import
def test_parse_period_roundtrip():
    for raw in ("2024", "2025-T3", "2026-07"):
        freq, dt = parse_period(raw)
        assert period_label(freq, dt) == raw
    with pytest.raises(ValueError):
        parse_period("2026-T9")


@pytest.mark.django_db
def test_import_creates_then_is_idempotent():
    r1 = import_rows(SAMPLE)
    assert r1.ok and r1.values_created == 7 and len(r1.metrics_created) == 3
    r2 = import_rows(SAMPLE)
    assert r2.values_created == 0 and r2.values_updated == 0 and r2.values_unchanged == 7
    assert MetricValue.objects.count() == 7


@pytest.mark.django_db
def test_import_derives_dimension_from_labels():
    import_rows(SAMPLE)
    iri = Metric.objects.get(slug="iri")
    assert iri.name == "IRI"
    assert set(iri.metric_values.values_list("dimension", flat=True)) == {"Sécurité", "Infrastructure"}


@pytest.mark.django_db
def test_import_updates_changed_value_and_keeps_admin_edits():
    import_rows(SAMPLE)
    m = Metric.objects.get(slug="mi_total")
    m.name = "Nom corrigé dans l'admin"
    m.save()
    changed = [dict(r) for r in SAMPLE]
    changed[0]["valeur"] = 1
    rep = import_rows(changed)
    assert rep.values_updated == 1
    m.refresh_from_db()
    assert m.name == "Nom corrigé dans l'admin"


@pytest.mark.django_db
def test_dry_run_writes_nothing_and_errors_are_reported():
    bad = SAMPLE + rows(("X", "x", "X", "", "2026-T9", "", 1, "", ""), ("X", "x", "X", "", "2026", "", "", "", ""))
    rep = import_rows(bad, dry_run=True)
    assert rep.dry_run and len(rep.errors) == 2 and rep.values_created == 7
    assert MetricValue.objects.count() == 0 and Metric.objects.count() == 0


def test_read_rows_csv_semicolon_and_decimal_comma():
    data = ("﻿" + ";".join(HEADER) + "\nT;c;C;%;2024;année;12,5;S;\n").encode()
    r = read_rows(io.BytesIO(data), "f.csv")
    assert r[0]["valeur"] == "12,5" and r[0]["code"] == "c"


# ------------------------------------------------------------------ API v2
@pytest.fixture
def data(db):
    import_rows(SAMPLE)
    # thèmes rattachés à un domaine : sinon ils restent hors du catalogue v2
    Category.objects.update(pillar="acces")
    m = Metric.objects.get(slug="wb_users")
    m.is_featured = True
    m.higher_is_better, m.health_good, m.health_fair = True, 67, 34
    m.save()
    return m


@pytest.fixture
def api():
    return APIClient()


@pytest.mark.django_db
def test_catalog_and_themes(api, data):
    r = api.get(reverse("v2:catalog"))
    assert r.status_code == 200
    slugs = {m["slug"] for m in r.json()}
    assert {"mi_total", "wb_users", "iri"} <= slugs
    iri = next(m for m in r.json() if m["slug"] == "iri")
    assert iri["dimensions"] == ["Infrastructure", "Sécurité"]
    themes = api.get(reverse("v2:themes")).json()
    assert {t["name"] for t in themes} >= {"Internet mobile", "Synthèse"}


@pytest.mark.django_db
def test_private_and_archived_metrics_are_hidden(api, data):
    Metric.objects.filter(slug="iri").update(visibility=VISIBILITY.PRIVATE)
    Metric.objects.filter(slug="mi_total").update(is_active=False)
    slugs = {m["slug"] for m in api.get(reverse("v2:catalog")).json()}
    assert "iri" not in slugs and "mi_total" not in slugs
    assert api.get(reverse("v2:metric", args=["iri"])).status_code == 404


@pytest.mark.django_db
def test_series_filters_by_year(api, data):
    r = api.get(reverse("v2:series"), {"metrics": "mi_total,inconnu", "from": 2026})
    body = r.json()
    assert body["missing"] == ["inconnu"]
    pts = body["series"][0]["points"]
    assert [p["period"] for p in pts] == ["2026-T3"] and pts[0]["value"] == 11648158


@pytest.mark.django_db
def test_snapshot_by_year_with_change(api, data):
    r = api.get(reverse("v2:snapshot"), {"year": 2024})
    item = r.json()["items"][0]
    assert item["slug"] == "wb_users"
    assert item["latest"]["value"] == 33.984 and item["latest"]["previous"]["value"] == 32.394
    assert item["latest"]["change_pct"] == 4.9


@pytest.mark.django_db
def test_health(api, data):
    body = api.get(reverse("v2:health"), {"year": 2024}).json()
    assert body["counts"]["poor"] == 1  # 33,98 % < 34
    assert body["items"][0]["status"] == "poor"


@pytest.mark.django_db
def test_cache_is_invalidated_on_change(api, data, django_capture_on_commit_callbacks):
    assert api.get(reverse("v2:snapshot"), {"year": 2024}).json()["items"][0]["latest"]["value"] == 33.984
    mv = MetricValue.objects.get(metric__slug="wb_users", frequency_value__year=2024)
    mv.data = {"value": 40}
    connection.run_on_commit.clear()  # pendant un test, rien n'est validé : on oublie les invalidations en attente
    with django_capture_on_commit_callbacks(execute=True) as callbacks:
        mv.save()
        mv.save()
    assert len(callbacks) == 1  # une seule invalidation par transaction
    assert api.get(reverse("v2:snapshot"), {"year": 2024}).json()["items"][0]["latest"]["value"] == 40


@pytest.mark.django_db
def test_export_formats_roundtrip(api, data):
    r = api.get(reverse("v2:export"), {"metrics": "iri", "format": "xlsx"})
    assert r.status_code == 200
    wb = load_workbook(io.BytesIO(r.content))
    ws = wb["Donnees_long"]
    assert ws.max_row == 3
    # l'export est réimportable sans créer de doublon
    rep = import_rows(read_rows(io.BytesIO(r.content), "e.xlsx"))
    assert rep.values_created == 0 and rep.values_unchanged == 2
    assert api.get(reverse("v2:export"), {"metrics": "iri", "format": "csv"})["Content-Type"].startswith("text/csv")
    assert len(api.get(reverse("v2:export"), {"metrics": "iri", "format": "json"}).json()) == 2
    assert api.get(reverse("v2:export"), {"format": "pdf"}).status_code == 400


# ------------------------------------------------------------------ admin
@pytest.mark.django_db
def test_admin_import_preview_then_confirm(client, django_user_model):
    admin = django_user_model.objects.create_superuser("adm", "adm@example.org", "x")
    client.force_login(admin)
    wb = Workbook()
    ws = wb.active
    ws.title = "Donnees_long"
    ws.append(HEADER)
    ws.append(["T", "t1", "Test", "%", "2025", "année", 5, "S", ""])
    buf = io.BytesIO()
    wb.save(buf)
    url = reverse("admin:metricapi_metric_import_values")
    r = client.post(url, {"fichier": SimpleUploadedFile("t.xlsx", buf.getvalue())})
    assert r.status_code == 200 and MetricValue.objects.count() == 0
    r = client.post(url, {"confirm": "1"})
    assert r.status_code == 302 and MetricValue.objects.count() == 1
    assert ImportLog.objects.get().values_created == 1


@pytest.mark.django_db
def test_admin_pages_render(client, django_user_model, data):
    admin = django_user_model.objects.create_superuser("adm2", "adm2@example.org", "x")
    client.force_login(admin)
    m = Metric.objects.get(slug="mi_total")
    for url in [
        reverse("admin:metricapi_metric_changelist"),
        reverse("admin:metricapi_metric_changelist") + "?fraicheur=a_mettre_a_jour",
        reverse("admin:metricapi_metric_change", args=[m.pk]),
        reverse("admin:metricapi_metricvalue_changelist"),
        reverse("admin:metricapi_category_changelist"),
        reverse("admin:metricapi_importlog_changelist"),
        reverse("admin:auth_user_changelist"),
    ]:
        assert client.get(url).status_code == 200, url
    r = client.post(reverse("admin:metricapi_metric_changelist"), {"action": "export_values_xlsx", "_selected_action": [m.pk]})
    assert r["Content-Type"].startswith("application/vnd.openxmlformats")


@pytest.mark.django_db
def test_editor_role_cannot_manage_users(client, django_user_model):
    from django.contrib.auth.models import Group

    u = django_user_model.objects.create_user("editeur", "e@example.org", "x", is_staff=True)
    u.groups.add(Group.objects.get(name="Éditeurs de données"))
    client.force_login(u)
    assert client.get(reverse("admin:metricapi_metric_changelist")).status_code == 200
    assert client.get(reverse("admin:auth_user_changelist")).status_code == 403


@pytest.mark.django_db
def test_catalog_hides_legacy_themes_and_empty_metrics(api, data):
    legacy = Category.objects.create(name="Ancienne catégorie v1", slug="ancienne")
    Metric.objects.create(name="Ancien", slug="ancien", category=legacy, visibility=VISIBILITY.PUBLIC)
    MetricValue.objects.create(metric=Metric.objects.get(slug="ancien"), data={"value": 1},
                               frequency="year", frequency_value=data.metric_values.first().frequency_value)
    Metric.objects.create(name="Vide", slug="vide", category=Category.objects.get(slug=data.category.slug),
                          visibility=VISIBILITY.PUBLIC)
    slugs = {m["slug"] for m in api.get(reverse("v2:catalog")).json()}
    assert "ancien" not in slugs and "vide" not in slugs and "wb_users" in slugs
    assert "ancienne" not in {t["slug"] for t in api.get(reverse("v2:themes")).json()}
    # toujours lisible par son code (liens existants, pages Analyses)
    assert api.get(reverse("v2:series"), {"metrics": "ancien"}).json()["series"][0]["slug"] == "ancien"


@pytest.mark.django_db
def test_overview_by_pillar(api, data):
    from metricapi.api_v2 import overall_status

    assert overall_status({"good": 2, "fair": 0, "poor": 0}) == ("good", 100)
    assert overall_status({"good": 1, "fair": 1, "poor": 1}) == ("fair", 50)
    assert overall_status({"good": 0, "fair": 1, "poor": 2}) == ("poor", 17)
    assert overall_status({"good": 0, "fair": 0, "poor": 0}) == (None, None)
    r = api.get(reverse("v2:overview")).json()
    acces = next(p for p in r["pillars"] if p["slug"] == "acces")
    assert [p["slug"] for p in r["pillars"]] == ["acces", "prix-qualite", "infrastructures", "securite", "marche"]
    assert acces["counts"]["poor"] == 1 and acces["status"] == "poor"  # wb_users 33,98 % < 34
    assert acces["themes"] and r["status"] == "poor"


def test_local_choices_behaves_like_extended_choices():
    from metricapi.choices import Choices

    c = Choices(["A", "a", "Libellé A"], ["B", "b", "Libellé B"])
    assert c.A == "a" and c.values == {"a": "Libellé A", "b": "Libellé B"}
    assert list(c) == [("a", "Libellé A"), ("b", "Libellé B")] and "b" in c.values
    import copy

    assert copy.deepcopy(c).B == "b"
