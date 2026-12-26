#!/usr/bin/env bash
# Déploie un commit de main : sauvegarde, construction, vérification, retour arrière si échec.
# Appelé par GitHub Actions via une clé SSH limitée à ce script (voir README),
# ou à la main : ./scripts/deployer.sh <empreinte complète du commit>
set -euo pipefail

principal() {
  cd "$(dirname "$(realpath "${BASH_SOURCE[0]}")")/.."
  local sha=${1:-${SSH_ORIGINAL_COMMAND:-}} avant domaine
  [[ "$sha" =~ ^[0-9a-f]{40}$ ]] || { echo "Empreinte de commit attendue."; exit 2; }
  exec 9>.git/deploiement.lock
  flock -n 9 || { echo "Un déploiement est déjà en cours."; exit 1; }
  [ -f .env ] || { echo "Pas de .env : lancer d'abord ./install.sh"; exit 1; }
  git diff --quiet HEAD || { echo "Fichiers modifiés à la main sur le serveur : arrêt."; git status -s; exit 1; }

  git fetch --quiet origin main
  git merge-base --is-ancestor "$sha" origin/main || { echo "Ce commit n'est pas dans main."; exit 1; }
  avant=$(git rev-parse HEAD)
  git merge-base --is-ancestor "$avant" "$sha" || { echo "Commit plus ancien que la version en place : arrêt."; exit 1; }
  domaine=$(sed -n 's/^DOMAIN=//p' .env | tr -d "'\"")

  ./scripts/sauvegarde.sh
  if installer "$sha" && verifier "$domaine"; then
    docker image prune -f --filter label=com.docker.compose.project=internetbj-v2 >/dev/null
    echo "Déployé : $sha"
    return 0
  fi
  echo "ÉCHEC : retour à $avant (la base n'est pas ramenée en arrière ; sauvegarde dans sauvegardes/)"
  docker compose logs --tail 40 migrate backend frontend caddy || true
  installer "$avant" && verifier "$domaine" && echo "Ancienne version rétablie."
  return 1
}

installer() {
  git checkout --quiet -B main "$1" &&
    docker compose build --pull &&
    docker compose up -d --remove-orphans &&
    docker compose restart caddy   # relit le Caddyfile
}

verifier() {
  local i
  for i in $(seq 45); do
    if curl -fsS -o /dev/null --max-time 5 --resolve "api.$1:443:127.0.0.1" "https://api.$1/api/ping/" 2>/dev/null &&
      curl -fsS -o /dev/null --max-time 5 --resolve "$1:443:127.0.0.1" "https://$1/fr" 2>/dev/null; then
      return 0
    fi
    sleep 2
  done
  echo "Le site ou l'API ne répond pas après $((i * 2)) s."
  return 1
}

# tout est lu avant l'exécution : le script peut se mettre à jour lui-même
principal "$@"
exit
