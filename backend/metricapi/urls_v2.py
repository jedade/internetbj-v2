from django.urls import path

from mesureapi import api_v2 as mesures_v2
from metricapi import api_v2

app_name = "v2"

urlpatterns = [
    path("themes/", api_v2.ThemesView.as_view(), name="themes"),
    path("catalog/", api_v2.CatalogView.as_view(), name="catalog"),
    path("metrics/<slug:slug>/", api_v2.MetricDetailView.as_view(), name="metric"),
    path("series/", api_v2.SeriesView.as_view(), name="series"),
    path("years/", api_v2.YearsView.as_view(), name="years"),
    path("snapshot/", api_v2.SnapshotView.as_view(), name="snapshot"),
    path("health/", api_v2.HealthView.as_view(), name="health"),
    path("overview/", api_v2.OverviewView.as_view(), name="overview"),
    path("export/", api_v2.ExportView.as_view(), name="export"),
    path("milestones/", api_v2.MilestonesView.as_view(), name="milestones"),
    # Mesures citoyennes et carte des communes
    path("communes/", mesures_v2.CommunesView.as_view(), name="communes"),
    path("communes/locate/", mesures_v2.LocateView.as_view(), name="communes-locate"),
    path("measurements/", mesures_v2.MeasurementCreateView.as_view(), name="measurements"),
    path("map/", mesures_v2.MapView.as_view(), name="map"),
]
