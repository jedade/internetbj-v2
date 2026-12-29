from datetime import datetime

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.utils.translation import gettext as _
from ulid import ULID
from ulid_django.models import ULIDField
from simple_history.models import HistoricalRecords

from metricapi import constants


class Menu(models.Model):
    """Model for navigation menu items"""
    # id = ULIDField(primary_key=True, default=ULID, editable=False)
    title = models.CharField(max_length=100)
    url = models.CharField(max_length=255, blank=True)
    widget_uuid = models.CharField(max_length=100, blank=True, null=True, help_text=_("UUID of the widget to display"))
    order = models.PositiveIntegerField(default=0,  help_text=_("Number to determine the order in the frontend"))
    parent = models.ForeignKey('self', null=True, blank=True, on_delete=models.CASCADE, related_name='children')
    is_active = models.BooleanField(default=True)
    
    class Meta:
        verbose_name = "Menu des analyses"
        verbose_name_plural = "Menus des analyses"
        ordering = ['order']
    
    def __str__(self):
        return self.title



class UserProfile(models.Model):
    """https://docs.djangoproject.com/en/3.2/topics/auth/customizing/#extending-the-existing-user-model"""
    # id = ULIDField(primary_key=True, default=ULID, editable=False)
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)


class TimeStampMixin(models.Model):
    # created_at = models.DateTimeField(auto_now_add=True)
    # updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class Category(TimeStampMixin):
    # id = ULIDField(primary_key=True, default=ULID, editable=False)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True
    )
    name = models.CharField(max_length=255, null=True, blank=True)

    parent = models.ForeignKey("self", null=True, blank=True, on_delete=models.SET_NULL)

    # Champs « thème » utilisés par l'API v2 et le frontend (catalogue des indicateurs)
    slug = models.SlugField(max_length=120, unique=True, null=True, blank=True)
    description = models.TextField(blank=True, default="")
    order = models.PositiveIntegerField(default=0)
    pillar = models.CharField(
        "Domaine", max_length=30, blank=True, default="", choices=constants.PILLAR_CHOICES,
        help_text="Grand domaine du catalogue. Vide = catégorie historique, absente du catalogue v2.",
    )

    class Meta:
        verbose_name = "Thème"
        verbose_name_plural = "Thèmes"
        ordering = ["order", "name"]

    def __str__(self):
        return self.name


class MetricManager(models.Manager):
    def get_by_natural_key(self, slug):
        return self.get(slug=slug)


