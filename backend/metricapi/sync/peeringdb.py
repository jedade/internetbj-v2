"""Points d'échange, réseaux et centres de données du Bénin déclarés dans PeeringDB."""
NAME = "peeringdb"
API = "https://www.peeringdb.com/api"
THEME = "Infrastructures et interconnexion"
SOURCE = "PeeringDB – API publique (mise à jour automatique)"
COUNTRY = "BJ"


def fetch():
    from metricapi.sync import http_get

    ixs = http_get(f"{API}/ix", params={"country": COUNTRY}).json()["data"]
    facs = http_get(f"{API}/fac", params={"country": COUNTRY}).json()["data"]
    orgs = http_get(f"{API}/org", params={"country": COUNTRY}).json()["data"]
    members = {}
    for ix in ixs:
        members[ix["name"]] = http_get(f"{API}/netixlan", params={"ix_id": ix["id"]}).json()["data"]
    nets = []
    if orgs:
        ids = ",".join(str(o["id"]) for o in orgs)
        nets = http_get(f"{API}/net", params={"org_id__in": ids}).json()["data"]
    return {"ix": ixs, "fac": facs, "org": orgs, "net": nets, "members": members}


def build_rows(data, today):
    from metricapi.sync import row

    period = f"{today.year}-{today.month:02d}"
    active = [ix for ix in data["ix"] if ix.get("status", "ok") == "ok"]
    rows, problems = [], []
    totals = (
        ("ix", "pdb_ixp", "Points d'échange Internet déclarés (PeeringDB)", "IXP", len(active)),
        ("net", "pdb_networks", "Réseaux d'organisations béninoises déclarés (PeeringDB)", "réseaux", len(data["net"])),
        ("fac", "pdb_facilities", "Centres de données déclarés (PeeringDB)", "centres", len(data["fac"])),
    )
    for key, code, label, unit, count in totals:
        if count:
            rows.append(row(THEME, code, label, unit, period, count, SOURCE))
        else:
            # une liste vide est une réponse anormale (le Bénin y figure) : ne pas enregistrer un faux zéro
            problems.append(f"PeeringDB : liste « {key} » vide, valeur {code} non mise à jour")
    for ix in active:
        m = data["members"].get(ix["name"], [])
        if not m:
            problems.append(f"PeeringDB : aucun membre reçu pour {ix['name']}, valeurs non mises à jour")
            continue
        rows.append(row(THEME, "pdb_ixp_members", "Membres connectés par point d'échange (PeeringDB)", "membres", period,
                        len({x["asn"] for x in m}), SOURCE, dimension=ix["name"]))
        rows.append(row(THEME, "pdb_ixp_capacity", "Capacité des ports connectés par point d'échange (PeeringDB)", "Mbit/s",
                        period, sum(x.get("speed") or 0 for x in m), SOURCE, dimension=ix["name"]))
    return rows, problems


def collect(today):
    return build_rows(fetch(), today)
