#!/usr/bin/env bash
# Première installation : crée .env (secrets générés), construit et lance tout.
# Relançable : un .env existant n'est jamais modifié.
set -euo pipefail
cd "$(dirname "$0")"

docker compose version >/dev/null 2>&1 || { echo "Docker et son plugin Compose sont requis : https://docs.docker.com/engine/install/"; exit 1; }
docker info >/dev/null 2>&1 || { echo "Docker ne répond pas : lancer ce script avec sudo ou un compte du groupe docker."; exit 1; }

demander() { # variable, question, valeur par défaut
  local rep
  while :; do
    read -rp "$2${3:+ [$3]} : " rep; rep=${rep:-${3:-}}
    if [ -z "$rep" ]; then echo "  Réponse obligatoire."
    elif [[ "$rep" == *"'"* ]]; then echo "  L'apostrophe n'est pas acceptée."
    else break; fi
  done
  printf -v "$1" '%s' "$rep"
}

if [ ! -f .env ]; then
  demander DOMAIN "Domaine du site (sans https://)" "internet.bj"
  if ! [[ "$DOMAIN" =~ ^[A-Za-z0-9.-]+$ ]]; then echo "Domaine invalide : $DOMAIN"; exit 1; fi
  demander ACME_EMAIL "E-mail de contact pour les certificats HTTPS"
  demander EMAIL_SMTP "Serveur SMTP (ex. smtp-relay.brevo.com)"
  demander EMAIL_PORT "Port SMTP" "587"
  demander EMAIL_USER "Identifiant SMTP"
  while :; do
    read -rsp "Mot de passe SMTP (non affiché) : " EMAIL_PASSWORD; echo
    if [ -n "$EMAIL_PASSWORD" ] && [[ "$EMAIL_PASSWORD" != *"'"* ]]; then break; fi
    echo "  Obligatoire et sans apostrophe."
  done
  demander EMAIL_FROM "Adresse d'expédition" "no-reply@$DOMAIN"
  TLS=True; SSL=False
  if [ "$EMAIL_PORT" = 465 ]; then TLS=False; SSL=True; fi

  umask 077
  cat > .env.tmp <<ENV
DOMAIN='$DOMAIN'
ACME_EMAIL='$ACME_EMAIL'
DJANGO_SECRET_KEY='$(openssl rand -hex 48)'
DJANGO_ADMIN_URL='gestion-$(openssl rand -hex 6)/'
POSTGRES_PASSWORD='$(openssl rand -hex 32)'
S3_ACCESS_KEY='$(openssl rand -hex 12)'
S3_SECRET_KEY='$(openssl rand -hex 32)'
EMAIL_SMTP='$EMAIL_SMTP'
EMAIL_PORT='$EMAIL_PORT'
EMAIL_USE_TLS='$TLS'
EMAIL_USE_SSL='$SSL'
EMAIL_USER='$EMAIL_USER'
EMAIL_PASSWORD='$EMAIL_PASSWORD'
EMAIL_FROM='$EMAIL_FROM'
SUPERSET_DOMAIN=
SUPERSET_USERNAME=
SUPERSET_PASSWORD=
SENTRY_DSN=
DISABLE_DOC=False
ENV
  mv .env.tmp .env
  echo "Fichier .env créé (lisible par vous seul). Gardez-en une copie en lieu sûr."
fi

lire() { sed -n "s/^$1=//p" .env | tr -d "'\"" | head -1; }
DOMAIN=$(lire DOMAIN); ADMIN=$(lire DJANGO_ADMIN_URL)
for h in "$DOMAIN" "api.$DOMAIN"; do
  getent hosts "$h" >/dev/null || echo "ATTENTION : $h n'a pas d'enregistrement DNS, son certificat HTTPS échouera."
done

docker compose config --quiet
docker compose up -d --build
docker compose ps

cat <<FIN

Installation lancée.
  Site           https://$DOMAIN
  API            https://api.$DOMAIN/api/ping/
  Administration https://api.$DOMAIN/${ADMIN%/}/

Première installation, à faire ensuite :
  docker compose exec backend python manage.py createsuperuser   (avec une adresse e-mail réelle : elle reçoit le code)
  ./scripts/init-donnees.sh [classeur.xlsx]
FIN
