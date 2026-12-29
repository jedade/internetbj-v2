# Audit de sécurité Internet.bj (décembre 2026)

Portée : backend Django (`backend.internet.bj`), site Next.js (`front.internet.bj`), configuration de production (Docker, Traefik), données personnelles des mesures. Méthode : relecture du code et de la configuration, essais des parcours de connexion, analyse des dépendances (`pip-audit`, `pnpm audit`).

Niveaux : **Critique** (exploitable à distance, impact fort), **Élevé**, **Moyen**, **Faible**.

## 1. Constats corrigés

| # | Niveau | Constat | Correction |
|---|---|---|---|
| 1 | Critique | `settings.py` imposait une clé secrète « django-insecure… » écrite en dur, après la configuration : toute instance utilisait la même clé (signatures de sessions, jetons de réinitialisation, empreinte des IP). | Clé lue dans `DJANGO_SECRET_KEY`, sinon `local_settings.py` ; avertissement au démarrage si elle manque. **Changer la clé en production.** |
| 2 | Critique | HTTPS désactivé (Let's Encrypt commenté), tableau de bord Traefik ouvert (`api.insecure`, port 8080), API publiée en clair sur le port 8000. | Traefik v3 : redirection HTTP → HTTPS, certificats Let's Encrypt, tableau de bord fermé, ports 80/443 seulement ; HSTS, nosniff, frame deny, Referrer/Permissions-Policy. |
| 3 | Élevé | Administration à l'adresse standard `/admin/`, protégée par un simple mot de passe. | Adresse configurable (`DJANGO_ADMIN_URL`), `/admin/` en 404, connexion en deux étapes avec code e-mail. |
| 4 | Élevé | Connexion au site par mot de passe seul (jetons JWT valables 24 h). | Code à 6 chiffres par e-mail (usage unique, 10 min, 5 essais, empreinte HMAC seulement), jeton d'accès 1 h, 10 tentatives/min. |
| 5 | Élevé | DRF sans permission par défaut : toute vue sans `permission_classes` acceptait l'écriture anonyme. Le scan de domaine (`/api/mesures/url-test/`) était ouvert à tous et fait contacter une adresse par le serveur (risque SSRF, abus). | `IsAuthenticatedOrReadOnly` par défaut ; scan réservé aux comptes connectés, 20/h. |
| 6 | Élevé | L'indicateur `speedtests` acceptait des écritures anonymes (falsification des mesures). | Fermé (migration 0024) ; les mesures passent par `/api/v2/measurements/` (validation, limite 60/h, IP non stockée). |
| 7 | Élevé | Identifiant et mot de passe Superset lus dans des variables `NEXT_PUBLIC_*`, donc publiés dans le code du navigateur. | Hook supprimé, variables retirées ; seul le backend les lit (la route Next `/api/superset/guest-token`, ouverte à tous, a été supprimée au second passage). |
| 8 | Élevé | Base PostgreSQL avec `postgres`/`postgres` dans le fichier de production. | Identifiants obligatoires dans l'environnement, aucun port publié. |
| 9 | Moyen | Inscription, renvoi d'activation et réinitialisation du mot de passe sans limite (création de comptes en masse, bombardement d'e-mails). | 5/min et 30/h par IP sur ces actions. |
| 10 | Moyen | Cookies non marqués `Secure`, pas de HSTS ni d'en-tête `X-Forwarded-Proto` de confiance. | `HTTPS=True` : cookies sécurisés, HSTS 1 an, `SECURE_PROXY_SSL_HEADER`. |
| 11 | Moyen | Traefik transmettait les en-têtes « alias » (`X_Auth_User`…) que Django lit comme les vrais. | `--global.aliasheadersstrategy=delete`. |
| 12 | Moyen | MinIO (images de partage) publiait son API et sa console (9000/9001) avec des identifiants par défaut possibles. | Ports retirés : accès interne seulement. |
| 13 | Faible | Worker et beat Celery démarrés avec un mauvais nom d'application (aucune tâche planifiée en production). | `celery -A conf`. |
| 14 | Faible | Image de production du site impossible à construire (Node 18, pnpm 11) et sans l'URL de l'API. | Dockerfile corrigé, build vérifié. |

Vie privée des mesures (conception) : IP jamais stockée (empreinte salée), coordonnées arrondies à ~1 km, aucune mesure individuelle publiée, médiane d'une commune à partir de 3 personnes.

## 1 bis. Second passage (5 relectures : authentification, API et vie privée, déploiement, site, revue de code)

