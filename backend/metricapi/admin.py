import os
import tempfile
import time
from datetime import timedelta
from pathlib import Path

from django import forms
from django.contrib import admin, messages
from django.contrib.auth import get_user_model
from django.contrib.auth.admin import UserAdmin as DjangoUserAdmin
from django.db import models
from django.db.models import Count, Max
from django.http import HttpResponseRedirect
from django.shortcuts import render
from django.urls import path, reverse
from django.utils import timezone
from django.utils.html import format_html
from django.utils.safestring import mark_safe
from django_json_widget.widgets import JSONEditorWidget
from import_export import fields, resources, widgets
from import_export.admin import ExportActionMixin, ImportExportModelAdmin
from simple_history.admin import SimpleHistoryAdmin
from unfold.admin import ModelAdmin as UnfoldModelAdmin
from unfold.admin import TabularInline
from unfold.contrib.import_export.forms import ExportForm, ImportForm, SelectableFieldsExportForm
from unfold.forms import AdminPasswordChangeForm, UserChangeForm, UserCreationForm

from metricapi import constants
from metricapi.api_v2 import bump_data_version, export_rows, render_export

IMPORT_MAX_BYTES = 10 * 1024 * 1024  # fichier d'import : 10 Mo au plus
IMPORT_MAX_ROWS = 50000
from metricapi.importers import import_rows, log_import, period_label, read_rows
from metricapi.models import Category, ImportLog, Menu, Metric, MetricValue, Milestone
from metricapi.safe_export import SafeExportMixin

admin.site.site_header = "Internet.bj — administration"
admin.site.site_title = "Internet.bj"
admin.site.index_title = "Gestion de la plateforme"

User = get_user_model()

# Délai au-delà duquel un indicateur est signalé « à mettre à jour », selon sa fréquence.
# Une valeur est datée du DÉBUT de sa période : le délai couvre la période elle-même, la suivante
# (en cours) et le temps de publication. Ex. : la valeur 2025 (01/01/2025) reste à jour jusqu'à mi-2027.
FRESHNESS = {
    constants.FREQUENCIES.HOUR: timedelta(days=2),
    constants.FREQUENCIES.DAY: timedelta(days=7),
    constants.FREQUENCIES.WEEK: timedelta(days=21),
    constants.FREQUENCIES.MONTH: timedelta(days=100),
    constants.FREQUENCIES.QUATER: timedelta(days=270),
    constants.FREQUENCIES.YEAR: timedelta(days=900),
}


class UnfoldImportExport:
    """Formulaires d'import/export au style Unfold."""

    import_form_class = ImportForm
    export_form_class = SelectableFieldsExportForm


class MenuAdmin(UnfoldModelAdmin):
    list_display = ("title", "widget_uuid", "url", "order", "parent", "is_active")
    list_filter = ("is_active",)
    search_fields = ("title", "widget_uuid")
    list_editable = ("order", "is_active")


admin.site.register(Menu, MenuAdmin)


class BaseAdmin(UnfoldModelAdmin):
    formfield_overrides = {
        models.TextField: {"widget": forms.Textarea(attrs={"rows": 3, "cols": 80})},
        models.JSONField: {"widget": JSONEditorWidget},
    }

    def get_changeform_initial_data(self, request):
        data = super().get_changeform_initial_data(request)
        data["created_by"] = request.user.pk
        return data


# ---------------------------------------------------------------- Thèmes
class CategoryResource(resources.ModelResource):
    class Meta:
        model = Category
        fields = ("id", "slug", "name", "description", "order", "parent")
        import_id_fields = ("id",)


@admin.register(Category)
class CategoryAdmin(UnfoldImportExport, ImportExportModelAdmin, BaseAdmin):
    resource_classes = [CategoryResource]
    list_display = ("name", "slug", "pillar", "order", "metrics_count")
    list_editable = ("pillar", "order")
    list_filter = ("pillar",)
    search_fields = ("name", "slug")
    prepopulated_fields = {"slug": ("name",)}

    def get_queryset(self, request):
        return super().get_queryset(request).annotate(_n=Count("categories"))

    @admin.display(description="Indicateurs", ordering="_n")
    def metrics_count(self, obj):
        return obj._n


