import asyncio

from celery import shared_task
from celery.utils.log import get_task_logger
from metricapi.scripts.bj_ns import BjSNCollector
from metricapi.sync import AlreadyRunning

from metricapi.scripts.ip_asn.bj_ipasn import BjIpAsnDataCollector
from metricapi.scripts.shutdown_cost_script import main as cut_data_main
from metricapi.scripts.sonde_atlas.sonde_atlas import SondeAtlasDataCollector

logger = get_task_logger(__name__)


@shared_task
def task_bj_ip_asn(*args, **kwargs):
    logger.info("Running bj_ip_asn task")
    data_collector = BjIpAsnDataCollector()
    data_collector.collect_and_save_data(*args, **kwargs)


@shared_task
def task_sonde_atlas(*args, **kwargs):
    logger.info("Running Sonde atlas script")
    data_collector = SondeAtlasDataCollector()
    data_collector.collect_and_save_data(*args, **kwargs)


@shared_task
def task_shutdown_cost(*args, **kwargs):
    logger.info("Running shutdown_cost task")
    asyncio.run(cut_data_main(*args, **kwargs))


@shared_task
def task_bj_ns(*args, **kwargs):
    logger.info("Running ns collection script")
    data_collector = BjSNCollector()
    data_collector.collect_and_save_data(*args, **kwargs)


# --- Mises à jour automatiques des indicateurs (voir metricapi/sync) ---
def _sync(name):
    from metricapi.sync import afrinic, banque_mondiale, peeringdb, pulse, run

    source = {m.NAME: m for m in (afrinic, peeringdb, pulse, banque_mondiale)}[name]
    report = run(source)
    logger.info(f"[sync {name}] {report.summary()}")
    for _line, msg in report.errors:
        logger.warning(f"[sync {name}] {msg}")
    return report.summary()


# Trois réessais, à environ 10, 20 et 40 minutes
_RETRY = dict(
    autoretry_for=(Exception,), dont_autoretry_for=(AlreadyRunning,),
    retry_backoff=600, retry_backoff_max=7200, retry_jitter=False, max_retries=3,
)


@shared_task(**_RETRY)
def task_sync_afrinic():
    return _sync("afrinic")


@shared_task(**_RETRY)
def task_sync_peeringdb():
    return _sync("peeringdb")


@shared_task(**_RETRY)
def task_sync_pulse():
    return _sync("pulse")


@shared_task(**_RETRY)
def task_sync_banque_mondiale():
    return _sync("banque_mondiale")


# --- Entretien ---
REQUEST_LOG_DAYS = 90


@shared_task
def task_purge():
    """Supprime les jetons expirés et les entrées de plus de 90 jours de l'ancien journal des requêtes."""
    from datetime import timedelta

    from django.core.management import call_command
    from django.utils import timezone
    from rest_framework_tracking.models import APIRequestLog

    call_command("flushexpiredtokens")
    limit = timezone.now() - timedelta(days=REQUEST_LOG_DAYS)
    n, _ = APIRequestLog.objects.filter(requested_at__lt=limit).delete()
    logger.info(f"[purge] {n} entrée(s) du journal des requêtes supprimée(s)")
    return n
