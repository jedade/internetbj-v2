# Internet.bj v2

Site (Next.js), API (Django, Celery), PostgreSQL, Redis et stockage S3 derrière Caddy, qui gère le HTTPS.

## Installer sur le serveur

Prérequis : Ubuntu ou Debian, 4 vCPU / 8 Go de RAM conseillés, [Docker Engine et Compose](https://docs.docker.com/engine/install/), ports 80 et 443 libres (arrêter tout ancien Traefik ou Nginx).

1. **DNS** : faire pointer `internet.bj` et `api.internet.bj` vers le serveur.
2. **SMTP** : préparer les accès d'un vrai fournisseur d'e-mail. Les codes de connexion partent par e-mail et l'API refuse de démarrer sans SMTP.
3. **Lancer** :

```bash
git clone git@github.com:jedade/internetbj-v2.git && cd internetbj-v2
sudo ./scripts/securiser-serveur.sh    # pare-feu, fail2ban, mises à jour automatiques
./install.sh                           # crée .env, construit et lance tout
docker compose exec backend python manage.py createsuperuser
./scripts/init-donnees.sh classeur.xlsx   # le classeur est facultatif
```

L'adresse de l'administration est aléatoire : `install.sh` l'affiche, elle est aussi dans `.env` (`DJANGO_ADMIN_URL`).

## Au quotidien

| Besoin | Commande |
|---|---|
| Lancer ou reconstruire | `docker compose up -d --build` |
| Mettre à jour | `./scripts/sauvegarde.sh && git pull && docker compose up -d --build` |
| État, journaux | `docker compose ps`, `docker compose logs -f backend caddy` |
| Sauvegarder la base | `./scripts/sauvegarde.sh` (à mettre en cron et à copier hors du serveur) |
| Restaurer | `docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists' < fichier.dump` |
| Arrêter | `docker compose down` (**`down -v` efface toutes les données**) |

Après un changement de `DOMAIN` ou `SUPERSET_DOMAIN`, reconstruire : ces adresses sont inscrites dans le site au build. Ne pas changer `POSTGRES_PASSWORD` dans `.env` après la première installation sans le changer aussi dans la base.

## Protections en place

- Seul Caddy est exposé (80, 443) : HTTPS automatique, redirection HTTP, HSTS, en-têtes de sécurité, taille des envois limitée.
- Base, Redis et stockage S3 sur des réseaux internes, sans port publié.
- Conteneurs de l'application sans droits root, système de fichiers en lecture seule, capacités Linux retirées.
- Secrets générés sur le serveur, dans `.env` (jamais dans Git).
- Double authentification par e-mail et adresse d'administration non devinable.
- `masscan` n'est pas installé : le balayage de ports des réseaux béninois ne peut pas partir de ce serveur.

Documentation de l'API et des données : [backend/docs](backend/docs).
