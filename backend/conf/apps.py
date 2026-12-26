from rest_framework_tracking.apps import RestFrameworkTrackingConfig


class TrackingConfig(RestFrameworkTrackingConfig):
    """Le journal des requêtes garde des clés entières (ses migrations), malgré DEFAULT_AUTO_FIELD=BigAutoField."""

    default_auto_field = "django.db.models.AutoField"
