# Mesures citoyennes et carte des communes

Les visiteurs testent leur connexion depuis la page Mesures du site. Chaque test est envoyé à l'API, rattaché à une commune et agrégé sur la carte. Code : app `mesureapi` (modèles, API, géographie) et, côté site, `src/components/measures/`, `src/lib/measure-client.ts`, `src/lib/measures-api.ts`.

## Types de mesure

| `kind` | Ce qui est mesuré (dans le navigateur) | Résultat utilisé par la carte |
|---|---|---|
| `speed` | Débit descendant et montant, ping, gigue | médiane de `download_mbps` (et `upload_mbps`, `ping_ms`) |
| `ipv6` | Adresse IPv6 joignable (`api6.ipify.org`), protocole préféré (`api64.ipify.org`) | part de `results.ipv6 = true` |
| `rpki` | Route invalide de Cloudflare joignable ou non (`invalid.rpki.cloudflare.com`, contrôle `valid.rpki…`) | part de `results.rov = true` (opérateur protégé) |
| `dns` | Domaine mal signé (`dnssec-failed.org`) refusé ou non ; DNS chiffré Cloudflare/Google joignable | part de `results.dnssec = true` |
| `web`, `access` | à venir (scan de domaine, accès aux sites, OONI) | `results.https`, `results.reachable` |

Le type `speed` mesure aujourd'hui vers le point de présence Cloudflare le plus proche, avec plusieurs connexions simultanées pendant une durée fixe. Un test sans débit descendant est un échec : il n'est ni gardé ni envoyé. Les mesures antérieures à fin décembre 2026 étaient sous-estimées : voir `python manage.py exclure_mesures`.

## Localisation

Par ordre de précision, choisi par la personne sur la page Mesures (et mémorisé dans son navigateur) :

1. `gps` : position de l'appareil (API de géolocalisation du navigateur, avec accord, **HTTPS requis**). Le serveur trouve la commune par point dans polygone (`mesureapi/geo.py`, sans PostGIS).
2. `manual` : commune choisie dans la liste.
3. `ip` : géolocalisation de l'adresse IP (ipapi.co), souvent la ville du fournisseur d'accès. Le nom de ville est rapproché d'une commune (`commune_from_city`, avec quelques quartiers connus : Godomey → Abomey-Calavi, Akpakpa → Cotonou…), sinon le point IP est localisé. Marquée « approximative ».

Les 77 communes et 12 départements viennent de geoBoundaries (domaine public), simplifiés et arrondis à 0,001° (`mesureapi/data/communes_benin.geojson`, chargés par la migration `0005_charger_communes`).

## Vie privée

- L'adresse IP n'est **pas** stockée : `ip_hash` = HMAC-SHA-256 avec un sel qui change chaque mois, utile seulement pour repérer les abus.
- Coordonnées arrondies à 0,01° (~1 km), jamais publiées ; la commune suffit à la carte.
- `client_id` : identifiant aléatoire gardé dans le navigateur (aucune donnée personnelle).
- La carte ne publie que des agrégats ; la médiane d'une commune n'apparaît qu'à partir de 3 **personnes** différentes (`MIN_MEASURES_FOR_STATS`), et chaque personne compte une fois (`client_id`, sinon empreinte de l'adresse).
- Le chiffre national ne retient que les mesures rattachées à une commune ou au pays `BJ`.
- Envoi limité à 60 mesures par heure et par IP (anonyme), 240 pour un compte connecté.

## API

| Méthode | Chemin | Rôle |
|---|---|---|
| GET | `/api/v2/communes/` | GeoJSON des communes (code, nom, département, centroïde) |
| GET | `/api/v2/communes/locate/?lat=&lon=` | commune contenant un point |
| POST | `/api/v2/measurements/` | enregistre une mesure, répond avec la commune retenue |
| GET | `/api/v2/map/?kind=speed&days=90&operator=&access=` | agrégats par commune et par opérateur, national, part des mesures localisées précisément |

Exemple d'envoi :

```json
POST /api/v2/measurements/
{"kind": "speed", "location_source": "manual", "commune": "parakou",
 "download_mbps": 18.4, "upload_mbps": 6.1, "ping_ms": 48,
 "operator": "mtn", "access_type": "mobile", "client_id": "…",
 "country": "BJ", "client_ref": "<UUID du test>"}
```

`client_ref` rend l'envoi répétable : le même test renvoyé deux fois répond 200 sans créer de doublon.

## Administration

Admin « Mesures » : filtres par type, source de localisation, opérateur, département ; action « Exclure des statistiques » pour les valeurs aberrantes (`is_valid`), export. Admin « Communes » : nombre de mesures par commune.

`python manage.py reprendre_anciens_tests` reprend les tests de l'ancien indicateur `speedtests` (géolocalisation IP), sans doublon.

## Ajouter un type de mesure

1. Backend : ajouter la valeur dans `MEASURE_KINDS` (`mesureapi/constants.py`) et la clé booléenne agrégée dans `KIND_FLAG` (`mesureapi/api_v2.py`) ; pas de migration si seul `results` est utilisé.
2. Frontend : ajouter le test dans `TESTS` (`src/components/measures/network-test.tsx`), l'activer dans `src/components/measures/measure-types.tsx` (`available: true`), l'ajouter à `KINDS` de la carte (`commune-map.tsx`) et traduire ses libellés (`measures.net.*`, `measures.types.items.*` dans `src/messages/fr.json` et `en.json`).
3. Ajouter un test dans `mesureapi/test_measurements_v2.py`.

## Ajouter un opérateur reconnu

`src/lib/operators.ts` : nom, motif reconnu dans le nom de réseau (`isp`/`org` de la géolocalisation IP), type d'accès et codes des indicateurs ARCEP correspondants (abonnements, total du marché, trafic).
