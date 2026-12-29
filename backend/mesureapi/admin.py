from django.contrib import admin
from django.db.models import Count
from import_export import resources
from import_export.admin import ExportActionMixin
from unfold.admin import ModelAdmin as UnfoldModelAdmin
from unfold.contrib.import_export.forms import ExportForm

from mesureapi.models import Commune, Measurement
from metricapi.safe_export import SafeExportMixin


class MeasurementResource(SafeExportMixin, resources.ModelResource):
    """Export des mesures sans données d'identification (empreinte IP, identifiant du navigateur,
    coordonnées, compte) : la commune suffit pour les analyses."""

    class Meta:
        model = Measurement
        exclude = ("ip_hash", "client_id", "client_ref", "user", "lat", "lon", "accuracy_m")


@admin.register(Measurement)
class MeasurementAdmin(ExportActionMixin, UnfoldModelAdmin):
    export_form_class = ExportForm
    resource_classes = [MeasurementResource]
    list_display = ("measured_at", "kind", "commune", "location_source", "operator", "access_type",
                    "download_mbps", "upload_mbps", "ping_ms", "is_valid")
    list_filter = ("kind", "location_source", "country", "operator", "access_type", "is_valid", "commune__department")
    search_fields = ("commune__name", "isp", "asn", "operator", "server")
    date_hierarchy = "measured_at"
    list_editable = ("is_valid",)
    autocomplete_fields = ("commune",)
    readonly_fields = ("id", "client_ref", "created_at", "ip_hash", "client_id", "user")
    actions = ["exclude_from_stats", "include_in_stats"]

    @admin.action(description="Exclure des statistiques (mesure aberrante)", permissions=["change"])
    def exclude_from_stats(self, request, queryset):
        self.message_user(request, f"{queryset.update(is_valid=False)} mesure(s) exclue(s).")

    @admin.action(description="Réintégrer dans les statistiques", permissions=["change"])
    def include_in_stats(self, request, queryset):
        self.message_user(request, f"{queryset.update(is_valid=True)} mesure(s) réintégrée(s).")


@admin.register(Commune)
class CommuneAdmin(UnfoldModelAdmin):
    list_display = ("name", "department", "code", "measures")
    list_filter = ("department",)
    search_fields = ("name", "code", "department")
    readonly_fields = ("geometry", "centroid_lat", "centroid_lon")

    def get_queryset(self, request):
        return super().get_queryset(request).annotate(_n=Count("measurements"))

    @admin.display(description="Mesures", ordering="_n")
    def measures(self, obj):
        return obj._n
