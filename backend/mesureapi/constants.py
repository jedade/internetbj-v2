from metricapi.choices import Choices

STATE = Choices(
    ["DONE", "done", "Done"],
    ["PENDING", "pending", "Pending"],
    ["CANCELED", "canceled", "Canceled"],
    ["FAILED", "failed", "Failed"],
)

TEST_TYPE = Choices(
    ["DOMAIN_SCAN", "domain_scan", "Domain scan"],
    ["AVAILABILITY_TEST", "availability_test", "Availability test"],
)

# --- Mesures citoyennes v2 (carte des communes) ---
MEASURE_KINDS = Choices(
    ["SPEED", "speed", "Débit et latence"],
    ["DNS", "dns", "DNS"],
    ["IPV6", "ipv6", "IPv6"],
    ["RPKI", "rpki", "Sécurité du routage (RPKI)"],
    ["WEB", "web", "Site web et domaine"],
    ["ACCESS", "access", "Accès aux sites et applications"],
)

LOCATION_SOURCES = Choices(
    ["GPS", "gps", "Position de l'appareil (GPS / Wi-Fi)"],
    ["MANUAL", "manual", "Commune choisie par la personne"],
    ["IP", "ip", "Géolocalisation IP (approximative)"],
    ["NONE", "none", "Inconnue"],
)

ACCESS_TYPES = Choices(
    ["MOBILE", "mobile", "Internet mobile"],
    ["FIXE", "fixe", "Internet fixe"],
    ["UNKNOWN", "unknown", "Inconnu"],
)

# Arrondi des coordonnées enregistrées (vie privée) : 0,01° ≈ 1,1 km
COORD_DECIMALS = 2
# Sous ce nombre de mesures, la carte n'affiche pas de médiane pour une commune
MIN_MEASURES_FOR_STATS = 3
