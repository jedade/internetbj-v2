import datetime
import ipaddress
from collections import OrderedDict
from typing import Dict

import masscan
import pandas as pd

from metricapi.constants import FREQUENCIES
from metricapi.models import MetricValue
from metricapi.scripts import logger
from metricapi.scripts.base import DataCollectionScriptBase, MetricDescription
from metricapi.scripts.utils import (
    gen_data_objects,
    check_blacklist,
    collect_routing_sec,
)
from django.core.cache import cache


class BjIpAsnDataCollector(DataCollectionScriptBase):
    def get_script_frequency(self):
        return FREQUENCIES.MONTH

    def get_mappings(self) -> Dict[str, MetricDescription]:
        # the order of the list is important if a filler needs data saved by another filler

        elmts = [
            ["ip_asn", MetricDescription(slug="ip_asn", filler="save_ip_all")],
            [
                "ipv4_count",
                MetricDescription(slug="ipv4_count", filler="save_ipv4_number"),
            ],
            [
                "ipv6_count",
                MetricDescription(slug="ipv6_count", filler="save_ipv6_number"),
            ],
            ["asn_data", MetricDescription(slug="asn_data", filler="gen_asn")],
            ["ipv4_data", MetricDescription(slug="ipv4_data", filler="gen_ipv4")],
            ["ipv6_data", MetricDescription(slug="ipv6_data", filler="gen_ipv6")],
            ["stat_asn", MetricDescription(slug="stat_asn", filler="stat_asn")],
            ["stat_ipv4", MetricDescription(slug="stat_ipv4", filler="stat_ipv4")],
            ["stat_ipv6", MetricDescription(slug="stat_ipv6", filler="stat_ipv6")],
            [
                "ipv4_blacklist",
                MetricDescription(slug="ipv4_blacklist", filler="blacklisted_ip"),
            ],
            [
                "ipv4_blacklist_stat",
                MetricDescription(
                    slug="ipv4_blacklist_stat", filler="blacklisted_ip_stat"
                ),
            ],
            [
                "routing_sec",
                MetricDescription(slug="routing_sec", filler="routing_sec"),
            ],
            [
                "stat_routing_sec",
                MetricDescription(slug="routing_sec_stat", filler="stat_routing_sec"),
            ],
            [
                "masscan_results",
                MetricDescription(slug="masscan_results", filler="masscan_results"),
            ],
            [
                "masscan_ipv4",
                MetricDescription(slug="open_ports", filler="masscan_ipv4"),
            ],
        ]
        return OrderedDict(elmts)

    @staticmethod
    def get_data(url):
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
            url,
            delimiter="|",
            comment="#",
            names=headers,
            dtype=str,
            keep_default_na=False,
            na_values=[""],
            encoding="utf-8",
        )[4:]
        bj_data = csv_df[(csv_df["Country Code"] == "BJ")]
        return bj_data

    def save_ip_all(self, metric) -> bool:
        """save ipall_detail_df in database"""

        save_date = self.context.get("save_date", None)
        ip_all_detail_df = self.context.get("ip_all_detail_df", None)

        ip_all_detail_df["save_date"] = save_date

        metric_value_data = []

        for index, row in ip_all_detail_df.iterrows():
            data = {
                "ipaddr": row["ipaddr"],
                "cidr": row["cidr"],
                "ip_date": row["ip_date"],
                "ip_status": row["ip_status"],
                "asn_num": row["asn_num"],
                "asn_date": row["asn_date"],
                "asn_status": row["asn_status"],
                "owner": row["Owner"],
            }

            metric_value_data.append(data)

        # todo, find the frequency to use here
        MetricValue.objects.create(
            metric=metric,
            frequency=FREQUENCIES.MONTH,
            frequency_value=save_date,
            data={"value": metric_value_data},
        )

        return True

    # generate asn data
    def gen_asn(self, metric):
        asn_dict = self.context.get("asn_dict")
        save_date = self.context.get("save_date")
        bj_data = self.context.get("bj_data")

        asn = bj_data[(bj_data["Type"] == "asn")][["Start", "Date", "Status"]]
        asn["save_date"] = save_date

        metric_value_data = []
        # insert data in db
        for index, row in asn.iterrows():
            data = {
                "num_asn": row["Start"],
                "asn_owner": asn_dict.get(row["Start"]),
                "asn_status": row["Status"],
                "afrinic_created_at": row["Date"],
            }
            metric_value_data.append(data)

        MetricValue.objects.create(
            metric=metric,
            frequency=FREQUENCIES.MONTH,
            frequency_value=save_date,
            data={"value": metric_value_data},
        )

        return True

    # generate ipv4 data
    def gen_ipv4(self, metric):
        ipv4df = self.context.get("ipv4df")
        save_date = self.context.get("save_date", None)
        metric_value_data = []
        # insert data in db
        for index, row in ipv4df.iterrows():
            data = {
                "bloc_ip": row["Start"],
                "cidr_ip": row["Value"],
                "status_ip": row["Status"],
                "afrinic_created_at": row["Date"],
                "asn_ip": row["asn"],
            }
            metric_value_data.append(data)

        MetricValue.objects.create(
            metric=metric,
            frequency=FREQUENCIES.MONTH,
            frequency_value=save_date,
            data={"value": metric_value_data},
        )

        return True

    def masscan_results(self, metric) -> bool:
        ipv4df = self.context.get("ipv4df")
        save_date = self.context.get("save_date", None)
        if ipv4df is None:
            logger.error("Unable to run masscan")
            return False

        scan_results = []
        for index, row in ipv4df.iterrows():
            ip_v4 = f"{row['Start']}/{row['Value']}"
            scan_result = self.get_mass_scan_for_ip(ip_v4)
            if scan_result:
                scan_results.append(scan_result)

        MetricValue.objects.create(
            metric=metric,
            frequency=FREQUENCIES.MONTH,
            frequency_value=save_date,
            data={"value": scan_results},
        )
        return True

    def get_mass_scan_for_ip(self, ip_addr):
        """
        because this script take time to complete, we need to save the result by parts into redis
        """

        # l'adresse vient d'un fichier externe et part dans une ligne de commande : format vérifié strictement
        ip_addr = str(ipaddress.ip_network(ip_addr, strict=False))
        mas = masscan.PortScanner()
        save_date = self.context.get("save_date", None)

        ip_key = f"{ip_addr}-month-{save_date:%Y-%m}"
        scan_result = cache.get(ip_key)

        if not scan_result:
            try:
                mas.scan(ip_addr, ports="0-65535", arguments="--max-rate 1000")
                scan_result = mas.scan_result.get("scan", {})
                ip_key_timeout = 2 * 7 * 24 * 60 * 60  # 2 weeks
                cache.set(ip_key, scan_result, ip_key_timeout)
            except (masscan.PortScannerError, AssertionError, Exception) as e:
                logger.exception(e)
                return None

        return scan_result

    def masscan_ipv4(self, metric) -> bool:
        ipv4df = self.context.get("ipv4df")
        save_date = self.context.get("save_date", None)
        if ipv4df is None:
            logger.error("Unable to run masscan")
            return False

        open_port_mapping = []

        for index, row in ipv4df.iterrows():
            ip_v4 = f"{row['Start']}/{row['Value']}"
            scan_result = self.get_mass_scan_for_ip(ip_v4)

            if scan_result is None:
                continue

            # let's cover the results to find out the open ports
            for ip, ip_result in scan_result.items():
                open_port_list = []
                for protocol, protocol_value in ip_result.items():
                    for port, port_value in protocol_value.items():
                        if port_value.get("state") == "open":
                            v = f"{protocol}/{port}"
                            if v not in open_port_list:
                                open_port_list.append(v)

                open_port_mapping.append({"ip": ip, "ports": open_port_list})

        MetricValue.objects.create(
            metric=metric,
            frequency=FREQUENCIES.MONTH,
            frequency_value=save_date,
            data={"value": open_port_mapping},
        )
        return True

    # generate ipv6 data
    def gen_ipv6(self, metric):

        ipv6df = self.context["ipv6df"]
        save_date = self.context.get("save_date", None)
        metric_value_data = []

        # insert data in db
        for index, row in ipv6df.iterrows():
            data = {
                "bloc_ip": row["Start"],
                "cidr_ip": row["Value"],
                "status_ip": row["Status"],
                "afrinic_created_at": row["Date"],
                "asn_ip": row["asn"],
            }

            metric_value_data.append(data)

        MetricValue.objects.create(
            metric=metric,
            frequency=FREQUENCIES.MONTH,
            frequency_value=save_date,
            data={"value": metric_value_data},
        )

        return True

    def stat_asn(self, metric):
        """
        We save the stat of asn
        asn stat is currently the count of asn on a specific period and is computed from  "asn_data" metric
        """

        save_date = self.context.get("save_date", None)
        asn_data_mapping = self.get_mappings().get("asn_data", None)

        if asn_data_mapping is None:
            logger.error(
                "Unable to save stats of asn: asn_data metric mapping not found"
            )
            return False

        asn_data_metric_value = MetricValue.objects.filter(
            frequency_value=save_date, metric__slug=asn_data_mapping.slug
        ).first()

        if asn_data_metric_value is None:
            logger.error("Stat asn failure: asn data metric value not found")
            return False

        total_asn = len(asn_data_metric_value.data.get("value", []))

        # this metricValue is king of unique, as it will contain only one value (in data attribute)
        # for the whole frequency
        MetricValue.objects.create(
            metric=metric,
            frequency=FREQUENCIES.MONTH,
            frequency_value=save_date,
            data={"value": [{"count": total_asn}]},
        )

        return True

    # Function that get ipv4 statistique
    def stat_ipv4(self, metric) -> bool:

        save_date = self.context.get("save_date", None)

        ipv4_data_mapping = self.get_mappings().get("ipv4_data", None)

        if ipv4_data_mapping is None:
            logger.error("Stat Ipv4 failure: ipv4_data mapping not found")
            return False

        bloc_ipv4 = MetricValue.objects.filter(
            metric__slug=ipv4_data_mapping.slug, frequency_value=save_date
        ).first()

        if bloc_ipv4 is None:
            logger.error("Stat Ipv4 failure: ipv4 data metric value not found")
            return False

        ipv4_values = bloc_ipv4.data.get("value", [])

        bloc_ipv4_count = len(ipv4_values)

        allocated_values = list(
            filter(lambda x: x.get("status_ip", None) == "allocated", ipv4_values)
        )
        allocated_count = len(allocated_values)

        assigned_values = list(
            filter(lambda x: x.get("status_ip", None) == "assigned", ipv4_values)
        )
        assigned_count = len(assigned_values)

        MetricValue.objects.create(
            metric=metric,
            frequency=FREQUENCIES.MONTH,
            frequency_value=save_date,
            data={
                "value": [
                    {
                        "allocated_count": allocated_count,
                        "assigned_count": assigned_count,
                        "ip_count": bloc_ipv4_count,
                    }
                ]
            },
        )

        return True

    # Function that get ipv6 statistique
    def stat_ipv6(self, metric) -> bool:
        save_date = self.context.get("save_date", None)

        ipv6_data_mapping = self.get_mappings().get("ipv6_data", None)
        if ipv6_data_mapping is None:
            logger.error("Stat Ipv6 failure: ipv6_data mapping not found")
            return False

        bloc_ipv6 = MetricValue.objects.filter(
            metric__slug=ipv6_data_mapping.slug, frequency_value=save_date
        ).first()

        if bloc_ipv6 is None:
            logger.error("Stat Ipv6 failure: ipv6 data metric value not found")
            return False

        ipv6_values = bloc_ipv6.data.get("value", [])

        bloc_ipv6_count = len(ipv6_values)

        allocated_values = list(
            filter(lambda x: x.get("status_ip", None) == "allocated", ipv6_values)
        )
        allocated_count = len(allocated_values)

        assigned_values = list(
            filter(lambda x: x.get("status_ip", None) == "assigned", ipv6_values)
        )
        assigned_count = len(assigned_values)

        MetricValue.objects.create(
            metric=metric,
            frequency=FREQUENCIES.MONTH,
            frequency_value=save_date,
            data={
                "value": [
                    {
                        "allocated_count": allocated_count,
                        "assigned_count": assigned_count,
                        "ip_count": bloc_ipv6_count,
                    }
                ]
            },
        )

        return True

    def ipv4_number(self):
        bj_data = self.context.get("bj_data")
        ip = bj_data[(bj_data["Type"] == "ipv4")][["Value"]]
        host = []
        for index, row in ip.iterrows():
            host.append(int(row["Value"]))
        return sum(host)

    def ipv6_number(self):
        bj_data = self.context.get("bj_data")
        ip = bj_data[(bj_data["Type"] == "ipv6")]
        host = []
        for index, row in ip.iterrows():
            a = "{}/{}".format(row["Start"], row["Value"])
            net = ipaddress.ip_network(a)
            host.append(net.num_addresses)
        return sum(host)

    def blacklisted_ip(self, metric) -> bool:

        save_date = self.context.get("save_date")

        black_list = self.context.get("ipv4_blacklist")

        if not black_list:
            logger.error("The black list was not in the context, unable to save it")
            return False

        MetricValue.objects.create(
            metric=metric,
            frequency=FREQUENCIES.MONTH,
            frequency_value=save_date,
            data={"value": black_list},
        )
        return True

    def blacklisted_ip_stat(self, metric) -> bool:
        black_list = self.context.get("ipv4_blacklist")
        save_date = self.context.get("save_date")

        if not black_list:
            logger.error(
                "The black list was not in the context, unable to save it's stat"
            )
            return False

        stat = {"count": len(black_list)}
        MetricValue.objects.create(
            metric=metric,
            frequency=FREQUENCIES.MONTH,
            frequency_value=save_date,
            data={"value": [stat]},
        )

        return True

    def routing_sec(self, metric) -> bool:

        save_date = self.context.get("save_date", None)
        routing_sec = self.context.get("routing_sec", None)

        if not routing_sec:
            logger.error("Routing sec unable to find in context")
            return False

        MetricValue.objects.create(
            metric=metric,
            frequency=FREQUENCIES.MONTH,
            frequency_value=save_date,
            data={"value": routing_sec},
        )
        return True

    def stat_routing_sec(self, metric) -> bool:
        save_date = self.context.get("save_date", None)
        routing_sec = self.context.get("routing_sec", None)

        if not routing_sec:
            logger.error("Routing sec stat unable to find in context")
            return False

        nbre_of_ro = sum([elmt.get("ro", False) for elmt in routing_sec])
        nbre_of_rpki = sum([elmt.get("rpki", False) for elmt in routing_sec])
        nbre_prefixe_ip_tested = len(routing_sec)

        metric_data = [
            {
                "ip_tested_count": nbre_prefixe_ip_tested,
                "true_ro_count": nbre_of_ro,
                "true_rpki_count": nbre_of_rpki,
            }
        ]

        MetricValue.objects.create(
            metric=metric,
            frequency=FREQUENCIES.MONTH,
            frequency_value=save_date,
            data={"value": metric_data},
        )
        return True

    def save_ipv4_number(self, metric) -> bool:

        save_date = self.context.get("save_date")
        nbre_ipv4 = self.ipv4_number()

        data = {"value": nbre_ipv4}

        # insert data in db
        MetricValue.objects.create(
            metric=metric,
            frequency=FREQUENCIES.MONTH,
            frequency_value=save_date,
            data=data,
        )
        return True

    def save_ipv6_number(self, metric):

        nbre_ipv6 = self.ipv6_number()
        save_date = self.context.get("save_date")
        data = {"value": nbre_ipv6}

        # insert data in db
        MetricValue.objects.create(
            metric=metric,
            frequency=FREQUENCIES.MONTH,
            frequency_value=save_date,
            data=data,
        )
        return True

    def collect_data(self, *args, **kwargs):
        url = "https://ftp.afrinic.net/pub/stats/afrinic/delegated-afrinic-extended-latest"

        save_date = self.get_script_save_date(kwargs.get("save_date"))

        bj_data = self.get_data(url)
        asn_dict, ipv4df, ipv6df, ipall_detail_df = gen_data_objects(bj_data)

        ip_list = ipv4df["Start"].values.tolist()
        black_list = check_blacklist(ip_list)

        routing_sec = collect_routing_sec(ipall_detail_df)

        self.context = {
            "ip_all_detail_df": ipall_detail_df,
            "bj_data": bj_data,
            "asn_dict": asn_dict,
            "save_date": save_date,
            "ipv4df": ipv4df,
            "ipv6df": ipv6df,
            "ipv4_blacklist": black_list,
            "routing_sec": routing_sec,
        }

        logger.debug("Collected ip asn data")
