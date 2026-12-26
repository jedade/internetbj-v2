from datetime import datetime
from unittest.mock import patch

from django.test import TestCase

from metricapi.constants import METRIC_TYPES, FREQUENCIES
from metricapi.factories import MetricFactory
from metricapi.models import MetricValue
from metricapi.scripts.bj_ns import BjSNCollector


class TestBjSNCollector(TestCase):
    def test_getting_ns(self):
        sut = BjSNCollector()

        metric = MetricFactory(
            metric_type=METRIC_TYPES.OBJECT,
        )
        with patch(
            "metricapi.scripts.bj_ns.domain_ns_retrieval", return_value=["ns1", "ns2"]
        ) as domain_ns_retrieval, patch(
            "metricapi.scripts.bj_ns.check_ipv6", side_effect=[True, False]
        ) as check_ipv6:
            sut.collect_data()
            domain_ns_retrieval.assert_called_once()
            check_ipv6.assert_not_called()

            sut.bj_ns_stat(metric)

            metricvalue = MetricValue.objects.filter(metric=metric).first()
            metricvalue_count = MetricValue.objects.filter(metric=metric).count()

            current_date = datetime.utcnow()

            # we saved one metric value
            self.assertEqual(metricvalue_count, 1)
            self.assertEqual(metricvalue.frequency, FREQUENCIES.MONTH)
            self.assertEqual(metricvalue.frequency_value.month, current_date.month)
            self.assertEqual(
                metricvalue.data,
                {"value": [{"ns": "ns1", "ipv6": True}, {"ns": "ns2", "ipv6": False}]},
            )
