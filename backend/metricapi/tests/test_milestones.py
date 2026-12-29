"""Tests des jalons de la page « Histoire » : modèle, import, API v2 et admin."""
import pytest
from django.core.management import call_command
from django.db import connection
from django.urls import reverse
from rest_framework.test import APIClient

from metricapi.milestones import import_milestones
from metricapi.models import Milestone
from metricapi.tests.test_indicateurs_v2 import SAMPLE, locmem_cache  # noqa: F401
from metricapi.importers import import_rows


def row(date, titre, **kw):
    return {"date": date, "titre": titre, "description": kw.pop("description", f"{titre}."), "sources": "ISOC", **kw}


@pytest.mark.django_db
def test_date_is_normalised_and_ordered():
    Milestone.objects.create(date="2019", title="B", description="b", sources="s")
    Milestone.objects.create(date="2019-4", title="A", description="a", sources="s")
    Milestone.objects.create(date="1995-11", title="C", description="c", sources="s")
    assert [(m.date, m.year, m.month) for m in Milestone.objects.all()] == [
        ("1995-11", 1995, 11), ("2019-04", 2019, 4), ("2019", 2019, None)]
    with pytest.raises(ValueError):
        Milestone.parse_date("2019-13")


@pytest.mark.django_db
def test_import_is_idempotent_and_reports_errors():
    import_rows(SAMPLE)
    rows = [
        row("1995-11", "Première connexion", categorie="connectivite", temps_fort="1", indicateur="wb_users"),
        row("2014", "ARCEP", categorie="regulation"),
        row("20xx", "Mauvaise date"),
        row("2015", "Catégorie inconnue", categorie="sport"),
        row("2016", "Indicateur absent", indicateur="nope"),
    ]
    created, updated, errors = import_milestones(rows, dry_run=True)
    assert (created, Milestone.objects.count()) == (3, 0)
    assert len(errors) == 3
    assert import_milestones(rows)[:2] == (3, 0)
    assert import_milestones(rows)[:2] == (0, 3)
    m = Milestone.objects.get(date="1995-11")
    assert m.is_highlight and m.metric.slug == "wb_users"
    assert Milestone.objects.get(date="2016").metric is None


@pytest.mark.django_db
def test_seed_file_imports():
    call_command("importer_jalons")
    assert Milestone.objects.count() >= 30
    assert Milestone.objects.filter(is_highlight=True).exists()


@pytest.mark.django_db
def test_api_filters_and_hides_unpublished(django_capture_on_commit_callbacks):
    import_rows(SAMPLE)
    import_milestones([
        row("1995-11", "Connexion", categorie="connectivite", temps_fort="oui", indicateur="wb_users"),
        row("2014", "ARCEP", categorie="regulation"),
        row("2020", "Brouillon"),
    ])
    Milestone.objects.filter(title="Brouillon").update(is_published=False)
    api = APIClient()
    url = reverse("v2:milestones")
    items = api.get(url).json()["items"]
    assert [i["title"] for i in items] == ["Connexion", "ARCEP"]
    assert items[0]["metric"]["slug"] == "wb_users" and items[1]["metric"] is None
    assert [i["title"] for i in api.get(url, {"highlight": 1}).json()["items"]] == ["Connexion"]
    assert [i["title"] for i in api.get(url, {"category": "regulation"}).json()["items"]] == ["ARCEP"]
    assert [i["title"] for i in api.get(url, {"from": 2000}).json()["items"]] == ["ARCEP"]
    # le cache est invalidé à la modification
    connection.run_on_commit.clear()
    with django_capture_on_commit_callbacks(execute=True):
        Milestone.objects.create(date="2022", title="ASIN", description="x", sources="s", category="regulation")
    assert len(api.get(url).json()["items"]) == 3


@pytest.mark.django_db
def test_admin_pages(client, django_user_model):
    call_command("importer_jalons")
    admin = django_user_model.objects.create_superuser("adm3", "adm3@example.org", "x")
    client.force_login(admin)
    m = Milestone.objects.first()
    for url in [
        reverse("admin:metricapi_milestone_changelist"),
        reverse("admin:metricapi_milestone_change", args=[m.pk]),
        reverse("admin:metricapi_milestone_import"),
        reverse("admin:metricapi_milestone_export"),
    ]:
        assert client.get(url).status_code == 200, url
