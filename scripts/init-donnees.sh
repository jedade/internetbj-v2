#!/usr/bin/env bash
# Données de départ : thèmes, indicateurs, jalons. Usage : ./scripts/init-donnees.sh [classeur.xlsx]
# Classeur fourni : donnees/Indicateurs_Internet_Benin_1995-2026_v3.xlsx. Relançable sans créer de doublon.
set -euo pipefail
FICHIER=${1:+$(realpath "$1")}
cd "$(dirname "$0")/.."
manage() { docker compose exec -T backend python manage.py "$@"; }

# ordre important : configurer_indicateurs ne règle (thèmes, chiffres clés) que les indicateurs déjà en base
if [ -n "$FICHIER" ]; then
  docker compose exec -T backend sh -c 'cat > /tmp/import.xlsx && python manage.py import_indicateurs /tmp/import.xlsx; r=$?; rm -f /tmp/import.xlsx; exit $r' < "$FICHIER"
fi
echo "Première synchronisation des sources publiques (AFRINIC, PeeringDB, Pulse, Banque mondiale)"
docker compose exec -T worker python manage.py synchroniser_sources || echo "Synchronisation incomplète : elle sera refaite par les tâches planifiées."
manage configurer_indicateurs
manage importer_jalons
