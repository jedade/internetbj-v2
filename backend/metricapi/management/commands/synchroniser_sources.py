from django.core.management.base import BaseCommand, CommandError

from metricapi.sync import afrinic, banque_mondiale, peeringdb, pulse, run

SOURCES = {m.NAME: m for m in (afrinic, peeringdb, pulse, banque_mondiale)}


class Command(BaseCommand):
    help = "Met à jour les indicateurs depuis les sources publiques : " + ", ".join(SOURCES)

    def add_arguments(self, parser):
        parser.add_argument("sources", nargs="*", help="Sources à synchroniser (toutes par défaut)")
        parser.add_argument("--dry-run", action="store_true", help="Simuler sans rien enregistrer")

    def handle(self, sources, dry_run=False, **opts):
        unknown = set(sources) - set(SOURCES)
        if unknown:
            raise CommandError(f"Source(s) inconnue(s) : {', '.join(sorted(unknown))}. Disponibles : {', '.join(SOURCES)}")
        for name in sources or SOURCES:
            try:
                report = run(SOURCES[name], dry_run=dry_run)
            except Exception as exc:  # réseau, format… : on passe à la source suivante
                self.stderr.write(self.style.ERROR(f"[{name}] échec : {exc}"))
                continue
            style = self.style.SUCCESS if report.ok else self.style.WARNING
            self.stdout.write(style(f"[{name}] {report.summary()}"))
            for _line, msg in report.errors[:20]:
                self.stderr.write(f"  {msg}")