# ---------------------------------------------------------------- Indicateurs
class MetricResource(resources.ModelResource):
    """Export / import des MÉTADONNÉES des indicateurs (les valeurs passent par l'import « format long »)."""

    theme = fields.Field(attribute="category__name", column_name="theme", readonly=True)

    class Meta:
        model = Metric
        import_id_fields = ("slug",)
        skip_unchanged = True
        report_skipped = False
        fields = (
            "slug", "name", "theme", "category", "unit", "source", "source_url", "comment", "metric_type",
            "min_frequency", "chart_type", "dimension_label", "headline_dimension", "visibility", "is_active", "is_featured", "featured_order", "order",
            "higher_is_better", "health_good", "health_fair", "health_reference",
        )
        export_order = fields


class MetricValueInline(TabularInline):
    model = MetricValue
    extra = 1
    fields = ("frequency", "frequency_value", "dimension", "data", "note")
    ordering = ("-frequency_value", "dimension")
    show_change_link = True
    RECENT = 40
    verbose_name_plural = f"Valeurs ({RECENT} plus récentes ; toutes les valeurs : menu « Valeurs »)"

    def get_queryset(self, request):
        """Affiche les valeurs récentes seulement : un indicateur peut en avoir des centaines."""
        qs = super().get_queryset(request)
        object_id = request.resolver_match.kwargs.get("object_id") if request.resolver_match else None
        if request.method != "GET" or not object_id:
            return qs  # à l'enregistrement, chaque ligne envoyée doit être retrouvée
        recent = MetricValue.objects.filter(metric_id=object_id).order_by("-frequency_value", "dimension")
        return qs.filter(pk__in=list(recent.values_list("pk", flat=True)[: self.RECENT]))

    formfield_overrides = {
        models.JSONField: {"widget": forms.Textarea(attrs={"rows": 1, "cols": 34})},
        models.TextField: {"widget": forms.Textarea(attrs={"rows": 1, "cols": 30})},
    }


class FreshnessFilter(admin.SimpleListFilter):
    title = "fraîcheur des données"
    parameter_name = "fraicheur"

    def lookups(self, request, model_admin):
        return [("a_jour", "À jour"), ("a_mettre_a_jour", "À mettre à jour"), ("vide", "Sans valeur")]

    def queryset(self, request, queryset):
        if self.value() == "vide":
            return queryset.filter(_last__isnull=True)
        if self.value() in ("a_jour", "a_mettre_a_jour"):
            stale = [m.pk for m in queryset if _is_stale(m)]
            return queryset.filter(pk__in=stale) if self.value() == "a_mettre_a_jour" else queryset.exclude(pk__in=stale).exclude(_last__isnull=True)
        return queryset


def _is_stale(m):
    last = getattr(m, "_last", None)
    if not last:
        return False
    return timezone.now() - last > FRESHNESS.get(m.min_frequency, timedelta(days=400))


IMPORT_PREFIX = "ibj_import_"


def _purge_old_uploads(max_age=24 * 3600):
    """Supprime les fichiers d'import laissés sans confirmation depuis plus d'un jour."""
    for path_ in Path(tempfile.gettempdir()).glob(f"{IMPORT_PREFIX}*"):
        try:
            if time.time() - path_.stat().st_mtime > max_age:
                path_.unlink()
        except OSError:
            pass


class ImportFileForm(forms.Form):
    fichier = forms.FileField(
        label="Fichier Excel (.xlsx) ou CSV",
        help_text="Format long : theme, code, indicateur, unite, periode, type_periode, valeur, source, note "
        "(+ facultatif : dimension, source_url). Pour un Excel, l'onglet « Donnees_long » est utilisé s'il existe.",
    )


