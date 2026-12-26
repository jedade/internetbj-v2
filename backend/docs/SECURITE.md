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
| 7 | Élevé | Identifiant et mot de passe Superset lus dans des variables `NEXT_PUBLIC_*`, donc publiés dans le code du navigateur. | Hook supprimé, variables retirées ; seul le backend les lit (la route Next `/api/superset/guest-token`, ouverte à tous, a été supprimée au second passage). **Changer ce mot de passe Superset s'il a déjà été utilisé ainsi.** |
| 8 | Élevé | Base PostgreSQL avec `postgres`/`postgres` dans le fichier de production. | Identifiants obligatoires dans l'environnement, aucun port publié. |
| 9 | Moyen | Inscription, renvoi d'activation et réinitialisation du mot de passe sans limite (création de comptes en masse, bombardement d'e-mails). | 5/min et 30/h par IP sur ces actions. |
| 10 | Moyen | Cookies non marqués `Secure`, pas de HSTS ni d'en-tête `X-Forwarded-Proto` de confiance. | `HTTPS=True` : cookies sécurisés, HSTS 1 an, `SECURE_PROXY_SSL_HEADER`. |
| 11 | Moyen | Traefik transmettait les en-têtes « alias » (`X_Auth_User`…) que Django lit comme les vrais. | `--global.aliasheadersstrategy=delete`. |
| 12 | Moyen | MinIO (images de partage) publiait son API et sa console (9000/9001) avec des identifiants par défaut possibles. | Ports retirés : accès interne seulement. |
| 13 | Faible | Worker et beat Celery démarrés avec un mauvais nom d'application (aucune tâche planifiée en production). | `celery -A conf`. |
| 14 | Faible | Image de production du site impossible à construire (Node 18, pnpm 11) et sans l'URL de l'API. | Dockerfile corrigé, build vérifié. |

Vie privée des mesures (conception) : IP jamais stockée (empreinte salée), coordonnées arrondies à ~1 km, aucune mesure individuelle publiée, médiane d'une commune à partir de 3 mesures.

## 1 bis. Second passage (5 relectures : authentification, API et vie privée, déploiement, site, revue de code)

