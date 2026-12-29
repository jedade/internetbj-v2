"""Reprend les anciens tests de débit (indicateur « speedtests ») dans le modèle Measurement.

Ces tests n'avaient que la géolocalisation IP : ils sont marqués « ip » (approximatifs).
Idempotent : un test déjà repris (même date et mêmes débits) n'est pas recréé.
"""
from django.core.management.base import BaseCommand

from mesureapi import geo
from mesureapi.constants import LOCATION_SOURCES, MEASURE_KINDS
from mesureapi.models import Measurement
from metricapi.models import MetricValue


class Command(BaseCommand):
    help = "Reprend les anciens tests de débit (indicateur speedtests) comme mesures v2."

    def handle(self, *args, **opts):
        created = 0
        for mv in MetricValue.objects.filter(metric__slug="speedtests"):
            d = mv.data or {}
            client = d.get("client") or {}
            if not isinstance(d.get("download"), (int, float)) or d["download"] <= 0:
                continue  # test sans résultat
            exists = Measurement.objects.filter(
                kind=MEASURE_KINDS.SPEED, measured_at=mv.frequency_value, download_mbps=d.get("download")
            ).exists()
            if exists:
                continue
            lat, lon = client.get("lat"), client.get("lon")
            commune = geo.commune_from_city(client.get("city") or "") or (geo.locate(lat, lon) if lat else None)
            server = d.get("server") or {}
            Measurement.objects.create(
                kind=MEASURE_KINDS.SPEED,
                measured_at=mv.frequency_value,
                commune=commune,
                lat=geo.round_coord(lat),
                lon=geo.round_coord(lon),
                location_source=LOCATION_SOURCES.IP,
                isp=(client.get("isp") or "")[:160],
                download_mbps=d.get("download"),
                upload_mbps=d.get("upload"),
                ping_ms=d.get("ping"),
                jitter_ms=d.get("jitter"),
                server=f"{server.get('name', '')} {server.get('city', '')}".strip()[:160],
                results={"legacy_metricvalue": str(mv.pk)},
            )
            created += 1
        self.stdout.write(self.style.SUCCESS(f"{created} ancien(s) test(s) repris."))