@admin.register(Metric)
class MetricAdmin(UnfoldImportExport, ImportExportModelAdmin, SimpleHistoryAdmin, BaseAdmin):
    resource_classes = [MetricResource]
    import_export_change_list_template = "admin/metricapi/metric/change_list.html"
    list_display = (
        "name", "slug", "category", "unit", "min_frequency", "values_count", "last_period", "freshness",
        "is_featured", "is_active",
    )
    list_editable = ("is_featured", "is_active")
    list_filter = ("category__pillar", "category", "group", "is_active", "is_featured", "visibility", "min_frequency", "metric_type", FreshnessFilter)
    search_fields = ("name", "slug", "source", "comment")
    list_per_page = 50
    inlines = [MetricValueInline]
    actions = ["export_values_xlsx", "export_values_csv", "export_values_json", "archive"]
    readonly_fields = ("created_at", "updated_at")
    fieldsets = (
        ("Identification", {"fields": ("name", "slug", "category", "comment", "visibility", "is_active")}),
        ("Valeurs", {"fields": ("metric_type", "min_frequency", "unit", "dimension_label", "headline_dimension", "structure", "allow_arbitrary_write")}),
        ("Source", {"fields": ("source", "source_url")}),
        ("Affichage", {"fields": ("chart_type", "group", "is_featured", "featured_order", "order")}),
        ("Santé globale (Bon / Moyen / Faible)", {
            "fields": ("higher_is_better", "health_good", "health_fair", "health_reference"),
            "description": "Laisser « plus haut = mieux » vide pour ne pas noter l'indicateur.",
        }),
        ("Suivi", {"fields": ("created_by", "created_at", "updated_at"), "classes": ("collapse",)}),
    )

    def get_queryset(self, request):
        return super().get_queryset(request).select_related("category").annotate(
            _n=Count("metric_values"), _last=Max("metric_values__frequency_value")
        )

    @admin.display(description="Valeurs", ordering="_n")
    def values_count(self, obj):
        return obj._n

    @admin.display(description="Dernière période", ordering="_last")
    def last_period(self, obj):
        return period_label(obj.min_frequency, obj._last) if obj._last else "—"

    @admin.display(description="Fraîcheur")
    def freshness(self, obj):
        if not obj._last:
            return mark_safe('<span style="color:#888">sans valeur</span>')
        if _is_stale(obj):
            return mark_safe('<span style="color:#dc3c3d;font-weight:600">○ à mettre à jour</span>')
        return mark_safe('<span style="color:#0aac23;font-weight:600">● à jour</span>')

    # --- exports des valeurs au format long (réimportable) ---
    def _export(self, request, queryset, fmt):
        rows = export_rows(queryset)
        resp = render_export(rows, fmt, filename=f"indicateurs_{timezone.now():%Y%m%d}")
        if fmt == "json":
            from rest_framework.renderers import JSONRenderer
            from django.http import HttpResponse

            r = HttpResponse(JSONRenderer().render(rows), content_type="application/json")
            r["Content-Disposition"] = f'attachment; filename="indicateurs_{timezone.now():%Y%m%d}.json"'
            return r
        return resp

    @admin.action(description="Exporter les valeurs (Excel, format long)")
    def export_values_xlsx(self, request, queryset):
        return self._export(request, queryset, "xlsx")

    @admin.action(description="Exporter les valeurs (CSV, format long)")
    def export_values_csv(self, request, queryset):
        return self._export(request, queryset, "csv")

    @admin.action(description="Exporter les valeurs (JSON)")
    def export_values_json(self, request, queryset):
        return self._export(request, queryset, "json")

    @admin.action(description="Archiver (désactiver sans supprimer)", permissions=["change"])
    def archive(self, request, queryset):
        n = queryset.update(is_active=False)
        bump_data_version()  # .update() ne déclenche pas les signaux : on vide le cache de l'API nous-mêmes
        self.message_user(request, f"{n} indicateur(s) archivé(s).")

    # --- import d'un fichier de valeurs avec prévisualisation ---
    def get_urls(self):
        return [
            path("importer-valeurs/", self.admin_site.admin_view(self.import_values_view), name="metricapi_metric_import_values"),
        ] + super().get_urls()

    def import_values_view(self, request):
        # l'import peut créer des thèmes et des indicateurs, pas seulement des valeurs
        if not all(request.user.has_perm(p) for p in ("metricapi.add_metricvalue", "metricapi.add_metric", "metricapi.add_category")):
            messages.error(request, "Vous n'avez pas le droit d'importer des valeurs.")
            return HttpResponseRedirect(reverse("admin:metricapi_metric_changelist"))
        ctx = {**self.admin_site.each_context(request), "title": "Importer des valeurs d'indicateurs", "opts": self.model._meta}

        if request.method == "POST" and request.POST.get("confirm") and request.session.get("import_tmp"):
            tmp, name = request.session.pop("import_tmp"), request.session.pop("import_name", "fichier")
            if not os.path.exists(tmp):
                messages.error(request, "Le fichier n'est plus disponible : importez-le à nouveau.")
                return HttpResponseRedirect(reverse("admin:metricapi_metric_import_values"))
            try:
                with open(tmp, "rb") as fh:
                    report = import_rows(read_rows(fh, name), dry_run=False, user=request.user)
            finally:
                if os.path.exists(tmp):
                    os.remove(tmp)
            log_import(report, name, request.user)
            (messages.success if report.ok else messages.warning)(request, report.summary())
            return HttpResponseRedirect(reverse("admin:metricapi_metric_changelist"))

        form = ImportFileForm(request.POST or None, request.FILES or None)
        if request.method == "POST" and form.is_valid():
            up = form.cleaned_data["fichier"]
            suffix = os.path.splitext(up.name)[1].lower()
            if suffix not in (".xlsx", ".xlsm", ".csv"):
                messages.error(request, "Format non pris en charge : utilisez .xlsx ou .csv.")
            elif up.size > IMPORT_MAX_BYTES:
                messages.error(request, "Fichier trop volumineux (10 Mo au plus).")
            else:
                _purge_old_uploads()
                fd, tmp = tempfile.mkstemp(suffix=suffix, prefix=IMPORT_PREFIX)
                try:
                    with os.fdopen(fd, "wb") as out:
                        for chunk in up.chunks():
                            out.write(chunk)
                    with open(tmp, "rb") as fh:
                        rows = read_rows(fh, up.name, max_rows=IMPORT_MAX_ROWS)
                    report = import_rows(rows, dry_run=True, user=request.user)
                except Exception as exc:  # fichier illisible, mal encodé ou trop gros : pas d'erreur 500
                    if os.path.exists(tmp):
                        os.remove(tmp)
                    messages.error(request, f"Fichier illisible : {str(exc)[:200]}")
                else:
                    # un ancien fichier non confirmé est supprimé avant d'en garder un nouveau
                    old = request.session.get("import_tmp")
                    if old and old != tmp and os.path.exists(old):
                        os.remove(old)
                    request.session["import_tmp"], request.session["import_name"] = tmp, up.name
                    ctx.update({"report": report, "filename": up.name, "errors": report.errors[:200]})
        ctx["form"] = form
        return render(request, "admin/metricapi/metric/import_values.html", ctx)


