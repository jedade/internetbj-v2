import requests
from celery import shared_task
from celery.utils.log import get_task_logger
from django.conf import settings
from sentry_sdk import capture_exception

from mesureapi.constants import STATE
from mesureapi.models import UrlTest
from mesureapi.utils import perform_availability_test

logger = get_task_logger(__name__)


@shared_task(bind=True)
def domain_scan(self, domain_id, *args, **kwargs):
    domain = UrlTest.objects.get(id=domain_id)

    try:
        # paramètre encodé par requests : une valeur comme « x.com&autre=… » ne peut pas ajouter de paramètres
        r = requests.get(
            f"{settings.DOMAIN_SCAN_API_HOST_NAME}/domain",
            params={"domain": domain.url},
            timeout=10,
        )
    except requests.RequestException as e:
        capture_exception(e)
        raise self.retry(exc=e, countdown=10)

    if r.status_code == 200:
        domain.results = r.json()
        domain.state = STATE.DONE
        domain.save()
    else:
        logger.debug(f"{r.status_code} {r.content}")
        domain.state = STATE.FAILED
        domain.save()
        raise Exception("Bad response from domain scan api server")


@shared_task
def availability_test(domain_id, *args, **kwargs):
    domain = UrlTest.objects.get(id=domain_id)

    r = perform_availability_test(domain.url)

    if r.status_code == 200:
        domain.results = r.json()
        domain.state = STATE.DONE
        domain.save()
