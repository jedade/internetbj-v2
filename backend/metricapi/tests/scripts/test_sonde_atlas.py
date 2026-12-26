from datetime import datetime
from unittest.mock import patch

from django.test import TestCase

from metricapi.constants import METRIC_TYPES, FREQUENCIES
from metricapi.factories import MetricFactory
from metricapi.models import MetricValue
from metricapi.scripts.sonde_atlas.sonde_atlas import SondeAtlasDataCollector

from metricapi.tests.data.atlas_probe import atlas_probe_json


class TestBjIpAsnDataCollector(TestCase):
    def setUp(self) -> None:
        self.collect_atlas_sonde_data_patcher = patch(
            "metricapi.scripts.sonde_atlas.sonde_atlas.collect_atlas_sonde_data",
            return_value=atlas_probe_json,
        ).start()
        self.collect_atlas_sonde_data = self.collect_atlas_sonde_data_patcher.start()

        self.get_mappings_patcher = patch(
            "metricapi.scripts.sonde_atlas.sonde_atlas.SondeAtlasDataCollector.get_mappings",
            return_value={},
        ).start()
        self.get_mappings = self.get_mappings_patcher.start()

    def tearDown(self) -> None:
        self.collect_atlas_sonde_data_patcher.stop()
        self.get_mappings_patcher.stop()

    def test_sonde_atlas_stat(self):
        metric = MetricFactory(metric_type=METRIC_TYPES.OBJECT, slug="sonde_atlas_stat")
        sut = SondeAtlasDataCollector()

        self.assertFalse(sut.sonde_atlas_stat(metric))

        sut.collect_data()
        self.assertTrue(sut.sonde_atlas_stat(metric))

        metricvalue = MetricValue.objects.filter(metric=metric).first()
        metricvalue_count = MetricValue.objects.filter(metric=metric).count()

        current_date = datetime.utcnow()

        # we saved one metric value
        self.assertEqual(metricvalue_count, 1)
        self.assertEqual(metricvalue.frequency, FREQUENCIES.MONTH)
        self.assertEqual(metricvalue.frequency_value.month, current_date.month)
        self.assertEqual(metricvalue.data.get("value").get("Total"), 70)
        self.assertEqual(metricvalue.data.get("value").get("Abandoned"), 60)
        self.assertEqual(metricvalue.data.get("value").get("Connected"), 3)
        self.assertEqual(metricvalue.data.get("value").get("Disconnected"), 4)
        self.assertEqual(metricvalue.data.get("value").get("Never Connected"), 3)

    def test_sonde_atlas(self):
        metric = MetricFactory(metric_type=METRIC_TYPES.OBJECT, slug="sonde_atlas_stat")
        sut = SondeAtlasDataCollector()

        self.assertFalse(sut.sonde_atlas(metric))
        sut.collect_data()
        self.assertTrue(sut.sonde_atlas(metric))

        metricvalue = MetricValue.objects.filter(metric=metric).first()
        metricvalue_count = MetricValue.objects.filter(metric=metric).count()

        current_date = datetime.utcnow()

        # we saved one metric value
        self.assertEqual(metricvalue_count, 1)
        self.assertEqual(metricvalue.frequency, FREQUENCIES.MONTH)
        self.assertEqual(metricvalue.frequency_value.month, current_date.month)
        self.assertEqual(metricvalue.data.get("value"), atlas_probe_json)

    def test_collect_data(self):
        MetricFactory(
            metric_type=METRIC_TYPES.OBJECT,
            slug="sonde_atlas",
        )

        sut = SondeAtlasDataCollector()

        sut.collect_data()

        self.assertEqual(self.collect_atlas_sonde_data_patcher.call_count, 1)
