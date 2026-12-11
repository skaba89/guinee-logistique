# LogistiQ 360 Africa — gouvernance produit (LOG-001)

Éditeur : DSIG Consulting. Nom commercial proposé, sous réserve de disponibilité juridique. Le dépôt, les identifiants techniques, les URLs, les contrats API et les données de Guinée Logistique restent inchangés.

## Baseline G0 — 5 décembre 2026

Référence observée : `30d6acd161f071218e2937e119ab06b8ffd6e026`.
[CI de référence](https://github.com/skaba89/guinee-logistique/actions/runs/44911695355) réussie. Audit documentaire uniquement ; aucune certification de production.
Les 46 modules historiques ne sont pas 46 modules SaaS qualifiés. Le socle PostgreSQL/Prisma, sessions serveur, RLS, clients, expéditions, colis, missions, portail et facturation interne constitue la base à préserver. Les paiements Mobile Money sont manuels ; la file hors connexion est limitée ; les documents fiscaux et le GPS réel ne sont pas qualifiés. Voir README, PILOT_OPERATIONS.md et MOBILE_MONEY.md.

## Positionnement et architecture

Priorité : transporteurs et PME de fret en Guinée, puis transitaires, entrepôts, distribution et groupes miniers. Éditions commerciales modulaires sur un seul socle, sans forks clients. Next.js/TypeScript/Prisma/PostgreSQL conservés. Services IA, PostGIS et IoT uniquement après validation d'un besoin et d'un contrat d'intégration. Aucun service supplémentaire obligatoire pour le MVP.

## Backlog de livraison

| Lot | Périmètre | Critères d'acceptation | Dépendances |
|---|---|---|---|
| LOG-001 | Gouvernance et baseline | Document approuvé, limites explicites | aucune |
| LOG-002 | Login premium responsive | Formulaire existant préservé, erreurs accessibles, tests navigateur 390/768/1440 px, clavier, aucune modification du contrat auth | aucune |
| LOG-003 | MFA TOTP et récupération | Secret chiffré, QR local, anti-rejeu, codes hachés à usage unique, limitation, session non authentifiée avant validation, tests déterministes | audit auth ; coordination LOG-004 |
| LOG-004 | Administration des adhésions | RBAC serveur, isolation RLS, audit des mutations, dernier admin protégé, révocation sessions | audit auth |
| LOG-005 | Control Tower | KPIs calculés sur données persistées et filtrées, états vides/erreurs, aucun chiffre fictif en SaaS | contrats existants |
| LOG-006 | Véhicules et chauffeurs | migrations additives, contraintes et RLS, droits, tests inter-tenant, affectations cohérentes | créneau migrations réservé |
| LOG-007 | Sauvegarde externe | chiffrement, contrôle d'intégrité, restauration isolée, procédure et mesures RTO/RPO ; secrets hors dépôt | accès exploitation autorisé |
| LOG-008 | Qualification pilote | scénarios réels par rôle sur fixtures, preuves, registre risques, décision signée | intégration lots concernés |

## Stratégie de livraison

Chaque branche part de main vérifiée ; une PR par périmètre. LOG-002, LOG-005 et LOG-007 peuvent être étudiés en parallèle si les fichiers restent disjoints. LOG-003, LOG-004 et LOG-006 doivent réserver des créneaux d'intégration pour les migrations et fichiers partagés ; ne pas créer de migrations concurrentes incompatibles. Réactualiser sur main après chaque fusion, vérifier les checks du SHA final et les conflits. Ne jamais contourner protections, masquer un test, auto-approuver ou fusionner une PR non qualifiée.

## Jalons et critères GO

V1 sécurité et expérience ; V2 TMS/flotte ; V3 WMS/transit ; V4 GPS/offline/intégrations ; V5 IA ; V6 marketplace ; V7 qualification Enterprise. Priorité au parcours devis → expédition → mission → preuve → facturation → règlement, avant extension des modules. Les scores sont des cibles et jamais une preuve.

- GO développement et démonstration isolée avec données fictives.
- Pilote : CI verte, validation HTTPS, restauration hors VPS, capacité mesurée, alerte externe testée, recette métier par rôle et validation contractuelle/fiscale.
- NO-GO production tant que les risques critiques et les critères pilote ne sont pas levés.
- Aucune opération de production, aucun changement DNS, aucun paiement réel ni donnée client dans les tests sans autorisation et qualification spécifiques.

## Mesure de maturité

Pondérations : métier 25, architecture 15, sécurité 15, qualité 15, UX 10, IA/data 10, exploitation 5, commercial 5. Estimation documentaire initiale : 61/100 (arrondi). Recalcul uniquement à partir de preuves traçables : SHA, tests, captures, restauration, recette. Objectif 99/100 non garanti et subordonné aux critères bloquants. Un score global ne neutralise jamais un risque critique.

## Campagne A01–A12 — preuves de sortie

Issues #146 à #157 : chaque lot conserve son statut ouvert tant que ses critères propres ne sont pas démontrés. Un résultat CI vert ne vaut pas validation terrain ni conformité réglementaire.

| Preuve | Critère bloquant |
|---|---|
| A01–A03 | Transactions WMS/TMS, concurrence, isolation et MFA opérationnel |
| A04–A05 | Reprise hors connexion, exactitude financière, validation fiscale |
| A06 | Restauration externe isolée et RTO/RPO mesurés |
| A07–A09 | Parcours client, GPS réel et livraison externe qualifiée |
| A10–A11 | Capacité sur cible, recette navigateur et accessibilité |
| A12 | Registre signé des preuves par SHA, décision GO/NO-GO humaine |

Les preuves doivent mentionner environnement, date, SHA, scénario, résultat et limites. Pas de crédit de maturité pour un test seulement écrit ou une simulation. NO-GO commercial tant qu'un bloqueur critique subsiste.

## Qualification de la campagne d’intégration fonctionnelle

Les incréments A01C à A12B ne clôturent pas automatiquement les tickets #146–#157. Avant une activation WMS, vérifier sous rôle restreint la réception, la sortie, le transfert, le rejeu identique et concurrent, le refus inter-tenant et le rollback. Avant qualification TMS, vérifier confirmation, annulation et refus de version obsolète par API et navigateur. MFA complet, persistance offline durable, opérateurs Mobile Money, notifications externes, GPS terrain et PRA externe restent soumis à leurs propres preuves. Une mesure de durée de restauration isolée ne vaut pas RTO de production. Les statistiques sur registres plafonnés ne sont pas des agrégats globaux. Aucun GO commercial sans dossier consolidé et validation humaine.

## Registre de qualification — consolidation du 11 décembre

Baseline de travail : `5d073f8def18084ff07290b92c87301d681e3475`. CI de la PR #191 relancée avec succès (48655743168). Ne pas assimiler cette preuve à une qualification commerciale.

Pour chaque ticket #146–#157, enregistrer le SHA intégré, le scénario testé, le lien CI, les résultats terrain éventuels et les limites. Les preuves bloquantes restent : MFA complet, WMS activé en recette isolée, TMS réservation transactionnelle, offline durable, restauration externe, GPS terrain, notifications externes et conformité fiscale. La recette concurrente de rejeu ne constitue pas un benchmark de capacité de production. Aucune clôture de ticket sans validation de son périmètre complet.

## Qualification Enterprise A01E–A12D

Base de référence : `4f94e94afb0fed272ae8bb9a796b9a8ba8a5f3b8`, CI #393 réussie. Les nouveaux incréments exigent une qualification indépendante par SHA. Aucun score supplémentaire sans résultat observable. Les contrats préparatoires de lecture WMS, historique GPS et réessai de notifications ne sont pas des services opérationnels. Les accès opérateurs, secrets de recette externe et validation fiscale demeurent des prérequis distincts. Aucune activation ni fusion automatique.
