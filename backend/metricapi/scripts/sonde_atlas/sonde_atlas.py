import json
from collections import OrderedDict
from typing import Dict

import numpy as np
import requests

from metricapi.constants import FREQUENCIES
from metricapi.models import MetricValue
from metricapi.scripts import logger
from metricapi.scripts.base import DataCollectionScriptBase, MetricDescription


class SondeAtlasDataCollector(DataCollectionScriptBase):
    def get_script_frequency(self):
        return FREQUENCIES.MONTH

    def get_mappings(self) -> Dict[str, MetricDescription]:
        # the order of the list is important if a filler needs data saved by another filler

        elmts = [
            [
                "sonde_atlas",
                MetricDescription(slug="sonde_atlas", filler="sonde_atlas"),
            ],
            [
                "sonde_atlas_stat",
                MetricDescription(slug="sonde_atlas_stat", filler="sonde_atlas_stat"),
            ],
        ]
        return OrderedDict(elmts)

    def sonde_atlas(self, metric) -> bool:
        sonde_data = self.context.get("atlas_sonde", None)
        save_date = self.context.get("save_date")

        if not sonde_data:
            logger.error("Unable to save sonde data as it was not found in context")
            return False

        MetricValue.objects.create(
            metric=metric,
            frequency=FREQUENCIES.MONTH,
            frequency_value=save_date,
            data={"value": sonde_data},
        )
        return True

    def sonde_atlas_stat(self, metric) -> bool:
        sonde_data = self.context.get("atlas_sonde")
        save_date = self.context.get("save_date")

        if not sonde_data:
            logger.error(
                "Unable to save sonde data stat as it was not found in context"
            )
            return False

        state = []
        total_count = len(sonde_data)

        for sonde in sonde_data:
            state.append(sonde["status"]["name"])

        state = np.array(state)
        status, count = np.unique(state, return_counts=True)

        data = {}
        data["Total"] = total_count

        for i, sonde_status in enumerate(status):
            data[sonde_status] = int(count[i])

        MetricValue.objects.create(
            metric=metric,
            frequency=FREQUENCIES.MONTH,
            frequency_value=save_date,
            data={"value": data},
        )

        return True

    def collect_data(self, *args, **kwargs):
        save_date = self.get_script_save_date(kwargs.get("save_date"))

        atlas_sonde = collect_atlas_sonde_data()

        self.context = {
            "atlas_sonde": atlas_sonde,
            "save_date": save_date,
        }

        logger.debug("Collected atlas sonde data")


def collect_atlas_sonde_data():
    """Toutes les sondes RIPE Atlas du Bénin (l'API répond page par page)."""
    url = "https://atlas.ripe.net/api/v2/probes/?country_code__in=BJ&page_size=100"
    probes = []
    for _page in range(50):
        response = requests.get(url, timeout=30)
        if response.status_code != 200:
            raise ValueError(f"RIPE Atlas : statut {response.status_code}")
        data = json.loads(response.content)
        probes += data.get("results") or []
        url = data.get("next")
        if not url:
            break
        if not url.startswith("https://atlas.ripe.net/"):
            raise ValueError("RIPE Atlas : page suivante inattendue")
    return probes
