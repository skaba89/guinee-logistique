# GPS — critères de qualification avant activation

Référence de départ : 965bf1ca7b1b4bab8b3d7c648e425b1c42f6a628. PR 72 et 73 : six jobs CI réussis, non fusionnées au contrôle. L'ingestion proposée reste désactivée par défaut.

## Sécurité bloquante
- Auditer la fonction SECURITY DEFINER proposée dans PR 72 : propriétaire dédié à privilèges minimaux, schémas de confiance non inscriptibles par les rôles runtime, search_path explicite, EXECUTE réservé au rôle d'ingestion dédié. Ne pas utiliser un rôle superuser comme propriétaire définitif.
- Vérifier qu'un utilisateur du pool tenant ne peut ni contourner le flag d'activation ni appeler directement la fonction d'ingestion avec une empreinte divulguée. Isoler les identifiants de connexion du service GPS.
- Imposer les limites de débit par équipement et origine, la taille du corps avant lecture intégrale, un contrôle des quotas et les délais de requête.
- Vérifier révocation, expiration, concurrence, réutilisation divergente d'un événement, invalidation de l'équipement et véhicule inactif. Tester les droits effectifs sur une base restaurée.
- Ne jamais journaliser jeton, empreinte, coordonnées, identifiant brut, en-têtes ou corps de requête.

## Données et exploitation
- Définir finalité, information des chauffeurs, habilitations, durée de conservation et procédure d'effacement selon le cadre applicable. Aucune surveillance réelle sans validation.
- Qualifier fuseaux UTC, retard de transmission, pertes réseau, précision, replay, volumes, coût stockage et RPO/RTO.
- Tester au minimum deux équipements fictifs dans deux tenants, puis un traceur physique autorisé en REC. Aucun jeu de données client dans CI.
- Restitution : dernière observation réelle, timestamp, fraîcheur et état inconnu en absence de donnée. Pas de coordonnées inventées. Fond cartographique externe qualifié, pas d'envoi de données métier au fournisseur sans décision explicite.
- Documenter configuration et rollback sans exposer de secrets. L'activation doit rester explicite, après validation du responsable d'exploitation.

## Décision
NO-GO exposition publique et production tant que les contrôles ci-dessus ne sont pas prouvés. CI verte seule ne vaut pas autorisation. Ne pas créditer les PR ouvertes dans le score consolidé. 
