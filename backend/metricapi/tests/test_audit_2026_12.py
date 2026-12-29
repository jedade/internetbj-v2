"""Non-régression : constats de l'audit du 26 décembre 2026."""
import io
import os
import subprocess
import sys
from datetime import date, datetime, timedelta
from pathlib import Path
from unittest import mock

import pytest
from django.contrib import admin
from django.contrib.auth.models import Group
from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.core.management import call_command
from django.test import Client, RequestFactory
from django.urls import reverse
from django.utils import timezone
from openpyxl import Workbook
from rest_framework.test import APIClient

from conf.throttling import network_key
from metricapi.importers import import_rows, parse_period, read_rows
from metricapi.models import Category, ImportLog, Metric, MetricValue
from metricapi.sync import AlreadyRunning, peeringdb, run

PWD = "Un-mot-de-passe-solide-42"
ROOT = Path(__file__).resolve().parents[2]


def line(code, label, period, value, **kw):
    return {"theme": "Pulse", "code": code, "indicateur": label, "unite": "", "periode": period, "type_periode": "",
            "valeur": value, "source": "S", "note": "", **kw}


def staff(django_user_model, name, group=None):
    u = django_user_model.objects.create_user(name, f"{name}@example.org", PWD, is_staff=True)
    if group:
        u.groups.add(Group.objects.get(name=group))
    return u


# ------------------------------------------------------------------ connexion à l'administration
@pytest.mark.django_db
def test_anonymous_cannot_lock_admin_code_step(client, django_user_model):
    django_user_model.objects.create_superuser("root", "root@example.org", PWD)
    login = reverse("admin:login")
    for i in range(30):
        r = Client().post(login, {"mfa_code": "000000"}, REMOTE_ADDR=f"41.0.0.{i}")
        assert r.status_code == 302
    r = client.post(login, {"username": "root", "password": PWD}, REMOTE_ADDR="41.9.9.9")
    r = client.post(login, {"mfa_code": "000000"}, REMOTE_ADDR="41.9.9.9")
    assert r.status_code == 200  # code faux, mais pas de blocage


@pytest.mark.django_db
def test_wrong_passwords_from_elsewhere_do_not_lock_the_account(client, django_user_model):
    django_user_model.objects.create_superuser("root", "root@example.org", PWD)
    login = reverse("admin:login")
    for i in range(30):
        Client().post(login, {"username": "root", "password": "faux"}, REMOTE_ADDR=f"41.0.0.{i}")
    r = client.post(login, {"username": "root", "password": PWD}, REMOTE_ADDR="41.9.9.9")
    assert r.status_code == 200 and b"mfa_code" in r.content


# ------------------------------------------------------------------ rôles
@pytest.mark.django_db
def test_exports_and_imports_follow_roles(client, django_user_model):
    client.force_login(staff(django_user_model, "editeur", "Éditeurs de données"))
    assert client.get(reverse("admin:auth_user_export")).status_code == 403
    assert client.get(reverse("admin:metricapi_metric_import")).status_code == 200
    nobody = Client()
    nobody.force_login(staff(django_user_model, "sans_role"))
    assert nobody.get(reverse("admin:metricapi_metric_import")).status_code == 403


@pytest.mark.django_db
def test_v1_writes_need_a_role(django_user_model):
    api = APIClient()
    api.force_authenticate(staff(django_user_model, "sans_role"))
    assert api.post("/api/category/", {"name": "X"}).status_code == 403
    api.force_authenticate(staff(django_user_model, "editeur", "Éditeurs de données"))
    assert api.post("/api/category/", {"name": "X"}).status_code == 201


@pytest.mark.django_db
def test_platform_admin_cannot_toggle_team_accounts(django_user_model):
    root = django_user_model.objects.create_superuser("root", "root@example.org", PWD, is_active=False)
    other = staff(django_user_model, "collegue")
    visitor = django_user_model.objects.create_user("visiteur", "v@example.org", PWD, is_active=False)
    request = RequestFactory().post("/")
    request.user = staff(django_user_model, "gestion", "Administrateurs plateforme")
    model_admin = admin.site._registry[django_user_model]
    with mock.patch.object(model_admin, "message_user"):
        model_admin.activate(request, django_user_model.objects.all())
        for u in (root, visitor):
            u.refresh_from_db()
        assert visitor.is_active and not root.is_active
        model_admin.deactivate(request, django_user_model.objects.all())
    other.refresh_from_db()
    assert other.is_active