| # | Niveau | Constat | Correction |
|---|---|---|---|
| 15 | Critique | `/auth/jwt/create` **sans barre finale** tombait sur la route djoser (`^jwt/create/?`) et rendait les jetons sans code e-mail : double authentification contournée. | Routes JWT djoser retirées ; nos routes ancrées (`^…/?$`). Test de non-régression. |
| 16 | Élevé | Un compte « Administrateurs plateforme » pouvait se donner `is_superuser` ou modifier un super-administrateur. | Champs de droits en lecture seule et comptes d'administrateurs intouchables pour les non-super-administrateurs ; groupes, jetons et journal API réservés aux super-administrateurs. |
| 17 | Élevé | Code e-mail : compteur d'essais non atomique, nouveau code à chaque connexion (essais illimités en pratique). | Un seul code actif par compte, compteurs atomiques, 5 codes/h, blocage après 10 échecs/h ; renvoi par jeton de défi (`/auth/jwt/resend-code/`). |
| 18 | Élevé | Le site gardait le **mot de passe** en mémoire pendant l'étape du code (pour le renvoi). | Renvoi par jeton de défi, défi effacé à la fermeture et à la déconnexion. |
| 19 | Élevé | Jetons de rafraîchissement non révocables, adresse e-mail modifiable par l'API (prise de compte via « mot de passe oublié »). | Rotation + liste noire (`token_blacklist`), e-mail en lecture seule. |
| 20 | Élevé | Connexion admin sans limite d'essais. | 10 échecs / 15 min par IP, 20 / h par identifiant. |
| 21 | Élevé | API v1 : indicateurs privés lisibles par tout compte ; la permission lisait le corps des requêtes GET (erreur 500). | Non-administrateurs : indicateurs publics et actifs seulement ; corps jamais lu en lecture. |
| 22 | Moyen | API v2 : clés de cache ambiguës (`None` = « None »), pas de limite de débit, `days` sans borne (500), opérateur en texte libre, export CSV/XLSX sujet à l'injection de formules. | Clés hachées, limites (300/min, export 20/min, carte 120/min), listes fermées, cellules `= + - @` neutralisées. |
| 23 | Moyen | Scan de domaine : paramètre concaténé dans l'URL, cibles internes acceptées. | Nom de domaine public obligatoire, paramètre encodé. |
| 24 | Moyen | Vie privée des mesures : coordonnées exactes envoyées par le navigateur, fausse position « Cotonou » en cas d'échec, date de mesure libre, date de dernière mesure sous le seuil, export admin avec empreinte IP et coordonnées. | Arrondi à 0,01° dans le navigateur, aucune position inventée, date bornée, seuil respecté, export sans données d'identification, sel d'empreinte mensuel. |
| 25 | Moyen | `/api/health/` public (détail de l'infrastructure). | Réservé aux administrateurs ; `/api/ping/` pour Traefik. |
| 26 | Moyen | Production possible avec une clé faible, sans double authentification ou à l'adresse admin par défaut. | Démarrage refusé dans ces cas (`HTTPS=True`). |
| 27 | Moyen | Sentry recevait corps de requêtes (mots de passe, codes) et identité. | `data_collection` : ni corps ni identité. |
| 28 | Moyen | Déploiement : `pip install poetry` avalé par une barre oblique finale, `poetry.lock` non copié, PostgreSQL 14 (incompatible Django 6), MinIO `minioadmin` par défaut, jeton GitHub visible dans la liste des processus, journaux gunicorn en debug, IP des visiteurs dans les journaux Traefik, `.env*` copiés dans les images. | Corrigés (voir `DEPLOIEMENT.md`). |
| 29 | Faible | En-têtes du site : pas de CSP ni de Permissions-Policy ; liens `source_url` non vérifiés ; test DNSSEC faux (domaine témoin hors service). | CSP (cadres, base, objets, formulaires), Permissions-Policy, HSTS ; liens http(s) seulement ; paire témoin `sigok`/`sigfail.ippacket.stream`. |

## 1 ter. Troisième passage (audit OWASP Top 10 et revue de code, 26 décembre 2026)

| # | Niveau | Constat | Correction |
|---|---|---|---|
| 30 | Élevé | Production possible sans `HTTPS=True` : aucun contrôle au démarrage. | Contrôles actifs dès que `ENVIRONMENT` n'est pas un environnement de développement. |
| 31 | Élevé | Liens d'activation et de réinitialisation construits avec l'hôte de la requête. | Toujours `FRONTEND_URL`. |
| 32 | Élevé | Jetons encore valables après un changement de mot de passe ; déconnexion sans effet côté serveur. | Jetons liés au mot de passe, `/auth/jwt/logout/` avec liste noire. |
| 33 | Élevé | Jeton de rafraîchissement dans `localStorage`, lisible par un script injecté. | Cookie `HttpOnly`, `SameSite=Lax`, limité à `/auth/jwt/`, accepté seulement avec un en-tête propre au site ; jeton d'accès en mémoire. |
| 34 | Élevé | Import et export de l'admin ouverts à toute l'équipe, API v1 modifiable avec le seul statut équipe. | Permissions Django par rôle partout. |
| 35 | Moyen | Inscription révélant les comptes existants ; blocage de l'admin déclenchable à distance. | Réponse identique dans tous les cas ; compteurs par (identifiant, IP). |
| 36 | Moyen | Corps de requête non bornés, aucune limite par défaut, IPv6 comptée par adresse. | 1 Mo (12 Mo pour l'admin) dans Django et Traefik, 300/min par défaut, IPv6 comptée par /64. |
| 37 | Moyen | Mesures : une personne pouvait fixer la médiane d'une commune ; connexions étrangères comptées comme nationales. | Une voix par personne, seuil de 3 personnes distinctes, pays pris en compte. |
| 38 | Moyen | Jeton Superset donné sans connexion. | Compte requis. |
| 39 | Moyen | Jetons d'API permanents contournant le code e-mail. | Désactivés par défaut (`ALLOW_API_TOKENS`). |
| 40 | Moyen | CI : actions non figées, déploiement possible depuis une branche contenant « refs/heads/main », jeton dans la ligne de commande. | Actions figées par empreinte, égalité stricte, jeton par l'environnement, audit des dépendances. |
| 41 | Moyen | Aucune trace des échecs de connexion. | Journal `security` (sans mot de passe ni code). |
| 42 | Faible | Chrome téléchargé sans vérification dans l'image ; Swagger chargé en « latest ». | Chromium des dépôts Debian (signés) ; versions figées. |
| 43 | Faible | Synchronisations : une liste vide de PeeringDB écrivait des zéros, échecs non tracés. | Valeurs vides ignorées, échecs dans le journal des imports, verrou. |

Tests de non-régression : `metricapi/tests/test_audit_2026_12.py`, `metricapi/tests/test_user.py`, `mesureapi/test_measurements_v2.py`.

## 2. Points restants (à traiter)

| Niveau | Point | Recommandation |
|---|---|---|
| Élevé | Mots de passe d'anciennes installations (services et comptes de test). | Ne jamais les réutiliser : en choisir de nouveaux à l'installation. |
| Moyen | Traefik lit le socket Docker (équivaut à un accès large à l'hôte s'il est compromis). | Proxy de socket (`tecnativa/docker-socket-proxy`), à essayer en préproduction. |
| Moyen | Image backend exécutée en `root` : `masscan` a besoin de sockets bruts et les dossiers montés appartiennent à root. | `no-new-privileges` et réglages en lecture seule sont en place ; créer un utilisateur dédié pour `web` après avoir changé le propriétaire des dossiers montés. |
| Moyen | Un import d'indicateurs crée des indicateurs **publics** par défaut. | Relire l'aperçu avant de confirmer. |
| Moyen | Les codes de connexion partent par e-mail : la sécurité dépend de la boîte. | SPF/DKIM/DMARC ; plus tard TOTP ou clés d'accès pour les administrateurs. |
| Faible | CSP avec `'unsafe-inline'` pour les scripts (exigé par le rendu statique de Next.js). | Nonces si le site passe en rendu dynamique. |
| Faible | `task_bj_ip_asn` (masscan) balaie des réseaux tiers. | Ne l'activer qu'avec accord écrit et une liste de réseaux autorisés. |
| Faible | Redis sans mot de passe (réseau interne uniquement). | Ajouter `requirepass` si d'autres services rejoignent le réseau. |
| Faible | Sauvegardes : script documenté, restauration pas encore testée. | Restauration testée chaque trimestre, copie chiffrée hors du VPS. |

## 3. Dépendances

Mise à jour complète en décembre 2026 : backend Python 3.13, Django 6.0.11, DRF 3.18, Celery 5.7, PostgreSQL 18 ; site Next.js 16.5, React 19.3, TypeScript 6, ESLint 10.

- `pnpm audit` (site) : aucune vulnérabilité connue.
- `pip-audit` (backend) : avant mise à jour, 12 vulnérabilités dans `urllib3` 1.26, bloqué par `pyppeteer` (abandonné). `pyppeteer` remplacé par Playwright, `urllib3` passé en 2.8 ; résultat après mise à jour dans le message de commit.
- Bibliothèques abandonnées retirées : `django-extended-choices` (remplacé par `metricapi/choices.py`), `pyppeteer`, `pyppeteer-stealth`, `ipaddress` (doublon du module standard).
- Contraintes connues : Django reste en 6.0.x tant que django-celery-beat ne prend pas en charge 6.1 ; TypeScript reste en 6.0 tant que typescript-eslint ne prend pas en charge la version 7.

## 4. Avant la mise en ligne

- [ ] `DJANGO_SECRET_KEY`, `POSTGRES_PASSWORD`, `ACME_EMAIL`, `DJANGO_ADMIN_URL`, `FRONTEND_URL`, `ALLOWED_HOSTS`, `CORS_ORIGINS` définis (secrets longs et aléatoires), `HTTPS=True`, `CSRF_TRUSTED_ORIGINS=https://internet.bj`.
- [ ] SMTP réel configuré (`EMAIL_SMTP`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASSWORD`, `EMAIL_FROM`) et testé : sans e-mail, plus personne ne peut se connecter.
- [ ] Chaque compte administrateur a une adresse e-mail valide.
- [ ] Mot de passe Superset changé.
- [ ] Ports 5432, 6379, 8000, 3000, 8080, 9000, 9001 fermés au public (`ss -tlnp`).
- [ ] Sauvegarde et restauration testées.
