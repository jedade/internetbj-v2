# Create your tests here.
from unittest.mock import patch, Mock

from django.conf import settings
from django.urls import reverse
from rest_framework.test import APITestCase

from mesureapi.constants import STATE
from mesureapi.models import UrlTest
from mesureapi.tasks import domain_scan


class BaseTestCase(APITestCase):
    def setUp(self, password=None):

        super().setUp()


class DomainScanTest(BaseTestCase):
    def test_can_scan_domain(self):
        payload = {"url": "example.com"}
        r = self.client.post(reverse("mesure:urltest-list"), data=payload)

        self.assertEqual(r.status_code, 400)

        payload = {"url": "example.com", "type": "domain_scan"}
        r = self.client.post(reverse("mesure:urltest-list"), data=payload)

        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.data["url"], payload["url"])

        domain_scan_id = r.data["pk"]

        r = self.client.get(reverse("mesure:urltest-detail", args=[domain_scan_id]))
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["pk"], domain_scan_id)
        self.assertEqual(r.data["state"], STATE.PENDING)

    def test_scan_domain_task(self):
        d = UrlTest.objects.create(url="example.com")

        with patch("mesureapi.tasks.requests") as requests:

            result = Mock()
            result.status_code = 200
            result.json = Mock(return_value={})
            requests.get = Mock(return_value=result)
            domain_scan(d.pk)

            d.refresh_from_db()

            requests.get.assert_called()
            self.assertEqual(
                requests.get.call_args.args[0],
                f"{settings.DOMAIN_SCAN_API_HOST_NAME}/domain?domain={d.url}",
            )
            self.assertIsNotNone(d.results)

        r = self.client.get(reverse("mesure:urltest-detail", args=[d.pk]))
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["pk"], str(d.pk))
        self.assertEqual(r.data["state"], STATE.DONE)
        self.assertEqual(r.data["results"], {})
