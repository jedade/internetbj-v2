from abc import abstractmethod, ABC
from datetime import datetime
from typing import Dict

from django.core.cache import cache
from django.utils import timezone

from metricapi.importers import period_start
from metricapi.models import Metric
from metricapi.scripts import logger
from metricapi.scripts.utils import get_frequency_cache_data, MetricDescription


class DataCollectionScriptBase(ABC):
    """
    Base class that should be inherited by data collection scripts
    The main method is collect_and_save data.
    It fetches data using self.collect_data and then call self.save_data to save the collected metric while ensuring that
    the saving happen only  than needed. It set a key into redis cache to make sure that we do not save more than
    once the values collected if we are in the same frequency_value
    """

    context: Dict = {}

    def __init__(self):
        self.context = {}

    def save_data(self, *args, **kwargs):
        METRICS_SLUG_MAPPING = self.get_mappings()

        # the frequency at which we should save the data of the current script
        frequency = self.get_script_frequency()
        script_cache_name = self.get_cache_name()

        # mois des données enregistrées (et non du jour d'exécution) : un rattrapage a sa propre clé
        current_freq_mapping_cache_data = get_frequency_cache_data(frequency, self.context.get("save_date"))
        key_timeout = current_freq_mapping_cache_data.timeout

        for item in METRICS_SLUG_MAPPING.values():
            filler = item.filler
            if not hasattr(self, filler):
                continue

            metric_slug = item.slug
            metric = Metric.objects.filter(slug=metric_slug).first()

            if metric is None and metric_slug != "*":
                logger.error(f"No metric with {metric_slug} as slug")
                continue

            key_name = f"{script_cache_name}-{metric_slug}-{frequency}-{current_freq_mapping_cache_data.date}"

            if cache.get(key_name):
                logger.info(f"{metric_slug} values are already saved. skipping it ...")
                continue

            cache.set(key_name, True, key_timeout)
            try:
                result = getattr(self, filler)(metric)
            except Exception:
                # sans cela, le mois resterait marqué « fait » et la valeur ne serait jamais collectée
                cache.delete(key_name)
                logger.exception(f"{metric_slug} : échec de la collecte")
                continue

            if result:
                logger.info(f"{metric.name} value saved")
            else:
                logger.error(f"{metric.name} save failed")
                # we do not want to keep the key il the save failed
                cache.delete(key_name)

    @abstractmethod
    def collect_data(self, *args, **kwargs):
        pass

    @abstractmethod
    def get_mappings(self) -> Dict[str, MetricDescription]:
        """
        The mapping helps to identify the method to call to harvest the
        metricvalues and the related metric of the values
        """
        pass

    def get_cache_name(self) -> str:
        return self.__class__.__name__

    @abstractmethod
    def get_script_frequency(self) -> str:
        pass

    def collect_and_save_data(self, *args, **kwargs):
        try:

            self.collect_data(*args, **kwargs)
            self.save_data(*args, **kwargs)
        except ValueError as e:
            logger.exception(e)

    def get_script_save_date(self, save_date):
        if save_date is None:
            save_date = timezone.now()
        else:
            try:
                save_date = datetime.fromisoformat(save_date)
                logger.info(f"Received {save_date.isoformat()} as save date")
            except ValueError as e:
                raise e

        if timezone.is_naive(save_date):
            save_date = timezone.make_aware(save_date)
        # collectes mensuelles : datées du 1er du mois, comme les imports
        return period_start(self.get_script_frequency(), save_date)
