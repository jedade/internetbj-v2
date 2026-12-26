"""Planification des mises à jour automatiques des indicateurs (django-celery-beat, heures UTC).

Les tâches restent modifiables (horaire, activation) dans l'admin : Periodic tasks.
"""
from django.db import migrations

SCHEDULES = [
    # (nom, tâche, minute, heure, jour de semaine, jour du mois)
    ("Indicateurs – AFRINIC (hebdomadaire)", "metricapi.tasks.task_sync_afrinic", "0", "3", "1", "*"),
    ("Indicateurs – PeeringDB (hebdomadaire)", "metricapi.tasks.task_sync_peeringdb", "30", "3", "1", "*"),
    ("Indicateurs – ISOC Pulse (mensuel)", "metricapi.tasks.task_sync_pulse", "0", "4", "*", "2"),
    ("Indicateurs – Banque mondiale / UIT (mensuel)", "metricapi.tasks.task_sync_banque_mondiale", "30", "4", "*", "3"),
]


def create(apps, schema_editor):
    Crontab = apps.get_model("django_celery_beat", "CrontabSchedule")
    Task = apps.get_model("django_celery_beat", "PeriodicTask")
    for name, task, minute, hour, dow, dom in SCHEDULES:
        cron, _ = Crontab.objects.get_or_create(
            minute=minute, hour=hour, day_of_week=dow, day_of_month=dom, month_of_year="*", timezone="UTC"
        )
        Task.objects.update_or_create(name=name, defaults={"task": task, "crontab": cron, "enabled": True})


def remove(apps, schema_editor):
    apps.get_model("django_celery_beat", "PeriodicTask").objects.filter(name__in=[s[0] for s in SCHEDULES]).delete()


class Migration(migrations.Migration):
    dependencies = [
        ("metricapi", "0020_featured_order"),
        ("django_celery_beat", "0018_improve_crontab_helptext"),
    ]
    operations = [migrations.RunPython(create, remove)]
