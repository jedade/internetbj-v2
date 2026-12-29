"""Ressources Internet (ASN, IPv4, IPv6) attribuées au Bénin, d'après le fichier « delegated » d'AFRINIC."""
NAME = "afrinic"
URL = "https://ftp.afrinic.net/pub/stats/afrinic/delegated-afrinic-extended-latest"
THEME = "Infrastructures et interconnexion"
SOURCE = "AFRINIC – fichier delegated-afrinic-extended-latest (mise à jour automatique)"
COUNTRY = "BJ"


def fetch():
    from metricapi.sync import http_get

    return http_get(URL).text


def parse(text, country=COUNTRY):
    out = []
    for line in text.splitlines():
        p = line.split("|")
        if len(p) >= 7 and p[1] == country and p[2] in ("asn", "ipv4", "ipv6") and p[6] in ("allocated", "assigned"):
            out.append({"type": p[2], "start": p[3], "value": int(p[4]), "date": p[5]})
    return sorted(out, key=lambda r: r["date"])


def build_rows(text, today):
    from metricapi.sync import row

    res = parse(text)
    if not res:
        return [], ["AFRINIC : aucune ressource « BJ » trouvée (fichier vide ou format changé)"]
    rows = []
    # Le fichier ne contient que les ressources ACTUELLES : le cumul des années passées exclut donc les
    # blocs rendus depuis. Le journal des imports signale les valeurs d'années passées qui changent.
    first_year = int(res[0]["date"][:4])
    for year in range(first_year, today.year + 1):
        upto = [r for r in res if int(r["date"][:4]) <= year]
        asn = sum(r["value"] for r in upto if r["type"] == "asn")
        v4 = sum(r["value"] for r in upto if r["type"] == "ipv4")
        v6 = round(sum(2 ** (32 - r["value"]) for r in upto if r["type"] == "ipv6"), 2)
        rows += [
            row(THEME, "afr_asn", "Numéros de système autonome (ASN) enregistrés au Bénin (cumul)", "ASN", str(year), asn, SOURCE),
            row(THEME, "afr_ipv4", "Adresses IPv4 allouées au Bénin (cumul)", "adresses", str(year), v4, SOURCE),
            row(THEME, "afr_ipv6", "Espace IPv6 alloué au Bénin (cumul, en équivalents /32)", "/32", str(year), v6, SOURCE),
        ]
    labels = {"asn": ("afrinic_asn", "Ressources AFRINIC – numéros de réseau (ASN)", "ASN"),
              "ipv4": ("afrinic_ipv4", "Ressources AFRINIC – blocs IPv4", "adresses"),
              "ipv6": ("afrinic_ipv6", "Ressources AFRINIC – blocs IPv6", "préfixe")}
    for r in res:
        code, label, unit = labels[r["type"]]
        dim = f"AS{r['start']}" if r["type"] == "asn" else r["start"]
        rows.append(row(THEME, code, label, unit, r["date"][:4], r["value"], SOURCE, dimension=dim))
    return rows, []


def collect(today):
    return build_rows(fetch(), today)
