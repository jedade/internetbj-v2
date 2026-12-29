"""Retire des statistiques les mesures de débit antérieures à une date (sans rien supprimer).

Jusqu'à la version de décembre 2026, le test du site sous-estimait fortement le débit descendant
(un seul fichier de 1 Mo, unités en base 1024). Après la mise en ligne du nouveau test :

    python manage.py exclure_mesures --avant 2026-12-27            # affiche le nombre de mesures
    python manage.py exclure_mesures --avant 2026-12-27 --appliquer

Réversible : --reintegrer, ou l'action « Réintégrer dans les statistiques » de l'administration.
"""
from datetime import datetime

from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from mesureapi.constants import MEASURE_KINDS
from mesureapi.models import Measurement


class Command(BaseCommand):
    help = "Exclut des statistiques les mesures de débit antérieures à une date (réversible)."

    def add_arguments(self, parser):
        parser.add_argument("--avant", required=True, help="Date ou date et heure (UTC), ex. 2026-12-27 ou 2026-12-27T10:00")
        parser.add_argument("--appliquer", action="store_true", help="Enregistrer (sinon simulation)")
        parser.add_argument("--reintegrer", action="store_true", help="Faire l'inverse : réintégrer ces mesures")

    def handle(self, avant, appliquer=False, reintegrer=False, **opts):
        try:
            limit = timezone.make_aware(datetime.fromisoformat(avant))
        except ValueError:
            raise CommandError("Date attendue au format 2026-12-27 ou 2026-12-27T10:00 (UTC)")
        qs = Measurement.objects.filter(kind=MEASURE_KINDS.SPEED, created_at__lt=limit, is_valid=not reintegrer)
        if reintegrer:
            qs = qs.filter(download_mbps__gt=0)
        verb = "réintégrée(s)" if reintegrer else "exclue(s)"
        if not appliquer:
            self.stdout.write(f"SIMULATION : {qs.count()} mesure(s) seraient {verb}. Ajouter --appliquer pour enregistrer.")
            return
        n = qs.update(is_valid=reintegrer)
        # la carte se met à jour seule (cache de 2 minutes)
        self.stdout.write(self.style.SUCCESS(f"{n} mesure(s) {verb}."))
