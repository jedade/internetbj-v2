"""Mises à jour automatiques des indicateurs depuis des sources publiques.

Chaque module expose :
  - fetch()            → récupère les données brutes (réseau) ;
  - build_rows(...)    → les transforme en lignes « format long » (fonction pure, testée sans réseau).
`run(source)` enchaîne les deux et passe par l'import standard (idempotent, journalisé).
"""
from django.core.cache import cache
from django.utils import timezone

from metricapi.importers import ImportReport, import_rows, log_import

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


class AlreadyRunning(Exception):
    """La même source est déjà en cours de synchronisation."""


LOCK_TTL = 30 * 60


def run(source, dry_run=False):
    """source : module de metricapi.sync (afrinic, peeringdb, pulse, banque_mondiale)."""
    lock = f"sync:lock:{source.NAME}"
    if not cache.add(lock, 1, LOCK_TTL):
        raise AlreadyRunning(f"synchronisation « {source.NAME} » déjà en cours")
    try:
        return _run(source, dry_run)
    except Exception as exc:
        if not dry_run:
            # l'échec apparaît dans le journal des imports et sur le tableau de bord, pas seulement dans les logs
            failed = ImportReport()
            failed.errors.append((0, f"échec de la synchronisation : {type(exc).__name__} : {str(exc)[:300]}"))
            log_import(failed, f"auto:{source.NAME}")
        raise
    finally:
        cache.delete(lock)


def _run(source, dry_run):
    rows, problems = source.collect(today=timezone.now().date())
    report = import_rows(rows, dry_run=dry_run)
    for p in problems:
        report.errors.append((0, p))
    if not dry_run:
        log_import(report, f"auto:{source.NAME}")
    return report
