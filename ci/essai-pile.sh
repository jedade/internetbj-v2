#!/usr/bin/env bash
# Démarre toute la pile avec des secrets jetables, vérifie le site, l'API et l'isolation, puis efface tout.
# Projet Docker séparé (internetbj-v2-essai) : aucune donnée réelle n'est touchée.
# SANS_BUILD=1 réutilise les images déjà construites.
set -euo pipefail
cd "$(dirname "$0")/.."
ENVF=$(mktemp)
cat > "$ENVF" <<ENV
DOMAIN=localhost
ACME_EMAIL=essai@example.org
DJANGO_SECRET_KEY=$(openssl rand -hex 48)
DJANGO_ADMIN_URL=gestion-essai/
POSTGRES_PASSWORD=$(openssl rand -hex 16)
S3_ACCESS_KEY=$(openssl rand -hex 10)
S3_SECRET_KEY=$(openssl rand -hex 20)
EMAIL_SMTP=smtp.example.org
EMAIL_USER=essai
EMAIL_PASSWORD=essai
EMAIL_FROM=essai@example.org
ENV
dc() { docker compose -p internetbj-v2-essai --env-file "$ENVF" -f docker-compose.yml -f ci/compose.essai.yml "$@"; }
fin() {
  code=$?
  if [ "$code" != 0 ]; then dc ps -a || true; dc logs --tail 60 || true; fi
  dc down -v --remove-orphans >/dev/null 2>&1 || true
  rm -f "$ENVF"
  exit "$code"
}
trap fin EXIT

if [ "${SANS_BUILD:-}" != 1 ]; then dc build; fi
dc up -d --no-build

SITE=https://localhost:18443; API=https://api.localhost:18443
c() { curl -sk --max-time 20 --resolve api.localhost:18443:127.0.0.1 "$@"; }
code() { c -o /dev/null -w '%{http_code}' "$@" || true; }
for _ in $(seq 60); do
  if [ "$(code $API/api/ping/)" = 200 ] && [ "$(code $SITE/fr)" = 200 ]; then break; fi
  sleep 2
done

ECHECS=0
verifie() { # libellé, attendu, obtenu
  if [ "$2" = "$3" ]; then echo "  ok     $1"; else echo "  ÉCHEC  $1 : attendu « $2 », obtenu « $3 »"; ECHECS=$((ECHECS + 1)); fi
}
verifie "API en ligne" 200 "$(code $API/api/ping/)"
verifie "site en ligne" 200 "$(code $SITE/fr)"
verifie "données de l'API (base migrée)" 200 "$(code $API/api/v2/communes/)"
verifie "administration à son adresse secrète" 200 "$(code -L "$API/gestion-essai/login/")"
verifie "styles de l'administration" 200 "$(code $API/static/admin/css/base.css)"
verifie "/admin/ introuvable" 404 "$(code $API/admin/)"
verifie "santé interne du site masquée" 404 "$(code $SITE/api/health)"
verifie "HTTP redirigé vers HTTPS" 308 "$(code http://localhost:18080/)"
verifie "hôte inconnu non servi" 000 "$(code --resolve pirate.test:18443:127.0.0.1 https://pirate.test:18443/)"
verifie "écriture anonyme refusée" 401 "$(code -X POST -H 'Content-Type: application/json' -d '{}' $API/api/metricvalues/)"
verifie "HSTS présent" 1 "$(c -I $SITE/fr | grep -ci '^strict-transport-security')"
PARTAGE=$(c -X POST -H "Origin: $SITE" -H 'Content-Type: application/json' -d '{"ping":1,"jitter":1,"download":1,"upload":1,"server":"essai","isp":"","city":"","country":"BJ","timestamp":"2026-01-01T00:00:00Z"}' \
  $SITE/api/speedtest/share | sed -n 's/.*"id":"\([0-9a-f-]*\)".*/\1/p')
verifie "partage d'un résultat (stockage S3)" 200 "$(code "$SITE/fr/share/$PARTAGE")"
verifie "partage demandé par un autre site refusé" 403 "$(code -X POST -H 'Origin: https://pirate.test' -H 'Content-Type: application/json' -d '{}' $SITE/api/speedtest/share)"
verifie "connexion refusée sans compte" 401 "$(code -X POST -H 'Content-Type: application/json' -d '{"username":"x","password":"x"}' $API/auth/jwt/create/)"
verifie "réglage des indicateurs" 0 "$(dc exec -T backend python manage.py configurer_indicateurs >/dev/null 2>&1; echo $?)"
for s in backend worker beat frontend; do
  verifie "$s sans droits root" non "$([ "$(dc exec -T "$s" id -u | tr -d '\r')" = 0 ] && echo oui || echo non)"
done
verifie "réseau de la base sans Internet" true "$(docker network inspect internetbj-v2-essai_donnees -f '{{.Internal}}')"
verifie "Celery répond" 0 "$(dc exec -T worker celery -A conf inspect ping -t 10 >/dev/null 2>&1; echo $?)"
verifie "contrôle de déploiement Django" 0 "$(dc exec -T backend python manage.py check --deploy --fail-level ERROR >/dev/null 2>&1; echo $?)"
[ "$ECHECS" = 0 ] || { echo "$ECHECS échec(s)"; exit 1; }
echo "Pile complète vérifiée."
