import ipaddress
import socket

import requests
from celery import shared_task
from celery.exceptions import MaxRetriesExceededError
from celery.utils.log import get_task_logger
from django.conf import settings
from sentry_sdk import capture_exception

from mesureapi.constants import STATE
from mesureapi.models import UrlTest

logger = get_task_logger(__name__)


def resolves_to_public(host):
    """Vrai si le nom de domaine existe et ne pointe QUE vers des adresses publiques.

    Un nom public peut pointer vers 127.0.0.1 ou 10.x : le service de scan atteindrait sinon
    le réseau interne.
    """
    try:
        infos = socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)
    except (OSError, UnicodeError):
        return False
    addresses = {ipaddress.ip_address(info[4][0].split("%")[0]) for info in infos}
    return bool(addresses) and all(a.is_global and not a.is_multicast for a in addresses)


def _finish(test, state, results=None):
    test.state = state
    if results is not None:
        test.results = results
    test.save()


@shared_task(bind=True, max_retries=3)
def domain_scan(self, domain_id, *args, **kwargs):
    domain = UrlTest.objects.get(id=domain_id)

    if not resolves_to_public(domain.url):
        _finish(domain, STATE.FAILED, {"error": "domaine introuvable ou adresse non publique"})
        return

    try:
        # paramètre encodé par requests : une valeur comme « x.com&autre=… » ne peut pas ajouter de paramètres
        r = requests.get(
            f"{settings.DOMAIN_SCAN_API_HOST_NAME}/domain",
            params={"domain": domain.url},
            timeout=10,
        )
    except requests.RequestException as e:
        capture_exception(e)
        try:
            raise self.retry(exc=e, countdown=10)
        except (MaxRetriesExceededError, requests.RequestException):
            # dernier essai : l'état ne doit pas rester « en attente »
            _finish(domain, STATE.FAILED, {"error": "service de scan injoignable"})
            return

    try:
        if r.status_code != 200:
            raise ValueError(f"statut {r.status_code}")
        results = r.json()
    except ValueError as e:
        logger.warning("scan de domaine : réponse inexploitable (%s)", e)
        _finish(domain, STATE.FAILED, {"error": "réponse du service de scan inexploitable"})
        return
    _finish(domain, STATE.DONE, results)
