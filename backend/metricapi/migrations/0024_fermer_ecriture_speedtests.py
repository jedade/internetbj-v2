from django.db import migrations


def fermer(apps, schema_editor):
    # Les tests de débit passent désormais par /api/v2/measurements/ (mesureapi.Measurement) :
    # l'ancien indicateur n'accepte plus d'écriture anonyme.
    apps.get_model("metricapi", "Metric").objects.filter(slug="speedtests").update(allow_arbitrary_write=False)


class Migration(migrations.Migration):
    dependencies = [("metricapi", "0023_pillars_groups")]
    operations = [migrations.RunPython(fermer, migrations.RunPython.noop)]
