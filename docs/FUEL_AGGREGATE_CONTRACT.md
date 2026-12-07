# Agrégats carburant globaux

La primitive aggregateFuelByCurrency calcule les totaux de toutes les écritures de l'organisation, séparément par devise, via une transaction PostgreSQL existante. Les résultats sont des chaînes décimales pour éviter les pertes de précision JSON/JavaScript. Le service appelant doit réutiliser fuelManager, vérifier l'identité et la session et appliquer les politiques RLS existantes. Ne jamais exposer directement une organisation fournie par le navigateur.

Ce lot ne modifie ni le service métier partagé ni l'interface : ils seront raccordés après fusion du lot WMS qui touche saas-logistics.ts. Les tests de recette devront dépasser 100 écritures et prouver l'isolation inter-tenant, les totaux exacts et l'absence de conversion de devises. Aucun indicateur de consommation kilométrique n'est calculé ici.
