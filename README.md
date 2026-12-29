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
./scripts/init-donnees.sh donnees/Indicateurs_Internet_Benin_1995-2026_v3.xlsx
```

L'adresse de l'administration est aléatoire : `install.sh` l'affiche, elle est aussi dans `.env` (`DJANGO_ADMIN_URL`).

## Au quotidien

| Besoin | Commande |
|---|---|
| Lancer ou reconstruire | `docker compose up -d --build` |
| Mettre à jour | `git fetch && ./scripts/deployer.sh $(git rev-parse origin/main)` (sauvegarde et retour arrière compris) |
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

## Sécurité et déploiement automatiques

À chaque push et pull request, puis chaque lundi, le workflow [Sécurité et déploiement](.github/workflows/securite.yml) contrôle :

| Contrôle | Outil |
|---|---|
| Secrets dans le code et tout l'historique | Gitleaks |
| Failles dans le code Python et TypeScript | Semgrep |
| Dockerfiles, scripts, workflows | Trivy, ShellCheck, zizmor |
| Failles connues des dépendances | pip-audit, pnpm audit |
| Failles corrigibles dans les images | Trivy |
| Tests, migrations, types, lint | pytest, Django, tsc, ESLint, Vitest |
| Pile complète démarrée et vérifiée | [ci/essai-pile.sh](ci/essai-pile.sh) |

Un seul contrôle rouge bloque le déploiement. Dependabot propose les mises à jour chaque semaine.

Essayer la pile sur son poste, sans toucher aux données réelles : `./ci/essai-pile.sh`.

### Activer le déploiement automatique

Il est désactivé par défaut. Après une première installation réussie avec `install.sh` :

1. **Accès du serveur au dépôt** : sur le serveur, créer une clé (`ssh-keygen -t ed25519`) et l'ajouter dans GitHub, *Settings > Deploy keys*, **sans** droit d'écriture.
2. **Accès de GitHub au serveur** : créer une seconde clé sans phrase de passe, réservée à cet usage (`ssh-keygen -t ed25519 -N "" -f deploiement`), et ajouter sa partie publique dans `~/.ssh/authorized_keys` du serveur, limitée au seul script de déploiement :

   ```
   restrict,command="/chemin/internetbj-v2/scripts/deployer.sh" ssh-ed25519 AAAA... github-deploiement
   ```

3. **Secrets GitHub** (*Settings > Secrets and variables > Actions*) :

   | Secret | Valeur |
   |---|---|
   | `DEPLOY_HOST`, `DEPLOY_USER` | adresse et utilisateur du serveur (membre du groupe `docker`) |
   | `DEPLOY_SSH_KEY` | contenu du fichier `deploiement` (à effacer ensuite du poste) |
   | `DEPLOY_KNOWN_HOSTS` | résultat de `ssh-keyscan -t ed25519 <serveur>`, dont l'empreinte a été comparée sur le serveur à `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub` |

4. **Variables** (même page) : `DEPLOIEMENT_ACTIF` = `true`, et `DEPLOY_PORT` si SSH n'écoute pas sur 22.

Chaque déploiement sauvegarde la base, construit, vérifie le site et l'API, et revient à la version précédente en cas d'échec. La base, elle, n'est pas ramenée en arrière : la sauvegarde est dans `sauvegardes/`. Pour tout arrêter, passer `DEPLOIEMENT_ACTIF` à `false`.
