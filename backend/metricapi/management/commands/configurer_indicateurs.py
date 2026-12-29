from pathlib import Path

import yaml
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from metricapi import constants
from metricapi.api_v2 import bump_data_version
from metricapi.importers import import_rows, log_import, read_rows
from metricapi.models import Category, Metric

CONFIG_DIR = Path(__file__).resolve().parents[2] / "config"
DEFAULT_CONFIG = CONFIG_DIR / "indicateurs_v2.yaml"
DEFAULT_COMPLEMENTS = CONFIG_DIR / "complements_indicateurs.csv"

CHARTS = set(constants.CHART_TYPES.values.keys())
PILLARS = {p["slug"] for p in constants.PILLARS}


class Command(BaseCommand):
    help = (
        "Applique la configuration de départ des indicateurs (thèmes, noms, chiffres clés, graphiques, "
        "seuils de santé) et importe les indicateurs complémentaires. Relancer la commande réécrit "
        "uniquement les champs présents dans le fichier de configuration."
    )

    def add_arguments(self, parser):
        parser.add_argument("--config", default=str(DEFAULT_CONFIG))
        parser.add_argument("--complements", default=str(DEFAULT_COMPLEMENTS))
        parser.add_argument("--sans-complements", action="store_true", help="Ne pas importer le CSV complémentaire")
        parser.add_argument("--dry-run", action="store_true", help="Afficher ce qui serait fait sans enregistrer")

    def handle(self, config, complements, sans_complements=False, dry_run=False, **opts):
        try:
            cfg = yaml.safe_load(Path(config).read_text(encoding="utf-8"))
        except FileNotFoundError:
            raise CommandError(f"Configuration introuvable : {config}")

        with transaction.atomic():
            themes = self._themes(cfg.get("themes", []))
            if not sans_complements and Path(complements).exists():
                with open(complements, "rb") as fh:
                    # valeurs de départ : jamais à la place d'une valeur synchronisée ou corrigée depuis
                    rep = import_rows(read_rows(fh, complements), only_create=True)
                if not dry_run:
                    log_import(rep, f"config:{Path(complements).name}")
                self.stdout.write(f"Compléments : {rep.summary()}")
                for line, msg in rep.errors:
                    self.stderr.write(f"  ligne {line} : {msg}")
            missing, n = self._metrics(cfg.get("metrics", {}), themes)
            grouped, unknown = self._groups(cfg.get("groups", {}))
            missing = sorted(set(missing) | set(unknown))
            removed = self._obsolete(cfg.get("obsolete_themes", []), themes)
            self.stdout.write(
                f"Thèmes configurés : {len(themes)} · indicateurs configurés : {n} · "
                f"indicateurs en sous-groupe : {grouped} · thèmes vides supprimés : {len(removed)}"
            )
            if missing:
                self.stderr.write(f"Indicateurs absents de la base (ignorés) : {', '.join(missing)}")
                self.stderr.write(self.style.WARNING(
                    f"ATTENTION : {len(missing)} indicateur(s) du fichier de configuration n'existent pas encore. "
                    "Importer d'abord le classeur (import_indicateurs), puis relancer configurer_indicateurs : "
                    "sans cela, ces indicateurs n'apparaîtront pas sur le site."
                ))
            if dry_run:
                transaction.set_rollback(True)
                self.stdout.write(self.style.WARNING("SIMULATION : rien n'a été enregistré."))
                return
        bump_data_version()
        self.stdout.write(self.style.SUCCESS("Configuration appliquée."))

    def _themes(self, items):
        out = {}
        for t in items:
            cat = Category.objects.filter(slug=t["slug"]).first() or Category.objects.filter(name=t["name"]).first()
            if cat is None:
                cat = Category(slug=t["slug"])
            cat.slug, cat.name = t["slug"], t["name"]
            cat.order = t.get("order", 0)
            cat.description = t.get("description", "")
            if "pillar" in t:
                if t["pillar"] not in PILLARS:
                    raise CommandError(f"{t['slug']} : domaine inconnu « {t['pillar']} »")
                cat.pillar = t["pillar"]
            cat.save()
            out[t["slug"]] = cat
        # Thèmes historiques du projet (non configurés, ordre 0) : affichés après les thèmes configurés
        Category.objects.exclude(pk__in=[c.pk for c in out.values()]).filter(order=0).update(order=100)
        return out

    def _metrics(self, items, themes):
        missing, n = [], 0
        for slug, c in items.items():
            m = Metric.objects.filter(slug=slug).first()
            if m is None:
                missing.append(slug)
                continue
            if "theme" in c:
                if c["theme"] not in themes:
                    raise CommandError(f"{slug} : thème inconnu « {c['theme']} »")
                m.category = themes[c["theme"]]
            for key, field in (("name", "name"), ("unit", "unit"), ("order", "order"),
                               ("dimension_label", "dimension_label"), ("headline", "headline_dimension")):
                if key in c:
                    setattr(m, field, c[key])
            if "chart" in c:
                if c["chart"] not in CHARTS:
                    raise CommandError(f"{slug} : graphique inconnu « {c['chart']} »")
                m.chart_type = c["chart"]
            if "featured" in c:
                m.is_featured = bool(c["featured"])
                m.featured_order = int(c["featured"]) if c["featured"] else 0
            if "health" in c:
                h = c["health"] or {}
                m.higher_is_better = h.get("higher_is_better")
                m.health_good, m.health_fair = h.get("good"), h.get("fair")
                m.health_reference = h.get("reference", "")
            m.save()
            n += 1
        return missing, n

    def _groups(self, groups):
        """Applique les sous-groupes du fichier. Ceux réglés dans l'administration pour d'autres indicateurs restent."""
        n, unknown = 0, []
        for name, slugs in (groups or {}).items():
            found = set(Metric.objects.filter(slug__in=slugs).values_list("slug", flat=True))
            unknown += [s for s in slugs if s not in found]
            n += Metric.objects.filter(slug__in=found).update(group=name)
        return n, unknown

    def _obsolete(self, names, themes):
        keep = {c.pk for c in themes.values()}
        removed = []
        for cat in Category.objects.filter(name__in=names).exclude(pk__in=keep):
            if not cat.categories.exists() and not Category.objects.filter(parent=cat).exists():
                removed.append(cat.name)
                cat.delete()
        return removed
