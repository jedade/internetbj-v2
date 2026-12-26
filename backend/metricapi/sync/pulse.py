"""ISOC Pulse : rapport pays Bénin (page publique), Internet Resilience Index (CSV) et coupures (CSV).

Aucune clé d'API n'est nécessaire. La page étant du HTML, chaque extraction est indépendante :
si le site change de mise en page, l'extraction concernée est signalée comme problème dans le
journal d'import et les autres continuent.
"""
import csv
import html as htmllib
import io
import json
import re

NAME = "pulse"
COUNTRY, COUNTRY_NAME = "BJ", "Benin"
REPORT_URL = "https://pulse.internetsociety.org/en/reports/BJ/"
IRI_URL = "https://pulse.internetsociety.org/resilience/download/"
SOURCE = "ISOC Pulse – rapport pays Bénin (mise à jour automatique)"
SOURCE_IRI = "ISOC Pulse – Internet Resilience Index, CSV (mise à jour automatique)"

T_ACCES, T_QOS, T_INFRA, T_RES, T_CYB, T_PRIX, T_NOM = (
    "Accès et usage", "Qualité de service et débits", "Infrastructures et interconnexion",
    "Résilience, routage et DNS", "Cybersécurité", "Prix et accessibilité", "Nommage .bj",
)

# Colonnes du CSV IRI → libellés français (identiques à ceux du classeur de référence)
IRI_LABELS = {
    "index": "Indice global", "p_infrastructure": "Infrastructure", "p_performance": "Performance",
    "p_security": "Sécurité", "p_market_readiness": "Maturité du marché",
    "d_mobile_connectivity": "Connectivité mobile", "i_network_coverage": "Couverture réseau",
    "i_spectrum_allocation": "Spectre attribué", "d_enabling_infrastructure": "Infrastructures de base",
    "i_datacenters": "Couverture en centres de données", "i_number_of_ixps": "Couverture IXP",
    "d_fixed_networks": "Réseaux fixes", "i_fixed_download": "Débit descendant fixe",
    "i_fixed_jitter": "Régularité fixe (gigue)", "i_fixed_latency": "Réactivité fixe (latence)",
    "i_fixed_upload": "Débit montant fixe", "d_mobile_networks": "Réseaux mobiles",
    "i_mobile_download": "Débit descendant mobile", "i_mobile_jitter": "Régularité mobile",
    "i_mobile_latency": "Réactivité mobile", "i_mobile_upload": "Débit montant mobile",
    "d_dns_ecosystem": "Sécurité DNS", "i_dnssec": "Adoption DNSSEC (ccTLD)", "i_dnssec_validation": "Validation DNSSEC",
    "d_enabling_technologies": "Technologies habilitantes", "i_https": "Adoption HTTPS", "i_ipv6": "Adoption IPv6",
    "d_routing_hygiene": "Hygiène du routage", "i_manrs": "Score MANRS", "i_upstream_redundancy": "Connexions amont",
    "d_security_threat": "Menaces", "i_ddos_potential": "Protection DDoS",
    "i_global_cybersecurity_index": "Indice mondial de cybersécurité", "i_secure_internet_servers": "Serveurs sécurisés",
    "d_market_structure": "Structure du marché", "i_affordability": "Accessibilité financière",
    "i_as_hegemony": "Diversité des fournisseurs amont", "i_market_concentration": "Concurrence",
    "d_traffic_localization": "Localisation du trafic", "i_domain_count": "Nombre de domaines",
    "i_egdi": "E-gouvernement (EGDI)", "i_peering_efficiency": "Efficacité du peering",
}


def fetch():
    from metricapi.sync import http_get

    return {"report": http_get(REPORT_URL).text, "iri": http_get(IRI_URL).text}


def page_text(raw_html):
    h = re.sub(r"<script[\s\S]*?</script>|<style[\s\S]*?</style>", " ", raw_html)
    h = htmllib.unescape(re.sub(r"<[^>]+>", " ", h))
    return re.sub(r"\s+", " ", h)