@pytest.mark.django_db
def test_roles_cover_recent_models():
    perms = set(Group.objects.get(name="Éditeurs de données").permissions.values_list("codename", flat=True))
    assert {"change_milestone", "view_importlog", "change_metricvalue"} <= perms and "change_user" not in perms
    perms = set(Group.objects.get(name="Administrateurs plateforme").permissions.values_list("codename", flat=True))
    assert "change_measurement" in perms


# ------------------------------------------------------------------ requêtes
@pytest.mark.django_db
def test_large_bodies_are_refused():
    r = APIClient().post(reverse("v2:measurements"), {"kind": "speed", "results": {"x": "a" * 1_100_000}}, format="json")
    assert r.status_code == 413


def test_ipv6_is_limited_by_subnet():
    assert network_key("2001:db8:1:2::1") == network_key("2001:db8:1:2:ffff::9") != network_key("2001:db8:1:3::1")
    assert network_key("41.138.1.2") == "41.138.1.2"


@pytest.mark.django_db
def test_superset_token_needs_login():
    assert APIClient().get("/api/menu/get_token/", {"dashboard_uuid": "x"}).status_code == 401


@pytest.mark.django_db
@pytest.mark.parametrize("route", ["snapshot", "health", "overview"])
def test_impossible_years_are_a_400(route):
    assert APIClient().get(reverse(f"v2:{route}"), {"year": 99999}).status_code == 400
    assert APIClient().get(reverse(f"v2:{route}"), {"year": 2024}).status_code == 200


@pytest.mark.django_db
def test_v1_edge_cases_do_not_crash():
    import_rows([line("simple", "Simple", "2023", 5), line("simple", "Simple", "2024", 12)])
    api = APIClient()
    q = {"metric": "simple"}
    assert api.get("/api/metricvalues/", {**q, "year": 99999}).json() == []
    assert api.get("/api/metricvalues/", {**q, "by_label": 1}).status_code == 200
    r = api.get("/api/metricvalues/", {**q, "newest": 1, "ordering": "frequency_value"})
    assert [v["data"]["value"] for v in r.json()] == [12]
    assert {"dimension", "frequency", "note"} <= set(r.json()[0])


@pytest.mark.django_db
def test_v1_conflicts_are_explicit(django_user_model):
    import_rows([line("deja_la", "Déjà là", "2024", 1)])
    api = APIClient()
    api.force_authenticate(django_user_model.objects.create_superuser("root", "r@example.org", PWD))
    body = {"name": "Deja la", "metric_type": "number", "min_frequency": "year"}
    assert api.post("/api/metrics/", body, format="json").status_code == 400
    assert api.delete(f"/api/metrics/{Metric.objects.get().pk}/").status_code == 409


# ------------------------------------------------------------------ réglages de production
def _start(**env):
    code = "import django,os;os.environ['DJANGO_SETTINGS_MODULE']='conf.settings';django.setup();print('DEMARRE')"
    base = {k: v for k, v in os.environ.items() if k in ("PATH", "HOME", "SYSTEMROOT", "PYTHONPATH")}
    out = subprocess.run([sys.executable, "-c", code], cwd=ROOT, env={**base, **env}, capture_output=True, text=True)
    return "DEMARRE" in out.stdout, out.stderr


GOOD = dict(ENVIRONMENT="production", HTTPS="True", DJANGO_SECRET_KEY="k" * 64, DJANGO_ADMIN_URL="secret-admin/",
            EMAIL_SMTP="smtp.example.org", EMAIL_USER="u", EMAIL_PASSWORD="p", EMAIL_FROM="no-reply@internet.bj",
            FRONTEND_URL="https://internet.bj", ALLOWED_HOSTS="api.internet.bj")


@pytest.mark.parametrize("change, ok", [
    ({}, True), ({"HTTPS": "False"}, False), ({"DJANGO_SECRET_KEY": "court"}, False), ({"ALLOWED_HOSTS": "*"}, False),
    ({"MFA_ENABLED": "False"}, False), ({"FRONTEND_URL": "internet.bj"}, False),
])
def test_production_refuses_unsafe_settings(change, ok):
    started, err = _start(**{**GOOD, **change})
    assert started is ok, err[-600:]


