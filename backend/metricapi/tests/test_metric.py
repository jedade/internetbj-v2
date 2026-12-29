from django.urls import reverse

from metricapi.constants import FREQUENCIES, METRIC_TYPES
from metricapi.factories import MetricFactory
from metricapi.tests.base import BaseTestCase


class TestMetricAPI(BaseTestCase):
    def test_can_create_metric(self):
        payload = {
            "min_frequency": FREQUENCIES.DAY,
            "name": "m1",
            "slug": "m1-1",
            "metric_type": METRIC_TYPES.NUMBER,
        }

        self.client.logout()

        r = self.client.post(reverse("metric-list"), data=payload)
        self.assertEqual(r.status_code, 401)

        self.client.force_authenticate(self.user)

        r = self.client.post(reverse("metric-list"), data=payload)
        self.assertEqual(r.status_code, 403)

        self.user.is_staff = True
        self.user.is_superuser = True  # tous les droits ; les rôles sont testés dans test_audit_2026_12.py
        self.user.save()
        self.client.force_authenticate(self.user)
        r = self.client.post(reverse("metric-list"), data=payload)
        self.assertEqual(r.status_code, 201)

        self.assertEqual(r.data.get("slug"), "m1")

    def test_can_patch_metric(self):
        m = MetricFactory(min_frequency=FREQUENCIES.MONTH)

        payload = {
            "min_frequency": FREQUENCIES.DAY,
            "name": "m2",
            "slug": "m2",
        }

        self.client.logout()

        r = self.client.patch(reverse("metric-detail", args=[m.pk]), data=payload)
        self.assertEqual(r.status_code, 401)

        self.client.force_authenticate(self.user)

        r = self.client.patch(reverse("metric-detail", args=[m.pk]), data=payload)
        self.assertEqual(r.status_code, 403)

        self.user.is_staff = True
        self.user.is_superuser = True  # tous les droits ; les rôles sont testés dans test_audit_2026_12.py
        self.user.save()
        self.client.force_authenticate(self.user)
        r = self.client.patch(reverse("metric-detail", args=[m.pk]), data=payload)
        self.assertEqual(r.status_code, 200)

        self.assertEqual(r.data.get("name"), "m2")
        self.assertNotEqual(r.data.get("slug"), "m2")

    def test_can_list_metric(self):
        MetricFactory(min_frequency=FREQUENCIES.MONTH)
        MetricFactory(min_frequency=FREQUENCIES.DAY)
        MetricFactory(min_frequency=FREQUENCIES.DAY)
        MetricFactory(min_frequency=FREQUENCIES.YEAR)

        r = self.client.get(reverse("metric-list"))
        self.assertEqual(r.status_code, 200)
        self.assertEqual(len(r.data), 4)

        self.client.logout()
        r = self.client.get(reverse("metric-list"))
        self.assertEqual(r.status_code, 200)
        self.assertEqual(len(r.data), 4)

    def test_can_delete_metric(self):
        m = MetricFactory(min_frequency=FREQUENCIES.MONTH)

        self.client.logout()

        r = self.client.delete(reverse("metric-detail", args=[m.pk]))
        self.assertEqual(r.status_code, 401)

        self.client.force_authenticate(self.user)

        r = self.client.delete(reverse("metric-detail", args=[m.pk]))
        self.assertEqual(r.status_code, 403)

        self.user.is_staff = True
        self.user.is_superuser = True  # tous les droits ; les rôles sont testés dans test_audit_2026_12.py
        self.user.save()
        self.client.force_authenticate(self.user)
        r = self.client.delete(reverse("metric-detail", args=[m.pk]))
        self.assertEqual(r.status_code, 204)