class Metric(TimeStampMixin):
    # id = ULIDField(primary_key=True, default=ULID, editable=False)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True
    )

    name = models.CharField("Nom", max_length=255, null=True, blank=True)
    # the slug is a human readable char that help to identify the metric
    # it should be computed from the name and can not be updated
    slug = models.CharField("Code", max_length=255, null=True, blank=True, unique=True)
    comment = models.TextField(null=True, blank=True, verbose_name="Commentaire")
    metric_type = models.CharField(
        "Type de valeur",
        choices=constants.METRIC_TYPES,
        default=constants.METRIC_TYPES.NONE,
        max_length=255,
    )
    # this field represents the min frequency that the values of the current metric are bound to
    # a frequency is a time unit (hour, day, week, month, year)
    min_frequency = models.CharField(
        "Fréquence",
        choices=constants.FREQUENCIES,
        default=constants.FREQUENCIES.DAY,
        max_length=255,
    )

    category = models.ForeignKey(
        Category, on_delete=models.SET_NULL, null=True, related_name="categories", verbose_name="Thème"
    )

    # this value is used to validate the metric values when the current metric type is 'Object'
    # this attribute keys are the keys of the metric values it's value is the type of the metric value's key.
    # it should be empty if the current metric type is not Object
    structure = models.JSONField(blank=True, null=False, default=dict)
    visibility = models.CharField(
        "Visibilité",
        choices=constants.VISIBILITY,
        default=constants.VISIBILITY.PUBLIC,
        max_length=255,
    )
    allow_arbitrary_write = models.BooleanField(
        default=False,
        help_text=_("If enabled, any authenticated user can write values for this metric")
    )

    # --- Métadonnées d'affichage et de documentation (API v2) ---
    unit = models.CharField("Unité", max_length=80, blank=True, default="", help_text="Unité affichée : %, abonnements, Go, Mbit/s…")
    source = models.CharField("Source", max_length=500, blank=True, default="", help_text="Organisme et publication d'origine")
    source_url = models.URLField(max_length=500, blank=True, default="")
    chart_type = models.CharField(
        choices=constants.CHART_TYPES,
        default=constants.CHART_TYPES.LINE,
        max_length=20,
        help_text="Graphique suggéré au frontend",
    )
    dimension_label = models.CharField(
        max_length=80, blank=True, default="",
        help_text="Nom de la dimension des valeurs (Opérateur, Technologie…) ; vide si aucune",
    )
    headline_dimension = models.CharField(
        max_length=120, blank=True, default="",
        help_text="Dimension à utiliser pour les chiffres clés et la santé (ex. « Indice global ») ; vide = valeur sans dimension",
    )
    is_featured = models.BooleanField("Chiffre clé", default=False, help_text="Afficher dans les chiffres clés")
    group = models.CharField(
        "Sous-groupe", max_length=80, blank=True, default="",
        help_text="Ex. « Par opérateur ». Vide = indicateur principal du thème, affiché en premier.",
    )
    featured_order = models.PositiveIntegerField(default=0, help_text="Rang dans les chiffres clés")
    is_active = models.BooleanField("Actif", default=True, help_text="Décocher pour archiver sans supprimer")
    order = models.PositiveIntegerField(default=0)

    # --- Règle de santé (Bon / Moyen / Faible) ---
    higher_is_better = models.BooleanField(
        null=True, blank=True, help_text="Vide : l'indicateur n'est pas noté dans la santé globale"
    )
    health_good = models.FloatField(null=True, blank=True, help_text="Seuil « Bon » (inclus)")
    health_fair = models.FloatField(null=True, blank=True, help_text="Seuil « Moyen » (inclus)")
    health_reference = models.CharField(
        max_length=255, blank=True, default="", help_text="Référence affichée (moyenne africaine, cible…)"
    )

    created_at = models.DateTimeField(auto_now_add=True, null=True)
    updated_at = models.DateTimeField(auto_now=True, null=True)

    objects = MetricManager()
    history = HistoricalRecords()

    def health_status(self, value):
        """Retourne good / fair / poor selon les seuils, ou None si l'indicateur n'est pas noté."""
        if self.higher_is_better is None or value is None or self.health_good is None or self.health_fair is None:
            return None
        try:
            v = float(value)
        except (TypeError, ValueError):
            return None
        if self.higher_is_better:
            return "good" if v >= self.health_good else "fair" if v >= self.health_fair else "poor"
        return "good" if v <= self.health_good else "fair" if v <= self.health_fair else "poor"

    def natural_key(self):
        return (self.slug,)

    class Meta:
        verbose_name = "Indicateur"
        verbose_name_plural = "Indicateurs"

    def __str__(self):
        return self.name


class MetricValue(TimeStampMixin):
    # id = ULIDField(primary_key=True, default=ULID, editable=False)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True
    )
    frequency = models.CharField(
        choices=constants.FREQUENCIES,
        default=constants.FREQUENCIES.NONE,
        max_length=255,
    )
    # frequency_value helps to identify the time at which the metric apply, the time is absolute
    frequency_value = models.DateTimeField(blank=False, null=False)
    data = models.JSONField(blank=True, null=False, default=dict)

    metric = models.ForeignKey(
        Metric, on_delete=models.PROTECT, null=True, related_name="metric_values"
    )

    # Dimension optionnelle (ex. « MTN », « 4G ») : une ligne par période et par dimension
    dimension = models.CharField(max_length=120, blank=True, default="", db_index=True)
    note = models.TextField(blank=True, default="", help_text="Précision ou source spécifique à cette valeur")

    created_at = models.DateTimeField(auto_now_add=True, null=True)
    updated_at = models.DateTimeField(auto_now=True, null=True)

    history = HistoricalRecords()

    # def is_same_frequency_values(self, frequency: str, frequency_value: datetime):
    #     if self.frequency != frequency:
    #         return False
    #
    #     # todo expand this logic to other frequencies
    #     if frequency == constants.FREQUENCIES.MONTH:
    #         return frequency_value.month == self.frequency_value.month

    def clean(self):
        """Saisie dans l'administration : date ramenée au début de la période, une seule valeur par période."""
        from metricapi.importers import PERIODIC, period_key, period_start

        super().clean()
        if self.frequency not in PERIODIC or not self.frequency_value:
            return
        self.frequency_value = period_start(self.frequency, self.frequency_value)
        if not self.metric_id:
            return
        key = period_key(self.frequency, self.frequency_value)
        others = MetricValue.objects.filter(metric_id=self.metric_id, frequency=self.frequency, dimension=self.dimension,
                                            frequency_value__year=self.frequency_value.year)
        mine = others.filter(pk=self.pk).first() if self.pk else None
        if mine and period_key(mine.frequency, mine.frequency_value) == key:
            return  # période inchangée : un ancien doublon n'empêche pas d'enregistrer la fiche
        if any(period_key(o.frequency, o.frequency_value) == key for o in others.exclude(pk=self.pk)):
            raise ValidationError("Une valeur existe déjà pour cette période et cette dimension : modifiez-la.")

    class Meta:
        verbose_name = "Valeur"
        verbose_name_plural = "Valeurs"
        indexes = [models.Index(fields=["metric", "frequency_value", "dimension"])]

    def __str__(self):
        return f"{self.frequency_value} {self.metric}"


