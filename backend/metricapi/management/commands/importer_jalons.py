from pathlib import Path

from django.core.management.base import BaseCommand, CommandError

from metricapi.importers import read_rows
from metricapi.milestones import import_milestones

DEFAULT = Path(__file__).resolve().parents[2] / "config" / "jalons.csv"


class Command(BaseCommand):
    help = "Importe les jalons de la page « Histoire » (par défaut metricapi/config/jalons.csv)."

    def add_arguments(self, parser):
        parser.add_argument("fichier", nargs="?", default=str(DEFAULT))
        parser.add_argument("--dry-run", action="store_true", help="Vérifier sans enregistrer")

    def handle(self, fichier, dry_run=False, **opts):
        path = Path(fichier)
        if not path.exists():
            raise CommandError(f"Fichier introuvable : {path}")
        with path.open("rb") as f:
            rows = read_rows(f, path.name)
        created, updated, errors = import_milestones(rows, dry_run=dry_run)
        for e in errors:
            self.stderr.write(self.style.WARNING(e))
        prefix = "[dry-run] " if dry_run else ""
        self.stdout.write(self.style.SUCCESS(f"{prefix}{created} jalon(s) créé(s), {updated} mis à jour, {len(errors)} erreur(s)."))
