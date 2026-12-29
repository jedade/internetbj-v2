"""Droits des rôles sur les modèles créés après la migration 0016, et tâche d'entretien quotidienne.

Les permissions sont AJOUTÉES : les réglages faits dans l'administration sont conservés.
"""
from django.db import migrations

EDITOR = "Éditeurs de données"
ADMIN = "Administrateurs plateforme"
ALL = ("add", "change", "delete", "view")

EDITOR_EXTRA = [
    ("metricapi", "milestone", ALL),
    ("metricapi", "historicalmilestone", ("view",)),
    ("metricapi", "importlog", ("view",)),
    ("mesureapi", "measurement", ("view",)),
    ("mesureapi", "commune", ("view",)),
]
ADMIN_EXTRA = [
    ("metricapi", "milestone", ALL),
    ("metricapi", "historicalmilestone", ("view",)),
    ("metricapi", "importlog", ("view",)),
    ("mesureapi", "measurement", ("change", "view")),  # modération, sans création ni suppression
    ("mesureapi", "commune", ("view",)),
]
PURGE = "Entretien – purge des jetons et journaux (quotidien)"


def forward(apps, schema_editor):
    from django.contrib.auth.management import create_permissions

    for label in ("metricapi", "mesureapi"):
        app_config = apps.get_app_config(label)
        app_config.models_module = True
        create_permissions(app_config, apps=apps, verbosity=0)
        app_config.models_module = None

    Group = apps.get_model("auth", "Group")
    Permission = apps.get_model("auth", "Permission")
    for name, models in ((EDITOR, EDITOR_EXTRA), (ADMIN, ADMIN_EXTRA)):
        group, _ = Group.objects.get_or_create(name=name)
        for app_label, model, actions in models:
            group.permissions.add(*Permission.objects.filter(
                content_type__app_label=app_label, codename__in=[f"{a}_{model}" for a in actions]))

    Crontab = apps.get_model("django_celery_beat", "CrontabSchedule")
    Task = apps.get_model("django_celery_beat", "PeriodicTask")
    cron, _ = Crontab.objects.get_or_create(
        minute="15", hour="2", day_of_week="*", day_of_month="*", month_of_year="*", timezone="UTC")
    Task.objects.update_or_create(name=PURGE, defaults={"task": "metricapi.tasks.task_purge", "crontab": cron, "enabled": True})


def backward(apps, schema_editor):
    apps.get_model("django_celery_beat", "PeriodicTask").objects.filter(name=PURGE).delete()


class Migration(migrations.Migration):
    dependencies = [
        ("metricapi", "0025_libelles_francais"),
        ("mesureapi", "0006_pays_reference_debits_nuls"),
        ("django_celery_beat", "0018_improve_crontab_helptext"),
    ]
    operations = [migrations.RunPython(forward, backward)]
