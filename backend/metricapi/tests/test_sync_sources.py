"""Tests des mises à jour automatiques (sans réseau : données figées dans tests/data/sync)."""
from datetime import date
from pathlib import Path
from unittest import mock

import pytest
from django.core.management import call_command

from metricapi.models import ImportLog, Metric, MetricValue
from metricapi.sync import afrinic, banque_mondiale, peeringdb, pulse, run

DATA = Path(__file__).parent / "data" / "sync"
TODAY = date(2026, 12, 4)


@pytest.fixture(autouse=True)
def locmem_cache(settings):
    settings.CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache", "LOCATION": "tests-sync"}}


def by(rows, code, period=None, dimension=""):
    return [r for r in rows if r["code"] == code and (period is None or r["periode"] == period)
            and r.get("dimension", "") == dimension]


# ------------------------------------------------------------------ AFRINIC
def test_afrinic_cumulative_counts_and_resources():
    rows, problems = afrinic.build_rows((DATA / "afrinic_bj.txt").read_text(), TODAY)
    assert not problems
    # 12 ASN béninois dans l'échantillon ; les ASN nigérians sont ignorés
    assert by(rows, "afr_asn", "2026")[0]["valeur"] == 12
    assert by(rows, "afr_asn", "2009")[0]["valeur"] == 2
    assert by(rows, "afr_ipv4", "2008")[0]["valeur"] == 3072
    assert by(rows, "afr_ipv6", "2013")[0]["valeur"] == 2
    assert by(rows, "afrinic_asn", "2009", "AS37090")[0]["valeur"] == 1
    assert by(rows, "afrinic_ipv6", "2007", "2001:4320::")[0]["valeur"] == 32
    assert not by(rows, "afrinic_asn", dimension="AS16284")


def test_afrinic_empty_file_is_reported():
    rows, problems = afrinic.build_rows("2|afrinic|20261203|0\n", TODAY)
    assert rows == [] and problems


# ------------------------------------------------------------------ PeeringDB
def test_peeringdb_rows():
    data = {
        "ix": [{"id": 1017, "name": "BENIN-IX", "status": "ok"}],
        "fac": [{"id": 1247}],
        "org": [{"id": 1}],
        "net": [{"asn": 37090}, {"asn": 28683}],
        "members": {"BENIN-IX": [{"asn": 37090, "speed": 1000}, {"asn": 42, "speed": 1000}, {"asn": 42, "speed": 100}]},
    }
    rows, problems = peeringdb.build_rows(data, TODAY)
    assert not problems
    assert by(rows, "pdb_ixp", "2026-12")[0]["valeur"] == 1
    assert by(rows, "pdb_networks")[0]["valeur"] == 2
    assert by(rows, "pdb_ixp_members", dimension="BENIN-IX")[0]["valeur"] == 2  # ASN distincts
    assert by(rows, "pdb_ixp_capacity", dimension="BENIN-IX")[0]["valeur"] == 2100


# ------------------------------------------------------------------ Banque mondiale
def test_banque_mondiale_rows_and_missing_series():
    payload = {code: [{}, [{"date": "2024", "value": 33.98379898}, {"date": "1985", "value": 0}, {"date": "2025", "value": None}]]
               for code in banque_mondiale.SERIES}
    payload["IT.NET.SECR"] = [{"message": "erreur"}]
    rows, problems = banque_mondiale.build_rows(payload, TODAY)
    assert by(rows, "wb_users", "2024")[0]["valeur"] == 33.984
    assert by(rows, "pop", "2024")[0]["valeur"] == 34
    assert not by(rows, "wb_users", "1985") and not by(rows, "wb_users", "2025")
    assert len(problems) == 1 and "IT.NET.SECR" in problems[0]


# ------------------------------------------------------------------ Pulse
@pytest.fixture(scope="module")
def pulse_rows():
    payload = {"report": (DATA / "pulse_report_bj.html").read_text(encoding="utf-8"),
               "iri": (DATA / "pulse_iri.csv").read_text(encoding="utf-8")}
    return pulse.build_rows(payload, TODAY)


def test_pulse_page_figures(pulse_rows):
    rows, problems = pulse_rows
    assert not problems, problems
    expected = {
        ("pulse_dl_fixe", "2026"): 44.74, ("pulse_dl_mobile", "2026"): 28.52,
        ("pulse_cov4g", "2025"): 96, ("pulse_cov5g", "2025"): 9,
        ("pulse_networks", "2026"): 16, ("pulse_ixp_reach", "2026"): 62, ("pulse_local_content", "2026"): 5,
        ("pulse_roa_v4", "2026"): 70, ("pulse_roa_v6", "2026"): 60, ("pulse_rov", "2026"): 32,
        ("pulse_dnssec_val", "2026"): 77, ("gci_score", "2024"): 91.54, ("shutdowns_12m", "2026"): 0,
        ("bj_dt", "2026"): 3688,
    }
    for (code, period), value in expected.items():
        assert by(rows, code, period)[0]["valeur"] == value, code


