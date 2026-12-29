"""Scan de domaine : réservé aux comptes connectés, jamais bloqué « en attente »."""
from unittest.mock import Mock, patch

import pytest
import requests
from django.urls import reverse
from rest_framework.test import APIClient

from mesureapi import tasks
from mesureapi.constants import STATE
from mesureapi.models import UrlTest

pytestmark = pytest.mark.django_db


@pytest.fixture
def api(django_user_model):
    client = APIClient()
    client.force_authenticate(django_user_model.objects.create_user("bob", "bob@example.org", "x"))
    return client


def test_create_then_read(api):
    with patch("mesureapi.views.celery.current_app.send_task") as send:
        r = api.post(reverse("mesure:urltest-list"), {"url": "example.com", "type": "domain_scan"})
    assert r.status_code == 201 and send.called
    r = api.get(reverse("mesure:urltest-detail", args=[r.data["pk"]]))
    assert r.status_code == 200 and r.data["state"] == STATE.PENDING


def test_type_is_required_and_availability_is_refused(api):
    assert api.post(reverse("mesure:urltest-list"), {"url": "example.com"}).status_code == 400
    assert api.post(reverse("mesure:urltest-list"), {"url": "example.com", "type": "availability_test"}).status_code == 400


@pytest.mark.parametrize("response, state", [
    (Mock(status_code=200, json=Mock(return_value={"grade": "A"})), STATE.DONE),
    (Mock(status_code=500), STATE.FAILED),
    (Mock(status_code=200, json=Mock(side_effect=ValueError("json"))), STATE.FAILED),
])
def test_scan_always_ends(response, state):
    d = UrlTest.objects.create(url="example.com", type="domain_scan")
    with patch.object(tasks, "resolves_to_public", return_value=True), patch.object(tasks.requests, "get", return_value=response):
        tasks.domain_scan(d.pk)
    d.refresh_from_db()
    assert d.state == state


def test_scan_service_down_ends_as_failed():
    d = UrlTest.objects.create(url="example.com", type="domain_scan")
    with patch.object(tasks, "resolves_to_public", return_value=True), \
            patch.object(tasks.requests, "get", side_effect=requests.ConnectionError("panne")), \
            patch.object(tasks.domain_scan, "max_retries", 0):
        tasks.domain_scan.apply(args=[d.pk])
    d.refresh_from_db()
    assert d.state == STATE.FAILED


@pytest.mark.parametrize("ip, ok", [("10.0.0.5", False), ("127.0.0.1", False), ("169.254.169.254", False), ("8.8.8.8", True)])
def test_private_addresses_are_refused(ip, ok):
    with patch.object(tasks.socket, "getaddrinfo", return_value=[(2, 1, 6, "", (ip, 443))]):
        assert tasks.resolves_to_public("piege.example.com") is ok
