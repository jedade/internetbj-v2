import ipaddress
import json
from collections import namedtuple
from datetime import datetime
from typing import List, Dict

import pandas as pd
import pydnsbl
import requests
from ipwhois import IPWhois

from metricapi.constants import FREQUENCIES

HTTP_TIMEOUT = 30
MetricDescription = namedtuple("MetricDescription", ["slug", "filler"])
KeyDateValueWithTimeout = namedtuple("KeyDateValueWithTimeout", ["date", "timeout"])


def get_asn_ripe(ip_addr: str):
    # Function that get asn from ip address using ripe atlas

    try:
        ripe_url = f"https://stat.ripe.net/data/network-info/data.json?sourceapp=afrinic-internship-research&resource={ip_addr}"
        get_request = requests.get(ripe_url, timeout=HTTP_TIMEOUT).content
        get_req = json.loads(get_request)
        if get_req["data"]["asns"]:
            result = get_req["data"]["asns"][0]
        else:
            result = "Unknown"
    except KeyError:
        result = "Unknown"
    return result


def get_asn_whois(ip_addr: str):
    # Function that get asn of ip address using whois

    try:
        # a = IPWhois(ip_addr).lookup_whois()
        a = IPWhois(address=ip_addr).lookup_whois()
        return a["asn"]
    except Exception:
        # fixme too broad exception
        return "Unknown"


def check_blacklist(ip_list: List[str]) -> List[str]:
    ip_checker = pydnsbl.DNSBLIpChecker()

    black_list = []

    for ip in ip_list:
        status = ip_checker.check(ip).blacklisted

        if status:
            black_list.append(ip)

    return black_list


def get_asn_net_name(num_asn: str):
    try:
        ripe_url = "https://stat.ripe.net/data/whois/data.json?sourceapp=afrinic-internship-research&resource=AS"
        get_request = requests.get(ripe_url + str(num_asn), timeout=HTTP_TIMEOUT).content
        get_req = json.loads(get_request)
        result = "Unknown"
        if get_req["data"]["records"]:
            result = get_req["data"]["records"][0][2]["value"]
        else:
            result = "Unknown"
    except KeyError:
        result = "Unknown"
    return result


def get_prefix(ip, iprange):
    # Get the Prefix from the Number of IP

    try:
        startip = ipaddress.IPv4Address(str(ip))
        endip = startip + int(iprange) - 1  # AFRINIC donne un NOMBRE d'adresses, la dernière est incluse
        iprange = [
            ipaddr for ipaddr in ipaddress.summarize_address_range(startip, endip)
        ]
        prefixe = iprange[0].prefixlen
    except Exception as e:
        print(e)
        prefixe = "Unknown"
    return prefixe


def gen_data_objects(data):
    # Get Raw data in separate data frames
    asn_init = data[(data["Type"] == "asn")][["Start", "Date", "Status"]]
    ipv4 = data[(data["Type"] == "ipv4")][["Start", "Value", "Date", "Status"]]
    ipv6 = data[(data["Type"] == "ipv6")][["Start", "Value", "Date", "Status"]]

    # Get ASN for all the IPs and concatenate them in a list
    ipv4["asn"] = ipv4["Start"].apply(lambda x: get_asn_ripe(str(x)))
    ipv6["asn"] = ipv6["Start"].apply(lambda x: get_asn_ripe(str(x)))
    ipv4["Value"] = ipv4[["Start", "Value"]].apply(
        lambda x: get_prefix(x.Start, x.Value), axis=1
    )
    # Create and update the ASN Owner Dictionary
    asn_dict = dict()
    for asn in asn_init["Start"]:
        asn_dict.update({str(asn): get_asn_net_name(str(asn))})
    asn_init["Owner"] = asn_init["Start"].apply(lambda x: asn_dict.get(str(x)))

    # Final Dataframe
    ipall = pd.concat([ipv4, ipv6], ignore_index=True)
    ipall_details = pd.merge(
        ipall, asn_init, left_on="asn", right_on="Start", how="left"
    )
    # « left » : un bloc annoncé par un ASN étranger est gardé, un ASN sans bloc n'ajoute pas de ligne vide
    ipall_details.columns = [
        "ipaddr",
        "cidr",
        "ip_date",
        "ip_status",
        "asn",
        "asn_num",
        "asn_date",
        "asn_status",
        "Owner",
    ]
    # ASN qui annonce réellement le bloc, même s'il n'est pas béninois (sinon RPKI toujours « faux »)
    ipall_details["asn_num"] = ipall_details["asn_num"].fillna(ipall_details["asn"])
    ip_all_detail_df = ipall_details[
        [
            "ipaddr",
            "cidr",
            "ip_date",
            "ip_status",
            "asn_num",
            "asn_date",
            "asn_status",
            "Owner",
        ]
    ].fillna("Unknown")
    return asn_dict, ipv4, ipv6, ip_all_detail_df


def check_ro(ip_addr: str):
    """Le préfixe est-il annoncé sur Internet (au moins une origine visible par RIPEstat) ?"""
    ripe_url = f"https://stat.ripe.net/data/routing-status/data.json?resource={ip_addr}"
    get_request = requests.get(ripe_url, timeout=HTTP_TIMEOUT).content
    get_req = json.loads(get_request)
    if get_req.get("data", {}).get("origins", None):
        ro_status = True
    else:
        ro_status = False

    return ro_status


def check_rpki(asn: int, ip_addr: str):
    ripe_url = f"https://stat.ripe.net/data/rpki-validation/data.json?resource={asn}&prefix={ip_addr}"
    get_request = requests.get(ripe_url, timeout=HTTP_TIMEOUT).content
    get_req = json.loads(get_request)
    # « validating_roas » est aussi rempli quand le statut est invalide : seul le statut fait foi
    return get_req.get("data", {}).get("status") == "valid"


def collect_routing_sec(all_ip_df) -> List[Dict[str, str]]:
    metric_data = []
    for index, row in all_ip_df.iterrows():
        ip = "{}/{}".format(row["ipaddr"], row["cidr"])
        num_asn = row["asn_num"]

        ro_result = check_ro(ip)
        rpki_result = check_rpki(num_asn, ip)

        metric_data.append(
            {
                "ip": row["ipaddr"],
                "cidr": row["cidr"],
                "num_asn": row["asn_num"],
                "ro": ro_result,
                "rpki": rpki_result,
            }
        )
    return metric_data


def get_frequency_cache_data(freq, when=None) -> KeyDateValueWithTimeout:
    if freq != FREQUENCIES.MONTH:
        return None
    return KeyDateValueWithTimeout((when or datetime.now()).strftime("%Y-%m"), 2 * 31 * 24 * 60 * 60)  # 2 mois


def get_cache_key(slug, script_cache_name, frequency, current_freq_values) -> str:
    return f"{script_cache_name}-{slug}-{frequency}-{current_freq_values.date}"
