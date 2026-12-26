from django.db import migrations


def charger(apps, schema_editor):
    from mesureapi.geo import load_geojson

    Commune = apps.get_model("mesureapi", "Commune")
    for f in load_geojson()["features"]:
        p = f["properties"]
        Commune.objects.update_or_create(
            code=p["code"],
            defaults={
                "name": p["name"],
                "department": p["department"],
                "centroid_lon": p["centroid"][0],
                "centroid_lat": p["centroid"][1],
                "geometry": f["geometry"]["coordinates"],
            },
        )


class Migration(migrations.Migration):
    dependencies = [("mesureapi", "0004_communes_mesures")]
    operations = [migrations.RunPython(charger, migrations.RunPython.noop)]