# ------------------------------------------------------------------ imports
IRI = [line("iri", "IRI – Indice global", "2026-T1", 50), line("iri", "IRI – Sécurité", "2026-T1", 56),
       line("iri", "IRI – Débit descendant fixe", "2026-T1", 30), line("iri", "IRI – Débit montant fixe", "2026-T1", 20)]


@pytest.mark.django_db
def test_partial_import_keeps_known_dimensions():
    import_rows(IRI)
    before = set(MetricValue.objects.values_list("dimension", flat=True))
    r = import_rows([line("iri", "IRI – Indice global", "2026-T2", 51)])
    assert r.ok and MetricValue.objects.get(frequency_value__month=4).dimension == "Indice global"
    r = import_rows([line("iri", "IRI – Débit descendant fixe", "2026-T2", 31), line("iri", "IRI – Débit montant fixe", "2026-T2", 21)])
    assert r.ok and set(MetricValue.objects.values_list("dimension", flat=True)) == before
    r = import_rows([line("iri", "Autre chose", "2026-T2", 1)])
    assert not r.ok and r.values_created == 0  # ligne ambiguë : rejetée, pas de série parallèle
    r = import_rows([line("iri", "IRI – Sécurité", "2026-T3", 1), line("iri", "IRI – Nouveauté", "2026-T3", 2)])
    assert r.ok and MetricValue.objects.filter(dimension="Nouveauté").count() == 1


@pytest.mark.django_db
def test_renamed_label_does_not_split_a_simple_series():
    import_rows([line("fibre", "Abonnements fibre", "2023", 1)])
    r = import_rows([line("fibre", "Abonnements fibre", "2023", 1), line("fibre", "Abonnements fibre (FTTH)", "2024", 2)])
    assert r.ok and set(MetricValue.objects.values_list("dimension", flat=True)) == {""}


@pytest.mark.django_db
def test_same_period_is_updated_whatever_its_date():
    import_rows([line("m", "M", "2023", 1)])
    m = Metric.objects.get()
    MetricValue.objects.create(metric=m, frequency="year", frequency_value=timezone.make_aware(datetime(2024, 12, 31)), data={"value": 5})
    r = import_rows([line("m", "M", "2024", 7)])
    assert (r.values_created, r.values_updated) == (0, 1) and MetricValue.objects.count() == 2


@pytest.mark.django_db
def test_admin_form_refuses_a_second_value_for_the_period():
    import_rows([line("m", "M", "2024", 1)])
    mv = MetricValue(metric=Metric.objects.get(), frequency="year", frequency_value=timezone.make_aware(datetime(2024, 6, 1)), data={"value": 2})
    with pytest.raises(ValidationError):
        mv.clean()
    mv.frequency_value = timezone.make_aware(datetime(2025, 6, 1))
    mv.clean()
    assert mv.frequency_value.date() == date(2025, 1, 1)


@pytest.mark.django_db
def test_notes_stay_on_their_value():
    import_rows([line("m", "M", "2023", 1), line("m", "M", "2024", 1)])
    Metric.objects.update(comment="Définition")
    import_rows([line("m", "M", "2025", 3, note="estimation provisoire")])
    assert MetricValue.objects.get(frequency_value__year=2025).note == "estimation provisoire"
    assert Metric.objects.get().comment == "Définition"


def test_excel_dates_and_bounds():
    assert parse_period(datetime(2026, 7, 1))[0] == "month"
    assert parse_period("2026-07-15", "jour")[0] == "day"
    with pytest.raises(ValueError):
        parse_period("9999")


@pytest.mark.django_db
def test_export_roundtrip_with_days_lists_and_mid_period_dates():
    from metricapi.api_v2 import export_rows

    import_rows([line("m", "M", "2023", 1, note="n1"), line("m", "M", "2024", 1)])
    m = Metric.objects.get()
    at = lambda *a: timezone.make_aware(datetime(*a))  # noqa: E731
    MetricValue.objects.create(metric=m, frequency="day", frequency_value=at(2026, 12, 5), data={"value": 9})
    MetricValue.objects.create(metric=m, frequency="month", frequency_value=at(2025, 12, 20), data={"value": 8})
    MetricValue.objects.create(metric=m, frequency="year", frequency_value=at(2020, 1, 1),
                               data={"value": [{"label": "MTN", "value": 3}, {"label": "Moov", "value": 4}]})
    n = MetricValue.objects.count()
    r = import_rows(export_rows(Metric.objects.all()))
    assert r.ok, r.errors
    assert (r.values_created, r.values_updated) == (0, 0) and MetricValue.objects.count() == n


