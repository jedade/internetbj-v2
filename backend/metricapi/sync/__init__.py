"""Mises à jour automatiques des indicateurs depuis des sources publiques.

Chaque module expose :
  - fetch()            → récupère les données brutes (réseau) ;
  - build_rows(...)    → les transforme en lignes « format long » (fonction pure, testée sans réseau).
`run(source)` enchaîne les deux et passe par l'import standard (idempotent, journalisé).
"""
from django.utils import timezone

from metricapi.importers import import_rows, log_import

USER_AGENT = "internetbj-sync/1.0 (+https://internet.bj)"
TIMEOUT = 60


def http_get(url, **kwargs):
    import requests

    r = requests.get(url, headers={"User-Agent": USER_AGENT}, timeout=TIMEOUT, **kwargs)
    r.raise_for_status()
    return r


def row(theme, code, label, unit, period, value, source, note="", dimension=""):
    r = {
        "theme": theme, "code": code, "indicateur": label, "unite": unit, "periode": period,
        "type_periode": "", "valeur": value, "source": source, "note": note,
    }
    if dimension:
        r["dimension"] = dimension
    return r


def run(source, dry_run=False):
    """source : module de metricapi.sync (afrinic, peeringdb, pulse, banque_mondiale)."""
    rows, problems = source.collect(today=timezone.now().date())
    report = import_rows(rows, dry_run=dry_run)
    for p in problems:
        report.errors.append((0, p))
    if not dry_run:
        log_import(report, f"auto:{source.NAME}")
    return report