@admin.register(MetricValue)
class MetricValueAdmin(SimpleHistoryAdmin, BaseAdmin):
    list_display = ("metric", "period", "dimension", "value", "updated_at")
    list_filter = ("metric__category", "frequency", "metric")
    search_fields = ("metric__name", "metric__slug", "dimension", "note")
    autocomplete_fields = ("metric",)
    date_hierarchy = "frequency_value"
    list_select_related = ("metric",)

    @admin.display(description="Période", ordering="frequency_value")
    def period(self, obj):
        return period_label(obj.frequency, obj.frequency_value)

    @admin.display(description="Valeur")
    def value(self, obj):
        v = obj.data.get("value") if isinstance(obj.data, dict) else None
        return v if isinstance(v, (int, float, str)) else "(structure)"


@admin.register(ImportLog)
class ImportLogAdmin(UnfoldModelAdmin):
    list_display = ("created_at", "filename", "user", "dry_run", "rows", "metrics_created", "values_created", "values_updated", "errors")
    list_filter = ("dry_run",)
    readonly_fields = [f.name for f in ImportLog._meta.fields]

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False


# ---------------------------------------------------------------- Utilisateurs
class UserResource(SafeExportMixin, resources.ModelResource):
    groupes = fields.Field(column_name="groupes")

    class Meta:
        model = User
        fields = ("id", "username", "email", "first_name", "last_name", "is_active", "is_staff", "date_joined", "last_login", "groupes")
        export_order = fields

    def dehydrate_groupes(self, user):
        return ", ".join(g.name for g in user.groups.all())


if admin.site.is_registered(User):
    admin.site.unregister(User)


