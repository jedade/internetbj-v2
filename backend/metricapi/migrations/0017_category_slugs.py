"""Donne un slug unique aux thèmes (catégories) existants qui n'en ont pas."""
from django.db import migrations
from django.utils.text import slugify


def fill_slugs(apps, schema_editor):
    Category = apps.get_model("metricapi", "Category")
    used = set(Category.objects.exclude(slug__isnull=True).values_list("slug", flat=True))
    for c in Category.objects.filter(slug__isnull=True).order_by("pk"):
        base = (slugify(c.name or "") or f"theme-{c.pk}")[:100]
        slug, i = base, 2
        while slug in used:
            slug, i = f"{base}-{i}", i + 1
        used.add(slug)
        c.slug = slug
        c.save(update_fields=["slug"])


class Migration(migrations.Migration):
    dependencies = [("metricapi", "0016_roles")]
    operations = [migrations.RunPython(fill_slugs, migrations.RunPython.noop)]
