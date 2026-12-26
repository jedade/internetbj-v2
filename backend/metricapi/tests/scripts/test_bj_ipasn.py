from datetime import datetime
from pathlib import Path
import random
from unittest.mock import patch, PropertyMock

import pytest
from django.test import TestCase

from metricapi.constants import METRIC_TYPES, FREQUENCIES
from metricapi.factories import MetricFactory
from metricapi.models import MetricValue
from metricapi.scripts.ip_asn.bj_ipasn import (
    MetricDescription,
    BjIpAsnDataCollector,
)
import pandas as pd

from metricapi.tests.data.atlas_probe import mass_scan_result


@pytest.mark.skip  # fixme
class TestBjIpAsnDataCollector(TestCase):
    def setUp(self) -> None:
        headers = [
            "Registry",
            "Country Code",
            "Type",
            "Start",
            "Value",
            "Date",
            "Status",
            "Extensions",
        ]
        csv_df = pd.read_csv(
            str(Path("./metricapi/tests/data/afrinic_data.csv").absolute()),
            delimiter="|",
            comment="#",
            names=headers,
            dtype=str,
            keep_default_na=False,
            na_values=[""],
            encoding="utf-8",
        )[4:]
        data = csv_df[(csv_df["Country Code"] == "BJ")]

        self.csv_data = data

        self.get_data_patcher = patch(
            "metricapi.scripts.ip_asn.bj_ipasn.BjIpAsnDataCollector.get_data",
            return_value=data,
        ).start()
        self.get_data = self.get_data_patcher.start()

        self.get_asn_ripe_patcher = patch(
            "metricapi.scripts.utils.get_asn_ripe", return_value="unknown"
        )
        self.get_asn_ripe = self.get_asn_ripe_patcher.start()

        self.get_asn_net_name_patcher = patch(
            "metricapi.scripts.utils.get_asn_net_name", return_value="unknown"
        )
        self.get_asn_net_name = self.get_asn_net_name_patcher.start()

        self.check_blacklist_patcher = patch(
            "metricapi.scripts.ip_asn.bj_ipasn.check_blacklist", return_value=None
        )
        self.check_blacklist = self.check_blacklist_patcher.start()

        self.get_mappings_patcher = patch(
            "metricapi.scripts.ip_asn.bj_ipasn.BjIpAsnDataCollector.get_mappings",
            return_value={},
        )
        self.get_mappings = self.get_mappings_patcher.start()

        self.ipv6_number_patcher = patch(
            "metricapi.scripts.ip_asn.bj_ipasn.BjIpAsnDataCollector.ipv6_number"
        )
        self.ipv6_number = self.ipv6_number_patcher.start()

        self.ipv4_number_patcher = patch(
            "metricapi.scripts.ip_asn.bj_ipasn.BjIpAsnDataCollector.ipv4_number"
        )
        self.ipv4_number = self.ipv4_number_patcher.start()

        self.collect_routing_sec = patch(
            "metricapi.scripts.ip_asn.bj_ipasn.collect_routing_sec",
            return_value=None,
        )
        self.collect_routing_sec = self.collect_routing_sec.start()

    def tearDown(self) -> None:
        self.csv_data = None
        self.get_data_patcher.stop()
        self.get_asn_ripe_patcher.stop()
        self.get_asn_net_name_patcher.stop()
        self.check_blacklist_patcher.stop()
        self.get_mappings_patcher.stop()
        self.ipv6_number_patcher.stop()
        self.ipv4_number_patcher.stop()
        self.collect_routing_sec.stop()

    def test_save_ip_all(self):
        # let's test that the ip asn are saved

        metric = MetricFactory(
            metric_type=METRIC_TYPES.OBJECT,
            structure={
                "ipaddr": "str",
                "cidr": "str",
                "ip_date": "date",
                "ip_status": "str",
                "asn_date": "date",
                "asn_num": "str",
                "asn_status": "str",
                "owner": "str",
            },
        )
        sut = BjIpAsnDataCollector()

        sut.collect_data()
        sut.save_ip_all(metric)

        metricvalue = MetricValue.objects.filter(metric=metric).first()
        metricvalue_count = MetricValue.objects.filter(metric=metric).count()

        current_date = datetime.utcnow()

        # we saved one metric value
        self.assertEqual(metricvalue_count, 1)
        self.assertEqual(metricvalue.frequency, FREQUENCIES.MONTH)
        self.assertEqual(metricvalue.frequency_value.month, current_date.month)

    def test_collect_data(self):
        # let's test that the ip asn are saved

        MetricFactory(
            metric_type=METRIC_TYPES.OBJECT,
            slug="ip_asn",
            structure={
                "ipaddr": "str",
                "cidr": "str",
                "ip_date": "date",
                "ip_status": "str",
                "asn_date": "date",
                "asn_num": "str",
                "asn_status": "str",
                "owner": "str",
            },
        )
        MetricFactory(
            metric_type=METRIC_TYPES.OBJECT,
            slug="ip_asn_1",
            structure={
                "ipaddr": "str",
                "cidr": "str",
                "ip_date": "date",
                "ip_status": "str",
                "asn_date": "date",
                "asn_num": "str",
                "asn_status": "str",
                "owner": "str",
            },
        )
        sut = BjIpAsnDataCollector()

        with patch(
            "metricapi.scripts.ip_asn.bj_ipasn.BjIpAsnDataCollector.save_ip_all"
        ) as save_ip_all:
            self.get_mappings.return_value = {
                "test_slug": MetricDescription(slug="ip_asn", filler="save_ip_all"),
            }
            sut.collect_and_save_data()

            self.assertEqual(save_ip_all.call_count, 1)

            self.get_mappings.return_value = {
                "test_slug": MetricDescription(slug="ip_asn", filler="save_ip_all"),
                "test_slug_1": MetricDescription(slug="ip_asn_1", filler="save_ip_all"),
            }
            # let's check that the script is idempotent
            # when called in the same period of it's frequency

            sut.collect_and_save_data()

            self.assertEqual(save_ip_all.call_count, 2)

            self.get_mappings.return_value = {
                "test_slug": MetricDescription(slug="ip_asn", filler="save_ip_all"),
                "test_slug_1": MetricDescription(slug="ip_asn_1", filler="save_ip_all"),
            }
            # let's check that the script is idempotent
            # when called in the same period of it's frequency

            sut.collect_and_save_data()

            self.assertEqual(save_ip_all.call_count, 2)

    def test_save_ipv6(self):
        # let's test that the ip asn are saved

        metric = MetricFactory(
            metric_type=METRIC_TYPES.NUMBER,
        )
        sut = BjIpAsnDataCollector()

        self.ipv6_number.return_value = 12

        sut.collect_data()
        sut.save_ipv6_number(metric)

        self.assertEqual(self.ipv6_number.call_count, 1)

        metricvalue = MetricValue.objects.filter(metric=metric).first()
        metricvalue_count = MetricValue.objects.filter(metric=metric).count()

        current_date = datetime.utcnow()

        # we saved one metric value
        self.assertEqual(metricvalue_count, 1)
        self.assertEqual(metricvalue.frequency, FREQUENCIES.MONTH)
        self.assertEqual(metricvalue.frequency_value.month, current_date.month)
        self.assertEqual(metricvalue.data, {"value": 12})

    def test_save_ipv4(self):
        # let's test that the ip asn are saved

        metric = MetricFactory()
        sut = BjIpAsnDataCollector()

        self.ipv4_number.return_value = 12

        sut.collect_data()
        sut.save_ipv4_number(metric)

        self.assertEqual(self.ipv4_number.call_count, 1)

        metricvalue = MetricValue.objects.filter(metric=metric).first()
        metricvalue_count = MetricValue.objects.filter(metric=metric).count()

        current_date = datetime.utcnow()

        # we saved one metric value
        self.assertEqual(metricvalue_count, 1)
        self.assertEqual(metricvalue.frequency, FREQUENCIES.MONTH)
        self.assertEqual(metricvalue.frequency_value.month, current_date.month)
        self.assertEqual(metricvalue.data, {"value": 12})

    def test_gen_asn_data(self):
        # let's test that the ip asn are saved

        metric = MetricFactory(metric_type=METRIC_TYPES.OBJECT, slug="asn_data")
        sut = BjIpAsnDataCollector()

        sut.collect_data()
        sut.gen_asn(metric)

        metricvalue = MetricValue.objects.filter(metric=metric).first()
        metricvalue_count = MetricValue.objects.filter(metric=metric).count()

        current_date = datetime.utcnow()

        # we saved one metric value
        self.assertEqual(metricvalue_count, 1)
        self.assertEqual(metricvalue.frequency, FREQUENCIES.MONTH)
        self.assertEqual(metricvalue.frequency_value.month, current_date.month)
        self.assertEqual(len(metricvalue.data.get("value")), 13)
        values = metricvalue.data.get("value")
        random_elmt = random.choice(values)

        self.assertTrue("num_asn" in random_elmt)
        self.assertTrue("asn_owner" in random_elmt)
        self.assertTrue("asn_status" in random_elmt)
        self.assertTrue("afrinic_created_at" in random_elmt)

    def test_gen_ipv4_data(self):
        metric = MetricFactory(metric_type=METRIC_TYPES.OBJECT, slug="gen_ipv4")
        sut = BjIpAsnDataCollector()

        sut.collect_data()
        sut.gen_ipv4(metric)

        metricvalue = MetricValue.objects.filter(metric=metric).first()
        metricvalue_count = MetricValue.objects.filter(metric=metric).count()

        current_date = datetime.utcnow()

        # we saved one metric value
        self.assertEqual(metricvalue_count, 1)
        self.assertEqual(metricvalue.frequency, FREQUENCIES.MONTH)
        self.assertEqual(metricvalue.frequency_value.month, current_date.month)
        self.assertEqual(len(metricvalue.data.get("value")), 26)
        values = metricvalue.data.get("value")
        random_elmt = random.choice(values)

        self.assertTrue("bloc_ip" in random_elmt)
        self.assertTrue("cidr_ip" in random_elmt)
        self.assertTrue("asn_ip" in random_elmt)
        self.assertTrue("status_ip" in random_elmt)
        self.assertTrue("afrinic_created_at" in random_elmt)

    def test_gen_ipv6_data(self):
        metric = MetricFactory(metric_type=METRIC_TYPES.OBJECT, slug="gen_ipv6")
        sut = BjIpAsnDataCollector()

        sut.collect_data()
        sut.gen_ipv6(metric)

        metricvalue = MetricValue.objects.filter(metric=metric).first()
        metricvalue_count = MetricValue.objects.filter(metric=metric).count()

        current_date = datetime.utcnow()

        # we saved one metric value
        self.assertEqual(metricvalue_count, 1)
        self.assertEqual(metricvalue.frequency, FREQUENCIES.MONTH)
        self.assertEqual(metricvalue.frequency_value.month, current_date.month)
        self.assertEqual(len(metricvalue.data.get("value")), 11)
        values = metricvalue.data.get("value")
        random_elmt = random.choice(values)

        self.assertTrue("bloc_ip" in random_elmt)
        self.assertTrue("cidr_ip" in random_elmt)
        self.assertTrue("asn_ip" in random_elmt)
        self.assertTrue("status_ip" in random_elmt)
        self.assertTrue("afrinic_created_at" in random_elmt)

    def test_stat_asn_data(self):
        metric = MetricFactory(metric_type=METRIC_TYPES.OBJECT, slug="stat_asn")
        asn_data_metric = MetricFactory(
            metric_type=METRIC_TYPES.OBJECT, slug="asn_data"
        )
        sut = BjIpAsnDataCollector()

        self.get_mappings.return_value = {
            "asn_data": MetricDescription(slug="asn_data", filler="gen_asn"),
            "stat_asn": MetricDescription(slug="stat_asn", filler="stat_asn"),
        }

        sut.collect_data()
        sut.stat_asn(metric)

        # there were no previous asn_data to make the stat
        metricvalue_count = MetricValue.objects.filter(metric=metric).count()
        self.assertEqual(metricvalue_count, 0)

        # let's load asn_data
        sut.gen_asn(asn_data_metric)
        sut.stat_asn(metric)

        current_date = datetime.utcnow()
        metricvalue = MetricValue.objects.filter(metric=metric).first()
        metricvalue_count = MetricValue.objects.filter(metric=metric).count()

        # this metric based it's value on
        # we saved one metric value
        self.assertEqual(metricvalue_count, 1)
        self.assertEqual(metricvalue.frequency, FREQUENCIES.MONTH)
        self.assertEqual(metricvalue.frequency_value.month, current_date.month)
        self.assertEqual(len(metricvalue.data.get("value")), 1)
        self.assertEqual(metricvalue.data.get("value")[0].get("count"), 13)

        values = metricvalue.data.get("value")
        random_elmt = random.choice(values)

        self.assertTrue("count" in random_elmt)

    def test_stat_ipv4_data(self):
        metric = MetricFactory(metric_type=METRIC_TYPES.OBJECT, slug="stat_ipv4")
        ipv4_data_metric = MetricFactory(
            metric_type=METRIC_TYPES.OBJECT, slug="ipv4_data"
        )
        sut = BjIpAsnDataCollector()

        self.get_mappings.return_value = {}

        sut.collect_data()
        r = sut.stat_ipv4(metric)
        self.assertFalse(r)

        self.get_mappings.return_value = {
            "ipv4_data": MetricDescription(slug="ipv4_data", filler="gen_ipv4"),
            "stat_ipv4": MetricDescription(slug="stat_ipv4", filler="stat_ipv4"),
        }
        r = sut.stat_ipv4(metric)
        # there were no previous asn_data to make the stat
        self.assertFalse(r)

        metricvalue_count = MetricValue.objects.filter(metric=metric).count()
        self.assertEqual(metricvalue_count, 0)

        # let's load asn_data
        sut.gen_ipv4(ipv4_data_metric)
        sut.stat_ipv4(metric)

        current_date = datetime.utcnow()
        metricvalue = MetricValue.objects.filter(metric=metric).first()
        metricvalue_count = MetricValue.objects.filter(metric=metric).count()

        # this metric based it's value on
        # we saved one metric value
        self.assertEqual(metricvalue_count, 1)
        self.assertEqual(metricvalue.frequency, FREQUENCIES.MONTH)
        self.assertEqual(metricvalue.frequency_value.month, current_date.month)
        self.assertEqual(len(metricvalue.data.get("value")), 1)
        self.assertEqual(metricvalue.data.get("value")[0].get("ip_count"), 26)
        self.assertEqual(metricvalue.data.get("value")[0].get("allocated_count"), 23)
        self.assertEqual(metricvalue.data.get("value")[0].get("assigned_count"), 3)

    def test_stat_ipv6_data(self):
        metric = MetricFactory(metric_type=METRIC_TYPES.OBJECT, slug="stat_ipv6")
        ipv6_data_metric = MetricFactory(
            metric_type=METRIC_TYPES.OBJECT, slug="ipv6_data"
        )
        sut = BjIpAsnDataCollector()

        self.check_blacklist.return_value = []
        self.get_mappings.return_value = {}

        # we first test a case in which the metric from which the data will be collected doesn't not exist
        sut.collect_data()
        r = sut.stat_ipv6(metric)
        self.assertFalse(r)

        self.get_mappings.return_value = {
            "ipv6_data": MetricDescription(slug="ipv6_data", filler="gen_ipv4"),
            "stat_ipv6": MetricDescription(slug="stat_ipv6", filler="stat_ipv4"),
        }
        r = sut.stat_ipv6(metric)
        # there were no previous asn_data to make the stat
        self.assertFalse(r)

        metricvalue_count = MetricValue.objects.filter(metric=metric).count()
        self.assertEqual(metricvalue_count, 0)

        # let's load asn_data
        sut.gen_ipv6(ipv6_data_metric)
        r = sut.stat_ipv6(metric)
        self.assertTrue(r)

        current_date = datetime.utcnow()
        metricvalue = MetricValue.objects.filter(metric=metric).first()
        metricvalue_count = MetricValue.objects.filter(metric=metric).count()

        # this metric based it's value on
        # we saved one metric value
        self.assertEqual(metricvalue_count, 1)
        self.assertEqual(metricvalue.frequency, FREQUENCIES.MONTH)
        self.assertEqual(metricvalue.frequency_value.month, current_date.month)
        self.assertEqual(len(metricvalue.data.get("value")), 1)
        self.assertEqual(metricvalue.data.get("value")[0].get("ip_count"), 11)
        self.assertEqual(metricvalue.data.get("value")[0].get("allocated_count"), 8)
        self.assertEqual(metricvalue.data.get("value")[0].get("assigned_count"), 3)

    def test_ipv4_blacklist_data(self):
        metric = MetricFactory(
            metric_type=METRIC_TYPES.LIST_LABEL, slug="ipv4_blacklist"
        )
        sut = BjIpAsnDataCollector()

        self.check_blacklist.return_value = None

        sut.collect_data()

        self.get_mappings.return_value = {
            "ipv6_data": MetricDescription(slug="ipv6_data", filler="gen_ipv4"),
            "stat_ipv6": MetricDescription(slug="stat_ipv6", filler="stat_ipv4"),
            "ipv4_blacklist": MetricDescription(
                slug="ipv4_blacklist", filler="blacklisted_ip"
            ),
        }
        r = sut.blacklisted_ip(metric)
        self.assertFalse(r)

        metricvalue_count = MetricValue.objects.filter(metric=metric).count()
        self.assertEqual(metricvalue_count, 0)

        self.check_blacklist.return_value = ["1.2.3.4", "1.2.3.5"]
        sut.collect_data()

        r = sut.blacklisted_ip(metric)
        self.assertTrue(r)

        current_date = datetime.utcnow()
        metricvalue = MetricValue.objects.filter(metric=metric).first()
        metricvalue_count = MetricValue.objects.filter(metric=metric).count()

        # this metric based it's value on
        # we saved one metric value
        self.assertEqual(metricvalue_count, 1)
        self.assertEqual(metricvalue.frequency, FREQUENCIES.MONTH)
        self.assertEqual(metricvalue.frequency_value.month, current_date.month)
        self.assertEqual(len(metricvalue.data.get("value")), 2)

    def test_ipv4_blacklist_stat(self):
        metric = MetricFactory(
            metric_type=METRIC_TYPES.OBJECT, slug="ipv4_blacklist_stat"
        )
        sut = BjIpAsnDataCollector()

        self.get_mappings.return_value = {}

        sut.collect_data()

        self.get_mappings.return_value = {
            "ipv4_blacklist": MetricDescription(
                slug="ipv4_blacklist", filler="blacklisted_ip"
            ),
            "ipv4_blacklist_stat": MetricDescription(
                slug="ipv4_blacklist_stat", filler="ipv4_blacklist_stat"
            ),
        }
        r = sut.blacklisted_ip_stat(metric)
        self.assertFalse(r)

        metricvalue_count = MetricValue.objects.filter(metric=metric).count()
        self.assertEqual(metricvalue_count, 0)

        self.check_blacklist.return_value = ["1.2.3.4", "1.2.3.5", "2.3.4.5"]
        sut.collect_data()

        r = sut.blacklisted_ip_stat(metric)
        self.assertTrue(r)

        current_date = datetime.utcnow()
        metricvalue = MetricValue.objects.filter(metric=metric).first()
        metricvalue_count = MetricValue.objects.filter(metric=metric).count()

        # this metric based it's value on
        # we saved one metric value
        self.assertEqual(metricvalue_count, 1)
        self.assertEqual(metricvalue.frequency, FREQUENCIES.MONTH)
        self.assertEqual(metricvalue.frequency_value.month, current_date.month)
        self.assertEqual(len(metricvalue.data.get("value")), 1)
        self.assertEqual(metricvalue.data.get("value")[0].get("count"), 3)

    def test_routing_sec(self):
        metric = MetricFactory(metric_type=METRIC_TYPES.OBJECT, slug="routing_sec")
        sut = BjIpAsnDataCollector()

        self.get_mappings.return_value = {}

        sut.collect_data()

        self.get_mappings.return_value = {
            "routing_sec": MetricDescription(slug="routing_sec", filler="routing_sec"),
        }
        r = sut.routing_sec(metric)
        # there were no previous asn_data to make the stat
        self.assertFalse(r)

        metricvalue_count = MetricValue.objects.filter(metric=metric).count()
        self.assertEqual(metricvalue_count, 0)

        self.collect_routing_sec.return_value = [
            {
                "ip": "192.168.8.1",
                "cidr": "20",
                "num_asn": "Unknown",
                "ro": True,
                "rpki": True,
            },
            {
                "ip": "192.168.1.32",
                "cidr": "20",
                "num_asn": "Unknown",
                "ro": True,
                "rpki": False,
            },
            {
                "ip": "192.168.1.4",
                "cidr": "20",
                "num_asn": "Unknown",
                "ro": False,
                "rpki": False,
            },
        ]
        sut.collect_data()

        r = sut.routing_sec(metric)
        self.assertTrue(r)

        current_date = datetime.utcnow()
        metricvalue = MetricValue.objects.filter(metric=metric).first()
        metricvalue_count = MetricValue.objects.filter(metric=metric).count()

        # this metric based it's value on
        # we saved one metric value
        self.assertEqual(metricvalue_count, 1)
        self.assertEqual(metricvalue.frequency, FREQUENCIES.MONTH)
        self.assertEqual(metricvalue.frequency_value.month, current_date.month)
        self.assertEqual(len(metricvalue.data.get("value")), 3)

    def test_routing_sec_stat(self):
        metric = MetricFactory(metric_type=METRIC_TYPES.OBJECT, slug="routing_sec_stat")
        sut = BjIpAsnDataCollector()

        self.get_mappings.return_value = {}

        sut.collect_data()

        self.get_mappings.return_value = {
            "routing_sec_stat": MetricDescription(
                slug="routing_sec_stat", filler="stat_routing_sec"
            ),
        }
        r = sut.stat_routing_sec(metric)
        # there were no previous asn_data to make the stat
        self.assertFalse(r)

        metricvalue_count = MetricValue.objects.filter(metric=metric).count()
        self.assertEqual(metricvalue_count, 0)

        self.collect_routing_sec.return_value = [
            {
                "ip": "192.168.8.1",
                "cidr": "20",
                "num_asn": "Unknown",
                "ro": True,
                "rpki": True,
            },
            {
                "ip": "192.168.1.32",
                "cidr": "20",
                "num_asn": "Unknown",
                "ro": True,
                "rpki": False,
            },
            {
                "ip": "192.168.1.4",
                "cidr": "20",
                "num_asn": "Unknown",
                "ro": False,
                "rpki": False,
            },
        ]
        sut.collect_data()

        r = sut.stat_routing_sec(metric)
        self.assertTrue(r)

        current_date = datetime.utcnow()
        metricvalue = MetricValue.objects.filter(metric=metric).first()
        metricvalue_count = MetricValue.objects.filter(metric=metric).count()

        # this metric based it's value on
        # we saved one metric value
        self.assertEqual(metricvalue_count, 1)
        self.assertEqual(metricvalue.frequency, FREQUENCIES.MONTH)
        self.assertEqual(metricvalue.frequency_value.month, current_date.month)
        self.assertEqual(
            metricvalue.data.get("value")[0],
            {"ip_tested_count": 3, "true_ro_count": 2, "true_rpki_count": 1},
        )

    def test_masscan_ipv4_data(self):
        metric = MetricFactory(metric_type=METRIC_TYPES.OBJECT, slug="masscan_ipv4")

        sut = BjIpAsnDataCollector()

        self.get_mappings.return_value = {
            "masscan_ipv4": MetricDescription(
                slug="masscan_ipv4", filler="masscan_ipv4"
            )
        }
        r = sut.masscan_ipv4(metric)
        self.assertFalse(r)

        metricvalue_count = MetricValue.objects.filter(metric=metric).count()
        self.assertEqual(metricvalue_count, 0)

        with patch("metricapi.scripts.ip_asn.bj_ipasn.masscan.PortScanner.scan"), patch(
            "metricapi.scripts.ip_asn.bj_ipasn.masscan.PortScanner.scan_result",
            new_callable=PropertyMock,
            return_value=mass_scan_result,
        ):
            sut.collect_data()
            r = sut.masscan_ipv4(metric)

            self.assertTrue(r)
            current_date = datetime.utcnow()
            metricvalue = MetricValue.objects.filter(metric=metric).first()
            metricvalue_count = MetricValue.objects.filter(metric=metric).count()

            self.assertEqual(metricvalue_count, 1)
            self.assertEqual(metricvalue.frequency, FREQUENCIES.MONTH)
            self.assertEqual(metricvalue.frequency_value.month, current_date.month)
