from django.conf import settings
from django.core.exceptions import PermissionDenied
from django.db.models.signals import pre_delete, post_save
from django.dispatch import receiver

from metricapi.models import UserProfile


@receiver(post_save, sender=settings.AUTH_USER_MODEL)
def create_user_profile(sender, instance, created, **kwargs):
    if created:
        UserProfile.objects.create(user=instance)


@receiver(pre_delete, sender=settings.AUTH_USER_MODEL)
def prevent_delete_user(sender, instance, **kwargs):
    if instance.is_superuser:
        raise PermissionDenied


# --- Invalidation du cache de l'API v2 dès qu'une donnée change ---
from django.db.models.signals import post_delete  # noqa: E402

from metricapi.api_v2 import bump_data_version  # noqa: E402
from metricapi.models import Category, Metric, MetricValue, Milestone  # noqa: E402

for _model in (Category, Metric, MetricValue, Milestone):
    post_save.connect(bump_data_version, sender=_model, dispatch_uid=f"v2cache_save_{_model.__name__}")
    post_delete.connect(bump_data_version, sender=_model, dispatch_uid=f"v2cache_del_{_model.__name__}")
