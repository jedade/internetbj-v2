"""Import des jalons de l'histoire d'Internet au Bénin (page « Histoire »).

Colonnes attendues (CSV ou Excel, 1re feuille) : date, titre, categorie, temps_fort,
indicateur, description, sources, source_url. Les colonnes « jalon » et « source »
de la feuille Chronologie du classeur sont acceptées comme alias de description et sources.
L'import est idempotent : un jalon est identifié par sa date et son titre.
"""

from django.db import transaction

from metricapi.models import Metric, Milestone

CATEGORIES = {k for k, _ in Milestone.CATEGORIES}
TRUE = {"1", "oui", "yes", "true", "vrai", "x"}


def _s(row, *keys):
    for k in keys:
        v = row.get(k)
        if v is not None and str(v).strip():
            return str(v).strip()
    return ""


def import_milestones(rows, dry_run=False):
    """Crée ou met à jour les jalons. Retourne (créés, mis à jour, erreurs)."""
    created = updated = 0
    errors = []
    metrics = dict(Metric.objects.values_list("slug", "id"))
    with transaction.atomic():
        for i, row in enumerate(rows, start=2):
            date = _s(row, "date")
            description = _s(row, "description", "jalon")
            title = _s(row, "titre", "title") or description[:80].rstrip(" ,;:")
            try:
                Milestone.parse_date(date)
            except ValueError as exc:
                errors.append(f"ligne {i} : date « {date} » invalide ({exc})")
                continue
            if not description:
                errors.append(f"ligne {i} : description manquante")
                continue
            category = _s(row, "categorie", "category") or "connectivite"
            if category not in CATEGORIES:
                errors.append(f"ligne {i} : catégorie « {category} » inconnue ({', '.join(sorted(CATEGORIES))})")
                continue
            slug = _s(row, "indicateur", "metric")
            if slug and slug not in metrics:
                errors.append(f"ligne {i} : indicateur « {slug} » introuvable (lien ignoré)")
                slug = ""
            year, month = Milestone.parse_date(date)
            norm = f"{year}-{month:02d}" if month else str(year)
            _, is_new = Milestone.objects.update_or_create(
                date=norm,
                title=title,
                defaults={
                    "description": description,
                    "category": category,
                    "is_highlight": _s(row, "temps_fort", "highlight").lower() in TRUE,
                    "sources": _s(row, "sources", "source"),
                    "source_url": _s(row, "source_url"),
                    "metric_id": metrics.get(slug),
                },
            )
            created += is_new
            updated += not is_new
        if dry_run:
            transaction.set_rollback(True)
    return created, updated, errors
