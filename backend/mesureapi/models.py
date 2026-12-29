import uuid

from django.db import models

from mesureapi.constants import ACCESS_TYPES, LOCATION_SOURCES, MEASURE_KINDS, STATE, TEST_TYPE


class UrlTest(models.Model):
    """
    The domain test can either be to check for:
        - Scan the domain with mozilla http observatory
        - Check if te domain is available anywhere with the sonde word wide
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    url = models.CharField(null=False, blank=False, max_length=255)
    results = models.JSONField(default=dict)
    created_at = models.DateTimeField(auto_now_add=True)
    state = models.CharField(
        choices=STATE, default=STATE.PENDING, max_length=255, blank=False
    )
    type = models.CharField(choices=TEST_TYPE, max_length=255, blank=False)

    def __str__(self):
        return f"{self.url}-{self.created_at}"


class Commune(models.Model):
    """Les 77 communes du Bénin (limites geoBoundaries, domaine public), pour la carte des mesures."""

    code = models.SlugField(unique=True, max_length=60)
    name = models.CharField("Nom", max_length=80)
    department = models.CharField("Département", max_length=40, db_index=True)
    centroid_lat = models.FloatField()
    centroid_lon = models.FloatField()
    # Polygone GeoJSON (liste d'anneaux [[lon, lat], ...]) ; simplifié, précision 0,001°
    geometry = models.JSONField()

    class Meta:
        ordering = ["name"]
        verbose_name = "Commune"
        verbose_name_plural = "Communes"

    def __str__(self):
        return f"{self.name} ({self.department})"


class Measurement(models.Model):
    """Une mesure faite par un visiteur (anonyme ou connecté) : débit, DNS, IPv6, routage…

    Vie privée : pas d'adresse IP en clair (empreinte salée seulement, pour limiter les abus),
    coordonnées arrondies à ~1 km, aucune mesure individuelle publiée (agrégats par commune).
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    measured_at = models.DateTimeField("Date de la mesure", db_index=True)
    kind = models.CharField("Type", max_length=10, choices=MEASURE_KINDS, default=MEASURE_KINDS.SPEED, db_index=True)

    # Localisation
    commune = models.ForeignKey(Commune, on_delete=models.SET_NULL, null=True, blank=True, related_name="measurements")
    lat = models.FloatField(null=True, blank=True)
    lon = models.FloatField(null=True, blank=True)
    location_source = models.CharField(max_length=10, choices=LOCATION_SOURCES, default=LOCATION_SOURCES.NONE)
    accuracy_m = models.PositiveIntegerField("Précision (m)", null=True, blank=True)
    # pays de la connexion (géolocalisation IP) : une mesure faite à l'étranger n'entre pas dans les chiffres du Bénin
    country = models.CharField("Pays (géoloc. IP)", max_length=2, blank=True, default="")

    # Réseau
    isp = models.CharField("Fournisseur (géoloc. IP)", max_length=160, blank=True, default="")
    asn = models.CharField(max_length=20, blank=True, default="", db_index=True)
    operator = models.CharField("Opérateur reconnu", max_length=30, blank=True, default="", db_index=True)
    access_type = models.CharField(max_length=10, choices=ACCESS_TYPES, default=ACCESS_TYPES.UNKNOWN)

    # Résultats (débit) ; les autres types de mesure utilisent `results`
    download_mbps = models.FloatField(null=True, blank=True)
    upload_mbps = models.FloatField(null=True, blank=True)
    ping_ms = models.FloatField(null=True, blank=True)
    jitter_ms = models.FloatField(null=True, blank=True)
    results = models.JSONField(default=dict, blank=True)
    server = models.CharField("Serveur de test", max_length=160, blank=True, default="")

    # Origine
    # identifiant créé par le navigateur pour CETTE mesure : un renvoi après coupure ne crée pas de doublon
    client_ref = models.UUIDField("Référence de la mesure (navigateur)", null=True, blank=True, unique=True, editable=False)
    client_id = models.CharField("Identifiant anonyme du navigateur", max_length=64, blank=True, default="", db_index=True)
    ip_hash = models.CharField(max_length=64, blank=True, default="", db_index=True)
    user = models.ForeignKey("auth.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="measurements")
    is_valid = models.BooleanField("Retenue dans les statistiques", default=True)

    class Meta:
        ordering = ["-measured_at"]
        verbose_name = "Mesure"
        verbose_name_plural = "Mesures"
        indexes = [models.Index(fields=["kind", "measured_at"]), models.Index(fields=["commune", "kind"])]

    def __str__(self):
        return f"{self.get_kind_display()} · {self.measured_at:%Y-%m-%d %H:%M} · {self.commune or '—'}"
