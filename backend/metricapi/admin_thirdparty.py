"""Écrans d'administration des applications tierces au style Unfold.

Appelé depuis MetricapiConfig.ready() : à ce moment, toutes les applications ont déjà enregistré
leurs propres écrans (django-celery-beat est chargé après metricapi), on peut donc les remplacer.
"""
from django.contrib import admin
from django.contrib.auth.admin import GroupAdmin as BaseGroupAdmin
from django.contrib.auth.models import Group
from django_celery_beat.admin import ClockedScheduleAdmin as BaseClockedScheduleAdmin
from django_celery_beat.admin import CrontabScheduleAdmin as BaseCrontabScheduleAdmin
from django_celery_beat.admin import PeriodicTaskAdmin as BasePeriodicTaskAdmin
from django_celery_beat.admin import PeriodicTaskForm, TaskSelectWidget
from django_celery_beat.models import ClockedSchedule, CrontabSchedule, IntervalSchedule, PeriodicTask, SolarSchedule
from rest_framework.authtoken.admin import TokenAdmin as BaseTokenAdmin
from rest_framework.authtoken.models import TokenProxy
from rest_framework_tracking.admin import APIRequestLogAdmin as BaseAPIRequestLogAdmin
from rest_framework_tracking.models import APIRequestLog
from unfold.admin import ModelAdmin
from unfold.widgets import UnfoldAdminSelectWidget, UnfoldAdminTextInputWidget


class UnfoldTaskSelectWidget(UnfoldAdminSelectWidget, TaskSelectWidget):
    pass


class UnfoldPeriodicTaskForm(PeriodicTaskForm):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["task"].widget = UnfoldAdminTextInputWidget()
        self.fields["regtask"].widget = UnfoldTaskSelectWidget()


class PeriodicTaskAdmin(BasePeriodicTaskAdmin, ModelAdmin):
    form = UnfoldPeriodicTaskForm
    list_display = ("name", "task", "enabled", "scheduler", "last_run_at", "total_run_count", "one_off")
    list_filter = ("enabled", "one_off", "task")
    list_editable = ("enabled",)


class CrontabScheduleAdmin(BaseCrontabScheduleAdmin, ModelAdmin):
    pass


class ClockedScheduleAdmin(BaseClockedScheduleAdmin, ModelAdmin):
    pass


class SuperuserOnly:
    """Écran réservé aux super-administrateurs, quelles que soient les permissions de groupe
    (sinon un membre d'un rôle pourrait s'ajouter des droits ou créer des jetons d'API)."""

    def has_module_permission(self, request):
        return request.user.is_active and request.user.is_superuser

    def has_view_permission(self, request, obj=None):
        return request.user.is_active and request.user.is_superuser

    def has_add_permission(self, request, *args):
        return request.user.is_active and request.user.is_superuser

    def has_change_permission(self, request, obj=None):
        return request.user.is_active and request.user.is_superuser

    def has_delete_permission(self, request, obj=None):
        return request.user.is_active and request.user.is_superuser


class GroupAdmin(SuperuserOnly, BaseGroupAdmin, ModelAdmin):
    pass


class TokenAdmin(SuperuserOnly, BaseTokenAdmin, ModelAdmin):
    pass


class APIRequestLogAdmin(SuperuserOnly, BaseAPIRequestLogAdmin, ModelAdmin):
    pass


REPLACEMENTS = [
    (PeriodicTask, PeriodicTaskAdmin),
    (CrontabSchedule, CrontabScheduleAdmin),
    (ClockedSchedule, ClockedScheduleAdmin),
    (IntervalSchedule, ModelAdmin),
    (SolarSchedule, ModelAdmin),
    (Group, GroupAdmin),
    (TokenProxy, TokenAdmin),
    (APIRequestLog, APIRequestLogAdmin),
]


def register():
    for model, model_admin in REPLACEMENTS:
        if admin.site.is_registered(model):
            admin.site.unregister(model)
        admin.site.register(model, model_admin)
