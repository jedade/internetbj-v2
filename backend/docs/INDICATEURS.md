# Indicateurs Internet.bj — exploitation

## Mettre en place une base (première fois)

```bash
python manage.py migrate
python manage.py import_indicateurs Indicateurs_Internet_Benin_1995-2026_v3.xlsx   # classeur de référence
python manage.py synchroniser_sources                                           # sources automatiques
python manage.py configurer_indicateurs                                         # thèmes, chiffres clés, santé
python manage.py importer_jalons                                                # page Histoire
```

L'ordre compte : `configurer_indicateurs` ne règle que les indicateurs déjà en base. Le relancer après chaque import du classeur.

Chaque commande accepte `--dry-run` (simulation, rien n'est enregistré) et peut être relancée sans créer de doublons.

## Ajouter ou mettre à jour un indicateur

**Depuis l'admin** (`<DJANGO_ADMIN_URL>/metricapi/metric/`, rôle « Éditeurs de données ») :
- *Importer des valeurs (Excel / CSV)* : fichier au format long, prévisualisation puis confirmation.
  Colonnes : `theme, code, indicateur, unite, periode, type_periode, valeur, source, note`
  (+ facultatif `dimension`, `source_url`, `description`). Périodes : `2024`, `2025-T3`, `2026-07`, `2026-07-15`,
  ou une date Excel. La `note` reste attachée à la valeur ; `description` renseigne l'indicateur.
  Une ligne dont la dimension est ambiguë est rejetée avec une explication, sans créer de série parallèle.
- Ou saisie directe sous l'indicateur (tableau des valeurs).
- Réglages d'affichage : unité, source, graphique suggéré, chiffre clé (+ rang), seuils de santé.

Un export « format long » (action *Exporter les valeurs*) est réimportable tel quel : on peut
exporter, corriger dans Excel puis réimporter.

**Depuis la configuration** : `metricapi/config/indicateurs_v2.yaml` (thèmes, noms, chiffres clés,
graphiques, seuils) et `metricapi/config/complements_indicateurs.csv` (valeurs ponctuelles).
`configurer_indicateurs` réécrit uniquement les champs présents dans le YAML.

## Mises à jour automatiques

| Source | Indicateurs | Fréquence (UTC) | Commande manuelle |
|---|---|---|---|
| AFRINIC | ASN, blocs IPv4/IPv6 attribués au Bénin | lundi 03:00 | `synchroniser_sources afrinic` |
| PeeringDB | points d'échange, membres, capacité, réseaux, centres de données | lundi 03:30 | `synchroniser_sources peeringdb` |
| ISOC Pulse | indice de résilience (42 composants), IPv6 mensuel, coût, débits, couverture 4G/5G, RPKI, DNSSEC, GCI, coupures, membres IXP | le 2 du mois 04:00 | `synchroniser_sources pulse` |
| Banque mondiale / UIT | usage d'Internet, population, abonnements mobiles, haut débit fixe, lignes fixes, serveurs sécurisés | le 3 du mois 04:30 | `synchroniser_sources banque_mondiale` |

- Horaires modifiables dans l'admin : *Periodic tasks* (django-celery-beat).
- Chaque passage est tracé dans *Journal des imports* (`auto:<source>`), avec les extractions en échec.
- En cas d'échec réseau, la tâche réessaie 3 fois (après 10, 20 puis 40 minutes) et l'échec est journalisé ; les autres sources ne sont pas affectées.
- Les données ARCEP (PDF trimestriels) restent importées à la main via le classeur.

## API v2 (lecture publique, en cache)

`/api/v2/themes/`, `/catalog/?theme=&q=&featured=1`, `/metrics/<slug>/`,
`/series/?metrics=a,b&from=&to=&frequency=&dimension=`, `/years/`, `/snapshot/?year=`,
`/health/?year=`, `/export/?metrics=|theme=&format=csv|xlsx|json`. Documentation : `/api/schema/swagger-ui/`.

## Rôles

Un compte doit avoir le *statut équipe* pour entrer dans l'admin, puis appartenir à un groupe :
- **Éditeurs de données** : thèmes, indicateurs, valeurs, imports/exports ;
- **Administrateurs plateforme** : idem + comptes des visiteurs, mesures, menu, tests d'URL. Groupes et comptes d'équipe : super-administrateurs seulement.

## Page « Histoire » : les jalons

La frise du site (`/histoire`) lit `GET /api/v2/milestones/` (filtres `category`, `highlight=1`, `from`, `to`).

- **Admin** : *Jalons de l'histoire* — ajouter, corriger, publier/masquer, marquer un « temps fort »
  (point sur la courbe et mise en avant), lier un indicateur (lien « Voir l'indicateur »). Import/export
  Excel ou CSV avec les mêmes colonnes que le fichier de départ.
- **Fichier de départ** : `metricapi/config/jalons.csv` (32 jalons 1994 → 2026, issus de la feuille
  Chronologie du classeur). Colonnes : `date` (AAAA ou AAAA-MM), `titre`, `categorie`
  (connectivite, marche, regulation, communaute, securite, usages), `temps_fort` (1/0), `indicateur`
  (code), `description`, `sources` (séparées par « ; »), `source_url`.
- **Commande** : `python manage.py importer_jalons [fichier] [--dry-run]` — idempotente (clé : date + titre).
