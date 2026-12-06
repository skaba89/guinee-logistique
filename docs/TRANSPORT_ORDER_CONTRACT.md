# LOG-018A — Contrat métier des ordres de transport

## Périmètre et invariants

Le futur TMS doit compléter les expéditions, colis, missions et affectations existantes, sans dupliquer leurs responsabilités. Un ordre de transport représente une demande commerciale et opérationnelle; une expédition représente le mouvement des marchandises; une mission représente une tâche d'exécution. La relation exacte et les migrations seront validées avant ouverture des droits runtime.

- Identité tenant exclusivement issue de la session; références composites pour client, expédition, véhicule, chauffeur et agence.
- Identifiant d'événement idempotent par tenant et source; même contenu rejoué sans duplication, divergence signalée en 409.
- Fenêtres horaires UTC et origine/destination textuelles; coordonnées facultatives validées et jamais inventées.
- Poids et quantités non négatifs, unités explicites; montants entiers en unités mineures, devises séparées; aucun calcul de taxe implicite.
- Cycle proposé: brouillon, confirmé, planifié, en cours, livré, annulé. Transitions explicites, version optimiste et événement d'audit atomique; aucun passage direct brouillon vers livré.
- Affectations existantes réutilisées; contrôle des chevauchements chauffeur/véhicule, disponibilité et capacité. Pas de second moteur de réservation.
- Preuve de livraison liée à la mission, consentement et accès contrôlé; aucune déclaration de livraison sans preuve ou exception auditée.
- Tarification, facturation et rapprochement réutilisent les services commerciaux existants; aucune écriture comptable automatique non qualifiée.

## Lots et portes de qualification

1. LOG-018B: cartographie des relations et contrat API; validation métier des statuts et responsabilités.
2. LOG-018C: schéma additif et contraintes PostgreSQL, RLS forcée sans droits par défaut.
3. LOG-018D: création et transitions atomiques, concurrence, audit et idempotence.
4. LOG-018E: dispatch et affectations avec test d'intégration réel.
5. LOG-018F: interface responsive, preuve de livraison, recette E2E et charge représentative.

Chaque lot exige CI verte, tests inter-tenant, refus des rôles non autorisés et preuves de non-régression. Aucun déploiement, aucune activation et aucun crédit de fonctionnalités TMS sur la seule base de ce document. Le choix du modèle et des tarifs nécessite validation métier.
