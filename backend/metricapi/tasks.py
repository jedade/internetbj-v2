import asyncio

from celery import shared_task
from celery.utils.log import get_task_logger
from metricapi.scripts.bj_ns import BjSNCollector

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


@shared_task(autoretry_for=(Exception,), retry_backoff=600, max_retries=3)
def task_sync_afrinic():
    return _sync("afrinic")


@shared_task(autoretry_for=(Exception,), retry_backoff=600, max_retries=3)
def task_sync_peeringdb():
    return _sync("peeringdb")


@shared_task(autoretry_for=(Exception,), retry_backoff=600, max_retries=3)
def task_sync_pulse():
    return _sync("pulse")


@shared_task(autoretry_for=(Exception,), retry_backoff=600, max_retries=3)
def task_sync_banque_mondiale():
    return _sync("banque_mondiale")