def datasets(raw_html):
    """Liste (position, enregistrements) des jeux de données Vega intégrés à la page."""
    out = []
    for m in re.finditer(r'"datasets":\s*\{\s*"[^"]+":\s*(\[[\s\S]*?\])\s*\}', raw_html):
        try:
            out.append((m.start(), json.loads(m.group(1))))
        except ValueError:
            continue
    return out


def _f(s):
    return float(s.replace(",", ""))


def text_rows(text, today):
    from metricapi.sync import row

    y = str(today.year)
    specs = [
        # (motif, [(groupe valeur, code, libellé, unité, thème, groupe année ou None)])
        (r"Average download speed .*? ([\d.,]+) Mbps Broadband ([\d.,]+) Mbps Mobile (20\d\d)",
         [(1, "pulse_dl_fixe", "Débit descendant moyen – Internet fixe", "Mbit/s", T_QOS, 3),
          (2, "pulse_dl_mobile", "Débit descendant moyen – Internet mobile", "Mbit/s", T_QOS, 3)]),
        (r"([\d.]+)% has access to at least one device with 4G mobile Internet ([\d.]+)% has access to at least one device with 5G mobile Internet (20\d\d)",
         [(1, "pulse_cov4g", "Population couverte par la 4G", "%", T_ACCES, 3),
          (2, "pulse_cov5g", "Population couverte par la 5G", "%", T_ACCES, 3)]),
        (r"([\d,]+) active networks (20\d\d)",
         [(1, "pulse_networks", "Réseaux actifs (ASN visibles)", "réseaux", T_INFRA, 2)]),
        (r"([\d.]+)% of [\d,]+ active local networks are reachable via an IXP",
         [(1, "pulse_ixp_reach", "Réseaux locaux joignables via un point d'échange (IXP)", "%", T_INFRA, None)]),
        (r"([\d.]+)% of the top 1000 websites in \w+ can be accessed through an in-country server or cache [\d.]+% Africa average (20\d\d)",
         [(1, "pulse_local_content", "Contenu servi localement (top 1 000 sites)", "%", T_INFRA, 2)]),
        (r"([\d.]+)% of IPv4 prefixes protected ([\d.]+)% of IPv6 prefixes protected (20\d\d)",
         [(1, "pulse_roa_v4", "Préfixes IPv4 protégés par une ROA (RPKI)", "%", T_RES, 3),
          (2, "pulse_roa_v6", "Préfixes IPv6 protégés par une ROA (RPKI)", "%", T_RES, 3)]),
        (r"([\d.]+)% of networks are using ROV",
         [(1, "pulse_rov", "Réseaux appliquant la validation d'origine (ROV)", "%", T_RES, None)]),
        (r"([\d.]+)% of DNS queries are protected by DNSSEC",
         [(1, "pulse_dnssec_val", "Requêtes DNS validées DNSSEC", "%", T_RES, None)]),
        (r"security preparedness score of ([\d.]+) on the (20\d\d) Global Cybersecurity Index",
         [(1, "gci_score", "Indice mondial de cybersécurité (GCI, UIT)", "score /100", T_CYB, 2)]),
        (r"Number of Internet shutdowns in the last 12 months (\d+)",
         [(1, "shutdowns_12m", "Coupures d'Internet sur les 12 derniers mois", "coupures", T_RES, None)]),
        (r"([\d,]+) domains registered using \.bj.*? (20\d\d)",
         [(1, "bj_dt", "Domaines .bj (DomainTools, via Pulse)", "noms de domaine", T_NOM, 2)]),
    ]
    # Extractions facultatives : la phrase « Highlights » qui porte le score GCI précis (91,54) n'est
    # pas affichée à chaque chargement ; la section Sécurité ne donne que l'arrondi. Si elle manque,
    # on laisse la valeur en base telle quelle (pas d'alternance 92 / 91,54).
    optional = {"gci_score"}
    rows, problems = [], []
    for pattern, outputs in specs:
        m = re.search(pattern, text)
        if not m:
            if outputs[0][1] not in optional:
                problems.append(f"Pulse : extraction impossible ({outputs[0][1]}) — la page a peut-être changé")
            continue
        for g, code, label, unit, theme, gy in outputs:
            rows.append(row(theme, code, label, unit, m.group(gy) if gy else y, _f(m.group(g)), SOURCE))
    return rows, problems