def test_pulse_series(pulse_rows):
    rows, _ = pulse_rows
    assert by(rows, "pulse_cost", "2025")[0]["valeur"] == 5.38
    assert by(rows, "pulse_cost", "2018")[0]["valeur"] == 24.83
    assert by(rows, "pulse_ipv6_mois", "2026-12")[0]["valeur"] == 4.38
    assert by(rows, "pulse_ipv6", "2026")[0]["valeur"] == 4.38
    assert by(rows, "ixp_members", "2019")[0]["valeur"] == 6
    assert by(rows, "ixp_members", "2026")[0]["valeur"] == 5


def test_pulse_iri(pulse_rows):
    rows, _ = pulse_rows
    assert by(rows, "iri", "2026-T1", "Indice global")[0]["valeur"] == 48
    assert by(rows, "iri", "2026-T1", "Sécurité")[0]["valeur"] == 56
    assert by(rows, "pulse_manrs", "2026-T1")[0]["valeur"] == 1
    assert len(by_code(rows, "iri")) == len(pulse.IRI_LABELS)


def by_code(rows, code):
    return [r for r in rows if r["code"] == code]


def test_pulse_layout_change_is_reported_not_fatal():
    rows, problems = pulse.build_rows({"report": "<html>page changée</html>", "iri": "country,year,quarter,index\nFR,2026,1,0.7\n"}, TODAY)
    assert rows == [] and len(problems) >= 10


# ------------------------------------------------------------------ chaîne complète
@pytest.mark.django_db
def test_run_imports_and_logs_then_is_idempotent():
    text = (DATA / "afrinic_bj.txt").read_text()
    with mock.patch.object(afrinic, "fetch", return_value=text):
        r1 = run(afrinic)
        r2 = run(afrinic)
    assert r1.values_created > 0 and r2.values_created == 0 and r2.values_updated == 0
    assert ImportLog.objects.filter(filename="auto:afrinic").count() == 2
    assert Metric.objects.get(slug="afr_asn").category.name == "Infrastructures et interconnexion"
    assert MetricValue.objects.get(metric__slug="afrinic_asn", dimension="AS37090").data == {"value": 1}


@pytest.mark.django_db
def test_command_dry_run_and_unknown_source(capsys):
    with mock.patch.object(afrinic, "fetch", return_value=(DATA / "afrinic_bj.txt").read_text()):
        call_command("synchroniser_sources", "afrinic", "--dry-run")
    assert "SIMULATION" in capsys.readouterr().out
    assert MetricValue.objects.count() == 0
    with pytest.raises(Exception):
        call_command("synchroniser_sources", "inconnue")


@pytest.mark.django_db
def test_command_network_failure_does_not_stop_other_sources(capsys):
    with mock.patch.object(afrinic, "fetch", side_effect=OSError("réseau indisponible")), \
         mock.patch.object(peeringdb, "fetch", return_value={"ix": [], "fac": [], "org": [], "net": [], "members": {}}):
        call_command("synchroniser_sources", "afrinic", "peeringdb")
    out = capsys.readouterr()
    assert "[afrinic] échec" in out.err and "[peeringdb]" in out.out


@pytest.mark.django_db
def test_configuration_command_applies_themes_featured_and_health():
    from metricapi.importers import import_rows

    import_rows([{"theme": "X", "code": "wb_users", "indicateur": "U", "unite": "%", "periode": "2024",
                  "type_periode": "", "valeur": 33.98, "source": "UIT", "note": ""}])
    call_command("configurer_indicateurs")
    m = Metric.objects.get(slug="wb_users")
    assert m.category.slug == "acces-usage" and m.is_featured and m.featured_order == 1
    assert m.higher_is_better is True and m.health_good == 67 and m.health_status(33.98) == "poor"
    # les indicateurs complémentaires sont importés et la relance ne change rien
    assert Metric.objects.filter(slug="gci_score").exists()
    n = MetricValue.objects.count()
    call_command("configurer_indicateurs")
    assert MetricValue.objects.count() == n


def test_pulse_gci_sentence_missing_is_not_an_error():
    html = (DATA / "pulse_report_bj.html").read_text(encoding="utf-8").replace("security preparedness score", "score")
    rows, problems = pulse.text_rows(pulse.page_text(html), TODAY)
    assert not by(rows, "gci_score") and not problems