@admin.register(User)
class UserAdmin(ExportActionMixin, DjangoUserAdmin, UnfoldModelAdmin):
    form = UserChangeForm
    add_form = UserCreationForm
    change_password_form = AdminPasswordChangeForm
    export_form_class = ExportForm
    resource_classes = [UserResource]
    list_display = ("username", "email", "first_name", "last_name", "roles", "is_active", "is_staff", "last_login", "date_joined")
    list_filter = ("is_active", "is_staff", "is_superuser", "groups")
    actions = ["activate", "deactivate"]

    @admin.display(description="Rôles")
    def roles(self, obj):
        return ", ".join(g.name for g in obj.groups.all()) or "—"

    def get_queryset(self, request):
        return super().get_queryset(request).prefetch_related("groups")

    # --- Pas d'élévation de privilèges : seul un super-administrateur gère les droits et les comptes de l'équipe
    PRIVILEGED_FIELDS = ("is_superuser", "is_staff", "groups", "user_permissions")

    def get_readonly_fields(self, request, obj=None):
        ro = list(super().get_readonly_fields(request, obj))
        if not request.user.is_superuser:
            ro += [f for f in self.PRIVILEGED_FIELDS if f not in ro]
        return ro

    def has_change_permission(self, request, obj=None):
        if obj is not None and not request.user.is_superuser and (obj.is_superuser or obj.is_staff):
            # un compte d'équipe (dont le sien : son e-mail reçoit les codes) ne se modifie que par un super-administrateur
            return False
        return super().has_change_permission(request, obj)

    def has_delete_permission(self, request, obj=None):
        if obj is not None and not request.user.is_superuser and (obj.is_superuser or obj.is_staff):
            return False
        return super().has_delete_permission(request, obj)

    def _manageable(self, request, queryset):
        """Comptes que le demandeur peut modifier : jamais le sien, ni ceux de l'équipe sans être super-administrateur."""
        queryset = queryset.exclude(pk=request.user.pk)
        return queryset if request.user.is_superuser else queryset.filter(is_staff=False, is_superuser=False)

    @admin.action(description="Activer les comptes sélectionnés", permissions=["change"])
    def activate(self, request, queryset):
        n = self._manageable(request, queryset).update(is_active=True)
        self.message_user(request, f"{n} compte(s) activé(s) (les comptes d'équipe sont réservés aux super-administrateurs).")

    @admin.action(description="Désactiver les comptes sélectionnés", permissions=["change"])
    def deactivate(self, request, queryset):
        n = self._manageable(request, queryset).exclude(is_superuser=True).update(is_active=False)
        self.message_user(request, f"{n} compte(s) désactivé(s) (votre compte et les comptes d'équipe protégés sont ignorés).")


# --- Page « Histoire » : jalons de la frise chronologique ---
class MilestoneResource(resources.ModelResource):
    """Mêmes colonnes que metricapi/config/jalons.csv (import et export depuis l'admin)."""

    date = fields.Field(attribute="date", column_name="date")
    titre = fields.Field(attribute="title", column_name="titre")
    categorie = fields.Field(attribute="category", column_name="categorie")
    temps_fort = fields.Field(attribute="is_highlight", column_name="temps_fort", widget=widgets.BooleanWidget())
    indicateur = fields.Field(
        attribute="metric", column_name="indicateur", widget=widgets.ForeignKeyWidget(Metric, field="slug")
    )
    description = fields.Field(attribute="description", column_name="description")
    sources = fields.Field(attribute="sources", column_name="sources")
    source_url = fields.Field(attribute="source_url", column_name="source_url")
    publie = fields.Field(attribute="is_published", column_name="publie", widget=widgets.BooleanWidget())

    class Meta:
        model = Milestone
        import_id_fields = ("date", "titre")
        fields = ("date", "titre", "categorie", "temps_fort", "indicateur", "description", "sources", "source_url", "publie")
        export_order = fields
        skip_unchanged = True


@admin.register(Milestone)
class MilestoneAdmin(UnfoldImportExport, ImportExportModelAdmin, SimpleHistoryAdmin, UnfoldModelAdmin):
    resource_classes = [MilestoneResource]
    list_display = ("date", "title", "category", "is_highlight", "metric", "is_published")
    list_display_links = ("date", "title")
    list_editable = ("is_highlight", "is_published")
    list_filter = ("category", "is_highlight", "is_published")
    search_fields = ("title", "description", "sources")
    autocomplete_fields = ("metric",)
    fieldsets = (
        (None, {"fields": ("date", "title", "description", "category", "is_highlight", "is_published")}),
        ("Sources et lien", {"fields": ("sources", "source_url", "metric")}),
    )