def test_row_limit_applies_while_reading():
    wb = Workbook()
    for i in range(50):
        wb.active.append([f"c{i}", 1])
    buf = io.BytesIO()
    wb.save(buf)
    with pytest.raises(ValueError):
        read_rows(io.BytesIO(buf.getvalue()), "x.xlsx", max_rows=10)


# ------------------------------------------------------------------ synchronisations
def test_empty_peeringdb_lists_never_write_zero():
    rows, problems = peeringdb.build_rows({"ix": [], "fac": [{"id": 1}], "org": [], "net": [], "members": {}}, date(2026, 12, 4))
    assert [r["code"] for r in rows] == ["pdb_facilities"] and len(problems) == 2


@pytest.mark.django_db
def test_failed_sync_is_logged_and_lock_released():
    with mock.patch.object(peeringdb, "fetch", side_effect=OSError("réseau")):
        for _ in range(2):
            with pytest.raises(OSError):
                run(peeringdb)
    assert ImportLog.objects.filter(filename="auto:peeringdb", errors=1).count() == 2
    cache.add("sync:lock:peeringdb", 1, 60)
    with pytest.raises(AlreadyRunning):
        run(peeringdb)


@pytest.mark.django_db
def test_configuration_never_overwrites_recent_values():
    call_command("configurer_indicateurs")
    mv = MetricValue.objects.filter(metric__slug="gci_score").first()
    mv.data = {"value": 12345}
    mv.save()
    call_command("configurer_indicateurs")
    mv.refresh_from_db()
    assert mv.data["value"] == 12345


@pytest.mark.django_db
def test_failed_collection_can_be_retried_the_same_month():
    from metricapi.scripts.bj_ns import BjSNCollector

    Metric.objects.create(name="NS", slug="bj_ns_stat", metric_type="object")
    with mock.patch("metricapi.scripts.bj_ns.domain_ns_retrieval", return_value=["ns1.nic.bj."]):
        with mock.patch("metricapi.scripts.bj_ns.check_ipv6", side_effect=TimeoutError("DNS")):
            BjSNCollector().collect_and_save_data()
        assert MetricValue.objects.count() == 0
        with mock.patch("metricapi.scripts.bj_ns.check_ipv6", return_value=True):
            BjSNCollector().collect_and_save_data()
            BjSNCollector().collect_and_save_data()
    assert MetricValue.objects.count() == 1 and MetricValue.objects.get().frequency_value.day == 1


# ------------------------------------------------------------------ administration
@pytest.mark.django_db
def test_annual_value_is_not_stale_too_early():
    from metricapi.admin import _is_stale

    m = Metric(min_frequency="year")
    m._last = timezone.now() - timedelta(days=724)  # valeur 2025 vue fin décembre 2026
    assert not _is_stale(m)
    m._last = timezone.now() - timedelta(days=1000)
    assert _is_stale(m)


@pytest.mark.django_db
def test_metric_page_with_many_values_shows_recent_ones(client, django_user_model):
    client.force_login(django_user_model.objects.create_superuser("root", "root@example.org", PWD))
    import_rows([line("m", "M", str(y), y) for y in range(1950, 2020)])
    r = client.get(reverse("admin:metricapi_metric_change", args=[Metric.objects.get().pk]))
    assert r.status_code == 200
    formset = r.context["inline_admin_formsets"][0].formset
    assert formset.initial_form_count() == 40


@pytest.mark.django_db
def test_visitor_text_is_neutralised_in_admin_exports():
    from mesureapi.admin import MeasurementResource
    from mesureapi.models import Measurement

    Measurement.objects.create(measured_at=timezone.now(), isp='=HYPERLINK("http://x")', server="@x")
    data = MeasurementResource().export().dict[0]
    assert data["isp"].startswith("'=") and data["server"].startswith("'@")


@pytest.mark.django_db
def test_purge_task_runs():
    from metricapi.tasks import task_purge

    assert Category.objects.count() >= 0 and task_purge() == 0
