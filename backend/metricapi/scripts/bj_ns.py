from collections import OrderedDict
from typing import List, Dict

import dns.resolver
from dns.exception import DNSException

from metricapi.constants import FREQUENCIES
from metricapi.models import MetricValue
from metricapi.scripts import logger
from metricapi.scripts.base import DataCollectionScriptBase, MetricDescription


def domain_ns_retrieval() -> List[str]:
    """function to extract list of NS for nic.bj"""
    try:
        res = [str(ns) for ns in dns.resolver.resolve("nic.bj" + ".", "NS")]
        return res

    except DNSException as e:
        logger.error("Not able to resole nic.bj")
        raise e


def check_ipv6(ns):
    ans = True

    try:
        dns.resolver.resolve(ns, "AAAA")
        return ans

    except (dns.resolver.NoAnswer, dns.resolver.NXDOMAIN):
        return False
    # délai dépassé, serveur en panne : l'erreur remonte, la collecte sera retentée (pas de faux « non »)


class BjSNCollector(DataCollectionScriptBase):
    def get_script_frequency(self) -> str:
        return FREQUENCIES.MONTH

    def get_mappings(self) -> Dict[str, MetricDescription]:
        elmts = [
            ["bj_ns_stat", MetricDescription(slug="bj_ns_stat", filler="bj_ns_stat")],
        ]

        return OrderedDict(elmts)

    def bj_ns_stat(self, metric) -> bool:
        """Save the ns into the database"""
        save_date = self.context.get("save_date", None)

        ns_list = self.context.get("ns")

        metric_value_data = []

        for ns in ns_list:
            ipv6_support = check_ipv6(ns)
            metric_value_data.append({"ns": ns, "ipv6": ipv6_support})

        MetricValue.objects.create(
            metric=metric,
            frequency=FREQUENCIES.MONTH,
            frequency_value=save_date,
            data={"value": metric_value_data},
        )

        return True

    def collect_data(self, *args, **kwargs):
        ns_domains = domain_ns_retrieval()
        save_date = self.get_script_save_date(kwargs.get("save_date"))
        self.context = {
            "ns": ns_domains,
            "save_date": save_date,
        }

        logger.debug("Collected .bj sn data")
