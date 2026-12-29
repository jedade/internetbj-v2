"""Pays de la connexion, référence anti-doublon, et mise à l'écart des tests ratés.

Avant décembre 2026, un test interrompu était envoyé comme une mesure à 0 Mbit/s. Ces lignes ne sont
pas supprimées : elles sont seulement exclues des statistiques (is_valid = False).
"""
from django.db import migrations, models


def exclude_failed_tests(apps, schema_editor):
    Measurement = apps.get_model("mesureapi", "Measurement")
    Measurement.objects.filter(kind="speed", is_valid=True, download_mbps__lte=0).update(is_valid=False)


class Migration(migrations.Migration):
    # schéma puis données : deux transactions distinctes sous PostgreSQL
    atomic = False

    dependencies = [("mesureapi", "0005_charger_communes")]  # gitleaks:allow : nom de migration

    operations = [
        migrations.AddField(
            model_name="measurement",
            name="country",
            field=models.CharField(blank=True, default="", max_length=2, verbose_name="Pays (géoloc. IP)"),
        ),
        migrations.AddField(
            model_name="measurement",
            name="client_ref",
            field=models.UUIDField(
                blank=True, editable=False, null=True, unique=True, verbose_name="Référence de la mesure (navigateur)"
            ),
        ),
        migrations.RunPython(exclude_failed_tests, migrations.RunPython.noop),
    ]