| # | Niveau | Constat | Correction |
|---|---|---|---|
| 15 | Critique | `/auth/jwt/create` **sans barre finale** tombait sur la route djoser (`^jwt/create/?`) et rendait les jetons sans code e-mail : double authentification contournée. | Routes JWT djoser retirées ; nos routes ancrées (`^…/?# Audit de sécurité Internet.bj (décembre 2026)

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
| 7 | Élevé | Identifiant et mot de passe Superset lus dans des variables `NEXT_PUBLIC_*`, donc publiés dans le code du navigateur. | Hook supprimé, variables retirées ; seul le backend les lit (la route Next `/api/superset/guest-token`, ouverte à tous, a été supprimée au second passage). **Changer ce mot de passe Superset s'il a déjà été utilisé ainsi.** |
| 8 | Élevé | Base PostgreSQL avec `postgres`/`postgres` dans le fichier de production. | Identifiants obligatoires dans l'environnement, aucun port publié. |
| 9 | Moyen | Inscription, renvoi d'activation et réinitialisation du mot de passe sans limite (création de comptes en masse, bombardement d'e-mails). | 5/min et 30/h par IP sur ces actions. |
| 10 | Moyen | Cookies non marqués `Secure`, pas de HSTS ni d'en-tête `X-Forwarded-Proto` de confiance. | `HTTPS=True` : cookies sécurisés, HSTS 1 an, `SECURE_PROXY_SSL_HEADER`. |
| 11 | Moyen | Traefik transmettait les en-têtes « alias » (`X_Auth_User`…) que Django lit comme les vrais. | `--global.aliasheadersstrategy=delete`. |
| 12 | Moyen | MinIO (images de partage) publiait son API et sa console (9000/9001) avec des identifiants par défaut possibles. | Ports retirés : accès interne seulement. |
| 13 | Faible | Worker et beat Celery démarrés avec un mauvais nom d'application (aucune tâche planifiée en production). | `celery -A conf`. |
| 14 | Faible | Image de production du site impossible à construire (Node 18, pnpm 11) et sans l'URL de l'API. | Dockerfile corrigé, build vérifié. |

Vie privée des mesures (conception) : IP jamais stockée (empreinte salée), coordonnées arrondies à ~1 km, aucune mesure individuelle publiée, médiane d'une commune à partir de 3 mesures.

). Test de non-régression. |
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

## 2. Points restants (à traiter)

| Niveau | Point | Recommandation |
|---|---|---|
| Moyen | `TokenAuthentication` (jetons DRF permanents) reste active : un jeton créé dans l'admin contourne la double authentification. | La retirer de `DEFAULT_AUTHENTICATION_CLASSES` si aucun script ne l'utilise, sinon limiter ces jetons à des comptes de service sans droits d'administration. |
| Moyen | Traefik lit le socket Docker (lecture seule, mais équivaut à un accès large à l'hôte s'il est compromis). | Passer par un proxy de socket (`tecnativa/docker-socket-proxy`, conteneurs en lecture seule). |
| Moyen | Images backend et site exécutées en `root` ; le worker a besoin de `masscan` (sockets bruts). | Utilisateur dédié pour `web` et le site ; garder `root` (ou `CAP_NET_RAW`) pour le seul worker de scan. |
| Moyen | Un import d'indicateurs crée des indicateurs **publics** par défaut. | Relire l'aperçu avant de confirmer ; option « privé par défaut » à envisager. |
| Faible | Partage de résultats de débit : taille et contenu de l'image envoyée peu contrôlés ; l'IP est affichée sur la page de partage. | Limiter à ~1 Mo, vérifier le type, ne plus afficher l'IP. |
| Faible | La page Mesures interroge des services tiers (ipify, ipapi, Cloudflare, Google DNS, ippacket) depuis le navigateur. | Le mentionner dans la page de confidentialité. |
| Faible | CSP sans `script-src` / `connect-src` (les tests de débit contactent de nombreux serveurs). | Les ajouter après inventaire des domaines contactés. |
| Faible | Image du site en Node 20 (fin de support avril 2026). | Passer à Node 22 LTS et vérifier le build. |
| Moyen | Le journal des requêtes (`rest_framework_tracking`) garde adresses IP et contenus des requêtes de l'API v1, sans durée de conservation. | Purger au-delà de 90 jours (tâche planifiée) ou désactiver. |
| Moyen | Les codes de connexion partent par SMTP : la sécurité dépend de la boîte e-mail. | Compte SMTP dédié avec mot de passe d'application, SPF/DKIM/DMARC sur le domaine d'envoi. Prévoir plus tard une application d'authentification (TOTP) ou des clés d'accès pour les administrateurs. |
| Faible | `task_bj_ip_asn` (masscan) balaie des réseaux tiers. | Ne l'activer qu'avec accord écrit et une liste de réseaux autorisés. |
| Faible | Texte HTML de la fenêtre de bienvenue injecté avec `dangerouslySetInnerHTML` (contenu des fichiers de traduction, donc maîtrisé). | Passer à `t.rich()` si ce texte devient modifiable par des tiers. |
| Faible | Redis sans mot de passe (réseau interne uniquement). | Ajouter `requirepass` si d'autres services rejoignent le réseau. |
| Faible | Sauvegardes : procédure documentée mais pas encore automatisée ni testée. | Cron `pg_dump` chiffré, copie hors du VPS, restauration testée chaque trimestre. |

## 3. Dépendances

Mise à jour complète en décembre 2026 : backend Python 3.13, Django 6.0.11, DRF 3.18, Celery 5.7, PostgreSQL 18 ; site Next.js 16.5, React 19.3, TypeScript 6, ESLint 10.

- `pnpm audit` (site) : aucune vulnérabilité connue.
- `pip-audit` (backend) : avant mise à jour, 12 vulnérabilités dans `urllib3` 1.26, bloqué par `pyppeteer` (abandonné). `pyppeteer` remplacé par Playwright, `urllib3` passé en 2.8 ; résultat après mise à jour dans le message de commit.
- Bibliothèques abandonnées retirées : `django-extended-choices` (remplacé par `metricapi/choices.py`), `pyppeteer`, `pyppeteer-stealth`, `ipaddress` (doublon du module standard).
- Contraintes connues : Django reste en 6.0.x tant que django-celery-beat ne prend pas en charge 6.1 ; TypeScript reste en 6.0 tant que typescript-eslint ne prend pas en charge la version 7.

## 4. Avant la mise en ligne

- [ ] `DJANGO_SECRET_KEY`, `POSTGRES_PASSWORD`, `ACME_EMAIL`, `DJANGO_ADMIN_URL` définis (secrets longs et aléatoires), `HTTPS=True`, `CSRF_TRUSTED_ORIGINS=https://internet.bj`.
- [ ] SMTP réel configuré (`EMAIL_SMTP`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASSWORD`, `EMAIL_FROM`) et testé : sans e-mail, plus personne ne peut se connecter.
- [ ] Chaque compte administrateur a une adresse e-mail valide.
- [ ] Mot de passe Superset changé.
- [ ] Ports 5432, 6379, 8000, 3000, 8080, 9000, 9001 fermés au public (`ss -tlnp`).
- [ ] Sauvegarde et restauration testées.