def dataset_rows(raw_html):
    from metricapi.sync import row

    rows, problems = [], []
    ds = datasets(raw_html)
    # Adoption d'IPv6 : enregistrements { date, _series: value | regional_value_weighted, _value }
    ipv6 = next((d for _, d in ds if d and "date" in d[0] and any(r.get("_series") == "regional_value_weighted" for r in d)), None)
    if ipv6:
        dec = {}
        for r in ipv6:
            if r.get("_series") == "value" and r.get("_value") is not None:
                month = r["date"][:7]
                rows.append(row(T_RES, "pulse_ipv6_mois", "Adoption d'IPv6 (mensuel)", "%", month, round(r["_value"], 2), SOURCE))
                if month.endswith("-12"):
                    dec[month[:4]] = round(r["_value"], 2)
        for year, v in dec.items():
            rows.append(row(T_RES, "pulse_ipv6", "Adoption d'IPv6 (utilisateurs, décembre)", "%", year, v, SOURCE))
    else:
        problems.append("Pulse : série IPv6 introuvable")
    # Membres de l'IXP : { month, _series: total_members, _value } → dernière valeur de chaque année
    ixp = next((d for _, d in ds if d and any(r.get("_series") == "total_members" for r in d)), None)
    if ixp:
        last = {}
        for r in sorted(ixp, key=lambda r: r.get("month", "")):
            if r.get("_value") is not None and r.get("month"):
                last[r["month"][:4]] = int(r["_value"])
        for year, v in last.items():
            rows.append(row(T_INFRA, "ixp_members", "Membres de BENIN-IX (décembre)", "membres", year, v, SOURCE))
    else:
        problems.append("Pulse : série des membres IXP introuvable")
    # Coût : premier jeu « year » situé après le titre « Average Internet cost »
    pos = raw_html.find("Average Internet cost")
    cost = next((d for p, d in ds if p > pos >= 0 and d and "year" in d[0]), None)
    if cost:
        for r in cost:
            if r.get("_value") is not None:
                rows.append(row(T_PRIX, "pulse_cost", "Coût de l'Internet en % du revenu moyen", "%",
                                r["year"][:4], round(r["_value"] * 100, 2), SOURCE))
    else:
        problems.append("Pulse : série du coût de l'Internet introuvable")
    return rows, problems


def iri_rows(csv_text, country=COUNTRY):
    from metricapi.sync import row

    reader = csv.DictReader(io.StringIO(csv_text))
    rec = next((r for r in reader if r.get("country") == country), None)
    if not rec:
        return [], [f"Pulse : pays {country} absent du CSV de l'indice de résilience"]
    period = f"{rec['year']}-T{rec['quarter']}"
    rows = []
    for col, label in IRI_LABELS.items():
        if rec.get(col) not in (None, ""):
            rows.append(row(T_RES, "iri", f"Indice de résilience de l'Internet (IRI) – {label}", "score /100", period,
                            round(float(rec[col]) * 100), SOURCE_IRI, dimension=label))
    if rec.get("i_manrs") not in (None, ""):
        rows.append(row(T_RES, "pulse_manrs", "Score MANRS du Bénin", "score /100", period, round(float(rec["i_manrs"]) * 100), SOURCE_IRI))
    return rows, []


def build_rows(payload, today):
    rows, problems = [], []
    for part in (text_rows(page_text(payload["report"]), today), dataset_rows(payload["report"]), iri_rows(payload["iri"])):
        rows += part[0]
        problems += part[1]
    return rows, problems


def collect(today):
    return build_rows(fetch(), today)
