#!/usr/bin/env bash
# Sauvegarde de la base dans sauvegardes/, conservée 30 jours.
# Chaque nuit (crontab -e) : 30 2 * * * /chemin/internetbj-v2/scripts/sauvegarde.sh
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
mkdir -p sauvegardes
F="sauvegardes/internetbj_$(date +%F_%H%M).dump"
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB"' > "$F.tmp"
mv "$F.tmp" "$F"
find sauvegardes -name 'internetbj_*.dump' -mtime +30 -delete
echo "Sauvegarde : $F"
