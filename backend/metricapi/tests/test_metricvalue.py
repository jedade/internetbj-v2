import json
from datetime import datetime

from django.urls import reverse
from rest_framework.test import APITestCase

from metricapi.constants import FREQUENCIES, METRIC_TYPES
from metricapi.factories import CategoryFactory, MetricFactory, MetricValueFactory
from metricapi.tests.base import BaseTestCase


class TestMetricValueAPI(BaseTestCase):
    def test_can_create_number_metricvalue(self):

        metric = MetricFactory(metric_type=METRIC_TYPES.NUMBER)
        current_date = datetime.utcnow()

        payload = {
            "frequency": FREQUENCIES.YEAR,
            "frequency_value": current_date.isoformat(),
            "metric": metric.pk,
            "data": json.dumps({"value": 1}),
        }
        r = self.client.post(reverse("metricvalue-list"), data=payload)
        self.assertEqual(r.status_code, 403)

        # only staff can create a metricvalue
        self.user.is_staff = True
        self.user.is_superuser = True  # tous les droits ; les rôles sont testés dans test_audit_2026_12.py
        self.user.save()
        self._clear_user_permissions_cache()

        r = self.client.post(reverse("metricvalue-list"), data=payload)
        self.assertEqual(r.status_code, 201)

        payload["data"] = json.dumps({"value": "lab"})

        r = self.client.post(reverse("metricvalue-list"), data=payload)
        self.assertEqual(r.status_code, 400)

        self.client.logout()

        payload["data"] = json.dumps({"value": 1})

        r = self.client.post(reverse("metricvalue-list"), data=payload)
        self.assertEqual(r.status_code, 401)

    def test_can_create_label_metricvalue(self):

        metric = MetricFactory(metric_type=METRIC_TYPES.LABEL)
        current_date = datetime.utcnow()

        payload = {
            "frequency": FREQUENCIES.YEAR,
            "frequency_value": current_date.isoformat(),
            "metric": metric.pk,
            "data": json.dumps({"value": "lab"}),
        }
        r = self.client.post(reverse("metricvalue-list"), data=payload)
        self.assertEqual(r.status_code, 403)

        # only staff can create a metricvalue
        self.user.is_staff = True
        self.user.is_superuser = True  # tous les droits ; les rôles sont testés dans test_audit_2026_12.py
        self.user.save()
        self._clear_user_permissions_cache()

        r = self.client.post(reverse("metricvalue-list"), data=payload)
        self.assertEqual(r.status_code, 201)

        payload["data"] = json.dumps({"value": 1})

        r = self.client.post(reverse("metricvalue-list"), data=payload)
        self.assertEqual(r.status_code, 400)

        self.client.logout()

        payload["data"] = json.dumps({"value": "lab"})

        r = self.client.post(reverse("metricvalue-list"), data=payload)
        self.assertEqual(r.status_code, 401)

    def test_can_create_list_of_label_metricvalues(self):
        metric = MetricFactory(metric_type=METRIC_TYPES.LIST_LABEL)
        current_date = datetime.utcnow()

        self.user.is_staff = True
        self.user.is_superuser = True  # tous les droits ; les rôles sont testés dans test_audit_2026_12.py
        self.user.save()

        payload = {
            "frequency": FREQUENCIES.YEAR,
            "frequency_value": current_date.isoformat(),
            "metric": metric.pk,
            "data": json.dumps({"value": ["hello", "world"]}),
        }

        r = self.client.post(reverse("metricvalue-list"), data=payload)
        self.assertEqual(r.status_code, 201)

        payload["data"] = json.dumps({"value": [0, 1]})

        r = self.client.post(reverse("metricvalue-list"), data=payload)
        self.assertEqual(r.status_code, 400)

    def test_can_create_list_of_number_metricvalues(self):
        metric = MetricFactory(metric_type=METRIC_TYPES.LIST_NUMBER)
        current_date = datetime.utcnow()

        self.user.is_staff = True
        self.user.is_superuser = True  # tous les droits ; les rôles sont testés dans test_audit_2026_12.py
        self.user.save()

        payload = {
            "frequency": FREQUENCIES.YEAR,
            "frequency_value": current_date.isoformat(),
            "metric": metric.pk,
            "data": json.dumps({"value": [0, 1]}),
        }

        r = self.client.post(reverse("metricvalue-list"), data=payload)
        self.assertEqual(r.status_code, 201)

        payload["data"] = json.dumps({"value": ["hello", "world"]})

        r = self.client.post(reverse("metricvalue-list"), data=payload)
        self.assertEqual(r.status_code, 400)

    def test_can_create_list_of_label_and_boolean_metricvalues(self):
        metric = MetricFactory(metric_type=METRIC_TYPES.LIST_LABEL_BOOLEAN)
        current_date = datetime.utcnow()

        self.user.is_staff = True
        self.user.is_superuser = True  # tous les droits ; les rôles sont testés dans test_audit_2026_12.py
        self.user.save()

        payload = {
            "frequency": FREQUENCIES.YEAR,
            "frequency_value": current_date.isoformat(),
            "metric": metric.pk,
            "data": json.dumps(
                {
                    "value": [
                        {"label": "L1", "value": True},
                        {"label": "rat", "value": False},
                    ]
                }
            ),
        }

        r = self.client.post(reverse("metricvalue-list"), data=payload)
        self.assertEqual(r.status_code, 201)

        payload["data"] = json.dumps(
            {
                "value": [
                    {"labl": "L1", "value": 0},
                    {"label": 7, "vale": False},
                ]
            }
        )

        r = self.client.post(reverse("metricvalue-list"), data=payload)
        self.assertEqual(r.status_code, 400)

    def test_can_create_list_of_label_and_number_metricvalues(self):
        metric = MetricFactory(metric_type=METRIC_TYPES.LIST_LABEL_NUMBER)
        current_date = datetime.utcnow()

        self.user.is_staff = True
        self.user.is_superuser = True  # tous les droits ; les rôles sont testés dans test_audit_2026_12.py
        self.user.save()

        payload = {
            "frequency": FREQUENCIES.YEAR,
            "frequency_value": current_date.isoformat(),
            "metric": metric.pk,
            "data": json.dumps(
                {"value": [{"label": "L1", "value": 1}, {"label": "", "value": 2}]}
            ),
        }

        r = self.client.post(reverse("metricvalue-list"), data=payload)
        self.assertEqual(r.status_code, 201)

        payload["data"] = json.dumps(
            {
                "value": [
                    {"labl": "L1", "value": 0},
                    {"label": 7, "vale": False},
                ]
            }
        )

        r = self.client.post(reverse("metricvalue-list"), data=payload)
        self.assertEqual(r.status_code, 400)

    def test_can_create_list_of_label_and_percentage_metricvalues(self):
        metric = MetricFactory(metric_type=METRIC_TYPES.LIST_LABEL_PERCENTAGE)
        current_date = datetime.utcnow()

        self.user.is_staff = True
        self.user.is_superuser = True  # tous les droits ; les rôles sont testés dans test_audit_2026_12.py
        self.user.save()

        payload = {
            "frequency": FREQUENCIES.YEAR,
            "frequency_value": current_date.isoformat(),
            "metric": metric.pk,
            "data": json.dumps(
                {"value": [{"label": "L1", "value": 12}, {"label": "", "value": 88}]}
            ),
        }

        r = self.client.post(reverse("metricvalue-list"), data=payload)
        self.assertEqual(r.status_code, 201)

        payload["data"] = json.dumps(
            {"value": [{"label": 5, "value": 1.2}, {"label": "", "value": True}]}
        )

        r = self.client.post(reverse("metricvalue-list"), data=payload)
        self.assertEqual(r.status_code, 400)

    def test_can_create_list_of_label_and_text_metricvalues(self):
        metric = MetricFactory(metric_type=METRIC_TYPES.LIST_LABEL_TEXT)
        current_date = datetime.utcnow()

        self.user.is_staff = True
        self.user.is_superuser = True  # tous les droits ; les rôles sont testés dans test_audit_2026_12.py
        self.user.save()

        payload = {
            "frequency": FREQUENCIES.YEAR,
            "frequency_value": current_date.isoformat(),
            "metric": metric.pk,
            "data": json.dumps(
                {
                    "value": [
                        {"label": "L1", "value": "B"},
                        {"label": "L2", "value": "A"},
                    ]
                }
            ),
        }

        r = self.client.post(reverse("metricvalue-list"), data=payload)
        self.assertEqual(r.status_code, 201)

        payload["data"] = json.dumps(
            {"value": [{"label": 5, "value": 1.2}, {"label": "", "value": True}]}
        )

        r = self.client.post(reverse("metricvalue-list"), data=payload)
        self.assertEqual(r.status_code, 400)

    def test_can_create_metricvalue_with_structure(self):

        _structure = {
            "region": "str",
            "median_download": "float",
            "median_upload": "float",
            "download": "float",
            "upload": "float",
        }

        metric = MetricFactory(metric_type=METRIC_TYPES.NUMBER, structure=_structure)
        current_date = datetime.utcnow()

        payload = {
            "frequency": FREQUENCIES.YEAR,
            "frequency_value": current_date.isoformat(),
            "metric": metric.pk,
            "data": json.dumps({"value": 1}),
        }
        r = self.client.post(reverse("metricvalue-list"), data=payload)
        self.assertEqual(r.status_code, 403)

        # only staff can create a metricvalue
        self.user.is_staff = True
        self.user.is_superuser = True  # tous les droits ; les rôles sont testés dans test_audit_2026_12.py
        self.user.save()
        self._clear_user_permissions_cache()

        r = self.client.post(reverse("metricvalue-list"), data=payload)
        self.assertEqual(r.status_code, 201)

        self.client.logout()

        r = self.client.post(reverse("metricvalue-list"), data=payload)
        self.assertEqual(r.status_code, 401)

    def test_can_create_object_metricvalues(self):

        _structure = {
            "region": "str",
            "median_download": "float",
            "median_upload": "float",
            "download": "float",
            "upload": "float",
        }

        metric = MetricFactory(metric_type=METRIC_TYPES.OBJECT, structure=_structure)

        current_date = datetime.utcnow()

        self.user.is_staff = True
        self.user.is_superuser = True  # tous les droits ; les rôles sont testés dans test_audit_2026_12.py
        self.user.save()

        mv_data = {
            "region": "Cotonou",
            "median_download": 2.489,
            "median_upload": 84.8,
            "download": 84.8,
            "upload": 85.059,
        }

        payload = {
            "frequency": FREQUENCIES.YEAR,
            "frequency_value": current_date.isoformat(),
            "metric": metric.pk,
            "data": json.dumps(mv_data),
        }

        r = self.client.post(reverse("metricvalue-list"), data=payload)
        self.assertEqual(r.status_code, 201)

        payload["data"] = json.dumps({"value": "hello"})

        r = self.client.post(reverse("metricvalue-list"), data=payload)
        self.assertEqual(r.status_code, 400)

        mv_data = {
            "region": True,
            "median_download": 2.489,
            "median_upload": {"pp": 84.8},
            "download": 84.8,
            "upload": 85.059,
        }

        payload = {
            "frequency": FREQUENCIES.YEAR,
            "frequency_value": current_date.isoformat(),
            "metric": metric.pk,
            "data": json.dumps(mv_data),
        }

        r = self.client.post(reverse("metricvalue-list"), data=payload)
        self.assertEqual(r.status_code, 400)

    def test_can_create_image_metricvalues(self):
        metric = MetricFactory(metric_type=METRIC_TYPES.IMAGE)
        current_date = datetime.utcnow()

        self.user.is_staff = True
        self.user.is_superuser = True  # tous les droits ; les rôles sont testés dans test_audit_2026_12.py
        self.user.save()

        payload = {
            "frequency": FREQUENCIES.YEAR,
            "frequency_value": current_date.isoformat(),
            "metric": metric.pk,
            "data": json.dumps(
                {
                    "value": [
                        {
                            "link": "https://example.com/img.png",
                            "description": "lorem ipsum",
                        }
                    ]
                }
            ),
        }

        r = self.client.post(reverse("metricvalue-list"), data=payload)
        self.assertEqual(r.status_code, 201)

        payload["data"] = json.dumps({"value": [{"link": False, "description": 2}]})

        r = self.client.post(reverse("metricvalue-list"), data=payload)
        self.assertEqual(r.status_code, 400)

    def test_can_put_metricvalue(self):
        current_date = datetime.utcnow()

        metric = MetricFactory(metric_type="NUMBER")
        mv = MetricValueFactory(
            metric=metric,
            data={"value": 1},
            frequency_value=current_date,
            frequency=FREQUENCIES.YEAR,
        )
        payload = {
            "frequency": FREQUENCIES.YEAR,
            "frequency_value": current_date.isoformat(),
            "metric": metric.pk,
            "data": json.dumps({"value": 1}),
        }

        r = self.client.put(reverse("metricvalue-detail", args=[mv.pk]), data=payload)
        self.assertEqual(r.status_code, 403)

        # only staff can patch a metricvalue
        self.user.is_staff = True
        self.user.is_superuser = True  # tous les droits ; les rôles sont testés dans test_audit_2026_12.py
        self.user.save()
        self._clear_user_permissions_cache()

        r = self.client.put(reverse("metricvalue-detail", args=[mv.pk]), data=payload)
        self.assertEqual(r.status_code, 200)

        self.client.logout()

        r = self.client.put(reverse("metricvalue-detail", args=[mv.pk]), data=payload)
        self.assertEqual(r.status_code, 401)

    def test_can_patch_metricvalue(self):

        current_date = datetime.utcnow()

        metric = MetricFactory(metric_type="NUMBER")

        metric_value = MetricValueFactory(
            metric=metric,
            data={"value": 1},
            frequency_value=current_date,
            frequency=FREQUENCIES.YEAR,
        )

        payload = {
            "data": json.dumps({"value": 1}),
        }

        r = self.client.patch(
            reverse("metricvalue-detail", args=[metric_value.pk]), data=payload
        )
        self.assertEqual(r.status_code, 403)

        # only staff can patch a metricvalue
        self.user.is_staff = True
        self.user.is_superuser = True  # tous les droits ; les rôles sont testés dans test_audit_2026_12.py
        self.user.save()
        self._clear_user_permissions_cache()
        r = self.client.patch(
            reverse("metricvalue-detail", args=[metric_value.pk]), data=payload
        )
        self.assertEqual(r.status_code, 200)

        self.client.logout()

        r = self.client.patch(
            reverse("metricvalue-detail", args=[metric_value.pk]), data=payload
        )
        self.assertEqual(r.status_code, 401)

    def test_metricvalues_of_type_number_filtering_year_frequency(self):

        # year frequency
        current_date = datetime.utcnow()
        m = MetricFactory(metric_type=METRIC_TYPES.NUMBER)

        MetricValueFactory(
            metric=m,
            data={"value": 1},
            frequency_value=current_date,
            frequency=FREQUENCIES.YEAR,
        )
        MetricValueFactory(
            metric=m,
            data={"value": 1},
            frequency_value=(current_date.replace(year=current_date.year - 1)),
            frequency=FREQUENCIES.YEAR,
        )
        MetricValueFactory(
            metric=m,
            data={"value": 1},
            frequency_value=(current_date.replace(year=current_date.year - 2)),
            frequency=FREQUENCIES.YEAR,
        )

        r = self.client.get(reverse("metricvalue-list"), {"metric": m.slug})

        self.assertEqual(r.status_code, 200)
        self.assertEqual(len(r.data), 3)

        # if there is a metric value with out the same frequency, we can filter by frequency to have an uniform frequency
        MetricValueFactory(
            metric=m,
            data={"value": 1},
            frequency_value=(current_date.replace(year=current_date.year - 2)),
            frequency=FREQUENCIES.MONTH,
        )

        r = self.client.get(
            reverse("metricvalue-list"), {"metric": m.slug, "frequency": "year"}
        )

        self.assertEqual(r.status_code, 200)
        self.assertEqual(len(r.data), 3)

    def test_metricvalues_of_type_number_filtering_month_frequency(self):
        # month frequency
        current_date = datetime.utcnow()
        m = MetricFactory(metric_type=METRIC_TYPES.NUMBER)

        MetricValueFactory(
            metric=m,
            data={"value": 1},
            frequency_value=current_date,
            frequency=FREQUENCIES.MONTH,
        )
        MetricValueFactory(
            metric=m,
            data={"value": 1},
            frequency_value=(current_date.replace(year=current_date.month - 1)),
            frequency=FREQUENCIES.MONTH,
        )
        MetricValueFactory(
            metric=m,
            data={"value": 1},
            frequency_value=(current_date.replace(year=current_date.month - 2)),
            frequency=FREQUENCIES.MONTH,
        )

        r = self.client.get(reverse("metricvalue-list"), {"metric": m.slug})

        self.assertEqual(r.status_code, 200)
        self.assertEqual(len(r.data), 3)

        # if there is a metric value with out the same frequency, we can filter by frequency to have an uniform frequency
        MetricValueFactory(
            metric=m,
            data={"value": 1},
            frequency_value=(current_date.replace(year=current_date.month - 3)),
            frequency=FREQUENCIES.YEAR,
        )

        r = self.client.get(
            reverse("metricvalue-list"), {"metric": m.slug, "frequency": "month"}
        )

        self.assertEqual(r.status_code, 200)
        self.assertEqual(len(r.data), 3)

    def test_can_filter_by_date_attribute(self):
        current_date = datetime.utcnow()
        current_date = current_date.replace(day=11)
        m = MetricFactory(metric_type=METRIC_TYPES.NUMBER)

        MetricValueFactory(
            metric=m,
            data={"value": 1},
            frequency_value=current_date,
            frequency=FREQUENCIES.YEAR,
        )
        MetricValueFactory(
            metric=m,
            data={"value": 1},
            frequency_value=(current_date.replace(year=current_date.year - 1, month=1)),
            frequency=FREQUENCIES.YEAR,
        )
        MetricValueFactory(
            metric=m,
            data={"value": 1},
            frequency_value=(current_date.replace(year=current_date.year - 2, day=12)),
            frequency=FREQUENCIES.YEAR,
        )
        MetricValueFactory(
            metric=m,
            data={"value": 1},
            frequency_value=(current_date.replace(year=current_date.year - 2, day=12)),
            frequency=FREQUENCIES.YEAR,
        )

        r = self.client.get(
            reverse("metricvalue-list"), {"metric": m.slug, "year": current_date.year}
        )
        self.assertEqual(len(r.data), 1)

        r = self.client.get(reverse("metricvalue-list"), {"metric": m.slug, "month": 1})
        self.assertEqual(len(r.data), 1)

        r = self.client.get(reverse("metricvalue-list"), {"metric": m.slug, "day": 12})
        self.assertEqual(len(r.data), 2)

        r = self.client.get(
            reverse("metricvalue-list"), {"metric": m.slug, "day": "ddf"}
        )
        self.assertEqual(len(r.data), 4)

        r = self.client.get(
            reverse("metricvalue-list"),
            {"metric": m.slug, "day": 12, "year": current_date.day},
        )
        self.assertEqual(len(r.data), 0)

        r = self.client.get(
            reverse("metricvalue-list"),
            {"metric": m.slug, "day": 12, "year": "dsd"},
        )
        self.assertEqual(len(r.data), 2)

        # let's test it against a bad input format
        r = self.client.get(reverse("metricvalue-list"), {"metric": m.slug, "day": "p"})
        self.assertEqual(len(r.data), 4)

    def test_newest_metric_values_filtering(self):

        current_date = datetime.utcnow()
        m = MetricFactory(metric_type=METRIC_TYPES.NUMBER)

        MetricValueFactory(
            metric=m,
            data={"value": 1},
            frequency_value=current_date,
            frequency=FREQUENCIES.YEAR,
        )
        MetricValueFactory(
            metric=m,
            data={"value": 1},
            frequency_value=(current_date.replace(year=current_date.year - 1, month=1)),
            frequency=FREQUENCIES.YEAR,
        )
        MetricValueFactory(
            metric=m,
            data={"value": 1},
            frequency_value=(current_date.replace(year=current_date.year - 2, day=12)),
            frequency=FREQUENCIES.YEAR,
        )
        MetricValueFactory(
            metric=m,
            data={"value": 1},
            frequency_value=(current_date.replace(year=current_date.year - 2, day=12)),
            frequency=FREQUENCIES.YEAR,
        )

        r = self.client.get(
            reverse("metricvalue-list"), {"metric": m.slug, "newest": 1}
        )
        self.assertEqual(len(r.data), 1)
        vdate = datetime.fromisoformat(r.data[0]["date"])
        self.assertEqual(vdate.year, current_date.year)

        # disable if the value is 0
        r = self.client.get(
            reverse("metricvalue-list"), {"metric": m.slug, "newest": 0}
        )
        self.assertEqual(len(r.data), 4)

        # do not get stuck on invalid input
        r = self.client.get(
            reverse("metricvalue-list"), {"metric": m.slug, "newest": "s"}
        )
        self.assertEqual(len(r.data), 4)

    def test_only_admin_can_list_all_metrics(self):
        r = self.client.get(reverse("metricvalue-list"))
        self.assertEqual(r.status_code, 403)

        self.user.is_staff = True
        self.user.is_superuser = True  # tous les droits ; les rôles sont testés dans test_audit_2026_12.py
        self.user.save()
        r = self.client.get(reverse("metricvalue-list"))
        self.assertEqual(r.status_code, 200)

        self.client.logout()
        r = self.client.get(reverse("metricvalue-list"))

        self.assertEqual(r.status_code, 401)

    def test_any_one_can_read_public_metric_value(self):
        pass

    def test_only_authenticated_user_can_read_private_metric(self):
        pass

    def test_can_create_metric_of_type_label(self):
        # here we should assert the the validation for the metric creation is performed

        pass
