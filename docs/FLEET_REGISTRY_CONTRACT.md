# LOG-006A — Contrat du référentiel flotte

Statut : conception à valider avant migration. Ce lot ne crée aucune table ni fonctionnalité accessible.

## Périmètre MVP

Référentiel véhicules par organisation : identifiant stable, immatriculation normalisée, pays d'immatriculation, catégorie, marque/modèle facultatifs, capacité utile en kg entiers facultative, statut (available, maintenance, inactive), version optimiste et dates serveur. Pas de GPS, de carburant, d'affectation automatique ni de données personnelles chauffeur dans ce lot.

Unicité organisation/pays/immatriculation normalisée ; conserver la valeur d'affichage. Normalisation documentée et validée sur plaques locales avant contrainte définitive. Une désactivation conserve l'historique ; aucune suppression destructive exposée.

## Sécurité et modèle cible

- Relation Organization, clé composite (organizationId, id) pour les futures relations. Index organisation/statut et recherche par immatriculation.
- Migration additive versionnée, RLS ENABLE et FORCE, aucun droit PUBLIC. Réutiliser la transaction tenant serveur qui vérifie l'adhésion active et positionne le contexte à chaque transaction.
- Refuser client et ramasseur. Admin/manager écrivent ; agent/viewer consultent. Les politiques RLS existantes et leurs GUC ne doivent pas être affaiblies. Prévoir des politiques spécifiques excluant les contextes portail et ramasseur.
- Ne pas accorder à gl_auth des droits sur la flotte ; limiter les droits gl_tenant à SELECT/INSERT/UPDATE nécessaires, pas DELETE.
- API JSON stricte : l'organisation et l'acteur viennent exclusivement de la session ; refuser les attributs inconnus, les origines non autorisées pour mutations et les versions périmées (409).
- Audit des mutations dans la même transaction, sans enregistrer de secrets. Les données de démonstration restent distinctes.

## Parcours et tests obligatoires

Liste paginée stable et filtrée, création, modification et désactivation ; états vides et erreurs explicites. Aucune valeur fictive sur le SaaS. Tests réels PostgreSQL avec deux organisations : lecture/écriture croisée interdites, absence de contexte, adhésion désactivée, rôles interdits, doublons normalisés, conflits de version concurrents, capacité négative refusée, audit atomique et régression des modules existants. Vérifier les droits effectifs sous le login runtime, non sous postgres.

## Intégration

Réserver un créneau unique de migration après le lot MFA nécessitant un schéma. Relire le dernier schema.prisma, les migrations et les tests isolation.sql au moment de l'implémentation. Ne pas modifier une migration déjà fusionnée. L'affectation chauffeur/véhicule, disponibilité réelle, maintenance, télémétrie et synchronisation MineFleet 360 seront des lots séparés avec leurs propres contrats.

GO après CI verte sur le SHA final et recette métier ; pas de déploiement PROD.