class ImportLog(models.Model):
    """Trace de chaque import de fichier d'indicateurs (admin ou ligne de commande)."""

    created_at = models.DateTimeField(auto_now_add=True)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    filename = models.CharField(max_length=255)
    dry_run = models.BooleanField(default=False)
    rows = models.PositiveIntegerField(default=0)
    metrics_created = models.PositiveIntegerField(default=0)
    values_created = models.PositiveIntegerField(default=0)
    values_updated = models.PositiveIntegerField(default=0)
    errors = models.PositiveIntegerField(default=0)
    summary = models.TextField(blank=True, default="")
    error_details = models.TextField(blank=True, default="")

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "Journal d'import"
        verbose_name_plural = "Journal des imports"

    def __str__(self):
        return f"{self.created_at:%Y-%m-%d %H:%M} · {self.filename}"


class Milestone(models.Model):
    """Jalon de l'histoire d'Internet au Bénin (page « Histoire » du site)."""

    CATEGORIES = [
        ("connectivite", "Connectivité et infrastructures"),
        ("marche", "Marché et opérateurs"),
        ("regulation", "Régulation et institutions"),
        ("communaute", "Communauté"),
        ("securite", "Sécurité et résilience"),
        ("usages", "Usages et chiffres"),
    ]

    date = models.CharField(
        "Date", max_length=7, help_text="Année (2014) ou année-mois (1995-11)."
    )
    year = models.PositiveSmallIntegerField("Année", db_index=True, editable=False)
    month = models.PositiveSmallIntegerField("Mois", null=True, blank=True, editable=False)
    title = models.CharField("Titre", max_length=160)
    description = models.TextField("Description")
    category = models.CharField("Catégorie", max_length=20, choices=CATEGORIES, default="connectivite")
    is_highlight = models.BooleanField(
        "Temps fort", default=False, help_text="Mis en avant sur la frise."
    )
    sources = models.TextField("Sources", help_text="Une ou plusieurs sources, séparées par « ; ».")
    source_url = models.URLField("Lien de la source", blank=True, default="")
    metric = models.ForeignKey(
        Metric, verbose_name="Indicateur lié", on_delete=models.SET_NULL, null=True, blank=True,
        related_name="milestones", help_text="Lien « voir l'indicateur » sous le jalon.",
    )
    is_published = models.BooleanField("Publié", default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    history = HistoricalRecords()

    class Meta:
        ordering = ["year", models.F("month").asc(nulls_last=True), "id"]
        verbose_name = "Jalon de l'histoire"
        verbose_name_plural = "Jalons de l'histoire"
        constraints = [models.UniqueConstraint(fields=["date", "title"], name="uniq_milestone_date_title")]

    def __str__(self):
        return f"{self.date} · {self.title}"

    def clean(self):
        from django.core.exceptions import ValidationError

        try:
            self.year, self.month = self.parse_date(self.date)
        except ValueError as exc:
            raise ValidationError({"date": str(exc)})

    @staticmethod
    def parse_date(value):
        """« 1995-11 » → (1995, 11) ; « 2014 » → (2014, None)."""
        import re

        m = re.fullmatch(r"\s*(\d{4})(?:-(\d{1,2}))?\s*", str(value or ""))
        if not m or not (1 <= int(m.group(2) or 1) <= 12):
            raise ValueError("Format attendu : AAAA ou AAAA-MM.")
        return int(m.group(1)), int(m.group(2)) if m.group(2) else None

    def save(self, *args, **kwargs):
        self.year, self.month = self.parse_date(self.date)
        self.date = f"{self.year}-{self.month:02d}" if self.month else str(self.year)
        super().save(*args, **kwargs)
