from django.core.management.base import BaseCommand, CommandError

from metricapi.importers import import_rows, log_import, read_rows


class Command(BaseCommand):
    help = (
        "Importe des indicateurs au format long (Excel : onglet Donnees_long, ou CSV). "
        "Idempotent : relancer la commande met à jour sans créer de doublons."
    )

    def add_arguments(self, parser):
        parser.add_argument("fichier", help="Chemin du fichier .xlsx ou .csv")
        parser.add_argument("--dry-run", action="store_true", help="Simuler sans rien enregistrer")
        parser.add_argument("--strict", action="store_true", help="Ne rien importer si une ligne est invalide")

    def handle(self, fichier, dry_run=False, strict=False, **opts):
        try:
            with open(fichier, "rb") as fh:
                rows = read_rows(fh, fichier)
        except FileNotFoundError:
            raise CommandError(f"Fichier introuvable : {fichier}")
        report = import_rows(rows, dry_run=dry_run, stop_on_error=strict)
        if not dry_run:
            log_import(report, fichier)
        for line, msg in report.errors[:50]:
            self.stderr.write(f"  ligne {line} : {msg}")
        if len(report.errors) > 50:
            self.stderr.write(f"  … et {len(report.errors) - 50} autres erreurs")
        self.stdout.write(self.style.SUCCESS(report.summary()) if report.ok else self.style.WARNING(report.summary()))
