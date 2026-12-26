from metricapi.choices import Choices

METRIC_TYPES = Choices(
    ["NONE", "none", "None"],
    ["NUMBER", "number", "Number"],
    ["BOOLEAN", "boolean", "Boolean"],
    ["LABEL", "label", "Label"],
    ["IMAGE", "image", "Image"],
    ["PERCENTAGE", "percentage", "Percentage"],
    ["LIST_LABEL", "list-of-label", "List of label"],
    ["LIST_NUMBER", "list-of-number", "List of number"],
    ["LIST_LABEL_BOOLEAN", "list-of-label-and-boolean", "List of label and boolean"],
    ["LIST_LABEL_NUMBER", "list-of-label-number", "List of label and number"],
    [
        "LIST_LABEL_PERCENTAGE",
        "list-of-label-percentage",
        "List of label and percentage",
    ],
    ["LIST_LABEL_TEXT", "list-of-label-text", "List of label and text"],
    ["OBJECT", "object", "Object"],
)

FREQUENCIES = Choices(
    ["NONE", "none", "None"],
    ["HOUR", "hour", "Hour"],
    ["DAY", "day", "Day"],
    ["WEEK", "week", "Week"],
    ["MONTH", "month", "Month"],
    ["QUATER", "quater", "Quater"],
    ["YEAR", "year", "Year"],
)
CHART_TYPES = Choices(
    ["LINE", "line", "Courbe"],
    ["BAR", "bar", "Barres"],
    ["STACKED", "stacked", "Barres empilées"],
    ["AREA", "area", "Aires"],
    ["PIE", "pie", "Répartition"],
    ["KPI", "kpi", "Chiffre clé"],
    ["TABLE", "table", "Tableau"],
)

VISIBILITY = Choices(
    ["PUBLIC", "public", "Public"],
    ["PRIVATE", "private", "Private"],
    ["PART", "part", "Part"],
)

# Grands domaines du catalogue v2 : chaque thème est rattaché à un domaine (Category.pillar).
# Un thème sans domaine (catégories historiques v1) n'apparaît pas dans le catalogue v2.
# key_metrics : chiffres repris dans la phrase de synthèse « Le Bénin en bref » (frontend : messages overview.*).
PILLARS = [
    {
        "slug": "acces",
        "name": "Accès et usages",
        "description": "Qui est connecté, par quel moyen et combien de données sont consommées.",
        "key_metrics": ["a_uniq_mi", "a_uniq_mi_pen", "fixe_total"],
    },
    {
        "slug": "prix-qualite",
        "name": "Prix et qualité",
        "description": "Ce que coûte Internet et les débits réellement obtenus.",
        "key_metrics": ["pulse_cost", "pulse_dl_mobile", "pulse_dl_fixe"],
    },
    {
        "slug": "infrastructures",
        "name": "Infrastructures et ressources",
        "description": "Bande passante internationale, câbles, points d'échange, adresses IP et .bj.",
        "key_metrics": ["a_bp", "pdb_ixp", "afr_ipv4"],
    },
    {
        "slug": "securite",
        "name": "Sécurité et résilience",
        "description": "Résilience du réseau, IPv6, sécurité du routage, DNSSEC et cybersécurité.",
        "key_metrics": ["iri", "pulse_ipv6", "cyb_inc"],
    },
    {
        "slug": "marche",
        "name": "Marché et services",
        "description": "Téléphonie mobile, mobile money, opérateurs et revenus.",
        "key_metrics": ["m_total", "sfm_actifs", "a_fai"],
    },
]
PILLAR_CHOICES = [(p["slug"], p["name"]) for p in PILLARS]
