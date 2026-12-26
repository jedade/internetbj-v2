"""Rôles de la plateforme.

- « Éditeurs de données » : gèrent thèmes, indicateurs et valeurs (import/export inclus), sans toucher aux comptes.
- « Administrateurs plateforme » : tout ce qui précède + gestion des utilisateurs, des groupes et du menu.

Un compte doit aussi avoir « statut équipe » (is_staff) pour accéder à l'admin.
"""
from django.db import migrations

EDITOR = "Éditeurs de données"
ADMIN = "Administrateurs plateforme"

EDITOR_MODELS = [
    ("metricapi", "category"),
    ("metricapi", "metric"),
    ("metricapi", "metricvalue"),
    ("metricapi", "historicalmetric"),
    ("metricapi", "historicalmetricvalue"),
]
ADMIN_EXTRA_MODELS = [
    ("auth", "user"),
    ("auth", "group"),
    ("metricapi", "menu"),
    ("mesureapi", "urltest"),
]


def create_roles(apps, schema_editor):
    from django.contrib.auth.management import create_permissions

    # Les permissions ne sont créées qu'après les migrations : on force leur création ici.
    for app_config in apps.get_app_configs():
        app_config.models_module = True
        create_permissions(app_config, apps=apps, verbosity=0)
        app_config.models_module = None

    Group = apps.get_model("auth", "Group")
    Permission = apps.get_model("auth", "Permission")

    def perms(models, actions=("add", "change", "delete", "view")):
        out = []
        for app_label, model in models:
            for a in actions:
                p = Permission.objects.filter(content_type__app_label=app_label, codename=f"{a}_{model}").first()
                if p:
                    out.append(p)
        return out

    editor, _ = Group.objects.get_or_create(name=EDITOR)
    editor.permissions.set(perms(EDITOR_MODELS))

    admin, _ = Group.objects.get_or_create(name=ADMIN)
    admin.permissions.set(perms(EDITOR_MODELS + ADMIN_EXTRA_MODELS))


def remove_roles(apps, schema_editor):
    apps.get_model("auth", "Group").objects.filter(name__in=[EDITOR, ADMIN]).delete()


class Migration(migrations.Migration):
    dependencies = [
        ("metricapi", "0015_indicateurs_v2"),
        ("mesureapi", "0003_alter_urltest_state"),
        ("auth", "__latest__"),
        ("contenttypes", "__latest__"),
    ]

    operations = [migrations.RunPython(create_roles, remove_roles)]
