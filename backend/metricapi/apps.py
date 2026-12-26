from django.apps import AppConfig


class MetricapiConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "metricapi"
    verbose_name = "Données et indicateurs"

    def ready(self):
        # tell pycharm to ignore the import when run optimize import
        # noinspection PyUnresolvedReferences
        from .signals import prevent_delete_user, create_user_profile

        # écrans tiers (tâches planifiées, groupes, jetons, journal API) au style Unfold
        from .admin_thirdparty import register

        register()
