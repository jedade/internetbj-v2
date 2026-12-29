> **Archive.** Ce document décrit une ancienne version du site : ne pas suivre ses instructions. Voir le [README](../README.md).

# Résumé des Fonctionnalités Actuelles

Voici un aperçu concis des fonctionnalités actuellement implémentées dans l'application.

## Page d'Accueil (Dashboard)

- **Informations Visibles :**
    - **Données de connexion :** Affiche le Fournisseur d'Accès à Internet (FAI), l'adresse IP et la localisation de l'utilisateur. Ces informations sont **dynamiques** et détectées automatiquement.
    - **Métriques clés :** Présente des statistiques sur le nombre total d'internautes, le nombre de noms de domaine `.bj` actifs, et le nombre d'adresses IPv4/IPv6. Ces données sont **dynamiques** et mises à jour depuis l'API.
    - **Visualisations :** Inclut des graphiques illustrant la pénétration d'internet (fixe et mobile) et le coût du gigaoctet de données mobiles. Ces graphiques sont également **dynamiques**.

## Menu "Mesure"

- **Test de Vitesse :** Permet aux utilisateurs de lancer un test complet pour mesurer leur vitesse de connexion internet (débit descendant/download, débit montant/upload, ping et gigue/jitter).
- **Partage des Résultats :** Après un test, l'utilisateur peut générer une image et un lien unique pour partager ses résultats sur les réseaux sociaux ou par tout autre moyen. Le lien mène à une page publique affichant les détails du test.

## Menu "Analyses"

- **Navigation Dynamique :** Les sous-menus de cette section sont chargés dynamiquement à partir de l'API.
- **Affichage des Dashboards :** Les tableaux de bord interactifs de Superset sont intégrés et s'affichent correctement, permettant la visualisation de données complexes.

## Gestion de Compte

- **Création de Compte :** Un formulaire permet aux nouveaux utilisateurs de s'inscrire.
- **Activation de Compte :** Le processus d'activation est fonctionnel. L'utilisateur reçoit un email avec un lien unique pour activer son compte.
- **Connexion :** Les utilisateurs disposant d'un compte actif peuvent se connecter à la plateforme pour accéder aux fonctionnalités réservées.
