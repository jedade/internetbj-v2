#!/usr/bin/env bash
# Données de départ : thèmes, indicateurs, jalons. Usage : ./scripts/init-donnees.sh [classeur.xlsx]
set -euo pipefail
FICHIER=${1:+$(realpath "$1")}
cd "$(dirname "$0")/.."
manage() { docker compose exec -T backend python manage.py "$@"; }

manage configurer_indicateurs
if [ -n "$FICHIER" ]; then
  docker compose exec -T backend sh -c 'cat > /tmp/import.xlsx && python manage.py import_indicateurs /tmp/import.xlsx; r=$?; rm -f /tmp/import.xlsx; exit $r' < "$FICHIER"
fi
manage importer_jalons
echo "Première synchronisation des sources publiques (AFRINIC, PeeringDB, Pulse, Banque mondiale)"
docker compose exec -T worker python manage.py synchroniser_sources || echo "Synchronisation incomplète : elle sera refaite par les tâches planifiées."
