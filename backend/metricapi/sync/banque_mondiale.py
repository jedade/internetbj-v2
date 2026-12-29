"""Séries longues UIT / Banque mondiale (WDI) pour le Bénin."""
NAME = "banque_mondiale"
API = "https://api.worldbank.org/v2/country/BEN/indicator/{code}"
SOURCE = "Banque mondiale (WDI) / UIT – api.worldbank.org (mise à jour automatique)"
SERIES = {
    # code WDI : (slug, libellé, unité, thème, décimales)
    "IT.NET.USER.ZS": ("wb_users", "Personnes utilisant Internet", "% population", "Accès et usage", 3),
    "SP.POP.TOTL": ("pop", "Population totale", "habitants", "Accès et usage", 0),
    "IT.CEL.SETS": ("wb_mobile", "Abonnements mobiles (UIT)", "abonnements", "Téléphonie mobile", 0),
    "IT.MLT.MAIN": ("wb_telfixe", "Lignes téléphoniques fixes (UIT)", "lignes", "Téléphonie mobile", 0),
    "IT.NET.BBND": ("wb_bbfixe", "Abonnements haut débit fixe (UIT)", "abonnements", "Internet fixe et fibre", 0),
    "IT.NET.SECR": ("wb_secure", "Serveurs Internet sécurisés", "serveurs", "Résilience, routage et DNS", 0),
}
FIRST_YEAR = 1990


def fetch():
    import requests

    from metricapi.sync import http_get

    out = {}
    for code in SERIES:
        try:
            out[code] = http_get(API.format(code=code), params={"format": "json", "per_page": 200}).json()
        except (requests.RequestException, ValueError):
            out[code] = None  # signalée par build_rows ; les autres séries sont quand même mises à jour
    if not any(out.values()):
        raise RuntimeError("Banque mondiale : aucune série disponible")
    return out


def build_rows(payloads, today):
    from metricapi.sync import row

    rows, problems = [], []
    for code, (slug, label, unit, theme, dec) in SERIES.items():
        data = payloads.get(code)
        if not isinstance(data, list) or len(data) < 2 or not data[1]:
            problems.append(f"Banque mondiale : série {code} vide ou indisponible")
            continue
        for rec in data[1]:
            if rec.get("value") is None or int(rec["date"]) < FIRST_YEAR:
                continue
            v = round(rec["value"], dec) if dec else int(round(rec["value"]))
            rows.append(row(theme, slug, label, unit, rec["date"], v, SOURCE))
    return rows, problems


def collect(today):
    return build_rows(fetch(), today)
