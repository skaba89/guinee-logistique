# LOG-007A — Qualification des sauvegardes hors site

Statut : procédure proposée, non exécutée sur le VPS. Aucun compte, secret, bucket ou planificateur créé par ce lot.

## Prérequis

- Espace disque et capacité mesurés ; répertoire de travail privé (0700).
- Bucket B2 privé dédié à Guinée Logistique, identifiants à privilèges minimaux et séparation REC/PROD.
- Remote rclone crypt dédié, adossé au remote B2 ; configuration protégée 0600, clé de chiffrement conservée hors VPS dans un coffre autorisé. L'obscurcissement rclone ne remplace pas un coffre.
- Vérification par l'exploitant de la destination et du chiffrement avant toute copie ; ne jamais utiliser directement le remote B2 pour un dump clair.
- Politique de rétention et récupération des clés approuvées ; ne pas activer de suppression automatique avant validation.

## Recette isolée

Sur le VPS, après autorisation, depuis la racine du dépôt, avec des données REC autorisées :

1. Vérifier les prérequis Docker/rclone et les ressources sans afficher les secrets.
2. Exécuter `bash scripts/backup.sh rec` et conserver le chemin du dump et de son fichier SHA-256.
3. Vérifier l'intégrité avec `bash scripts/verify-restore.sh "$backup"` dans le conteneur isolé prévu par le dépôt.
4. Identifier manuellement le remote crypt approuvé et une destination unique (environnement + identifiant de sauvegarde). Copier le dump et son empreinte avec rclone copyto vers le remote crypt uniquement. Ne pas utiliser sync, purge ou delete.
5. Télécharger les deux objets via le remote crypt vers un nouveau répertoire privé, avec des noms locaux identiques aux originaux. Vérifier les empreintes des fichiers locaux et téléchargés, puis exécuter verify-restore.sh sur la copie téléchargée avec un chemin absolu.
6. Mesurer l'âge de la sauvegarde, la durée de transfert, la durée de restauration et les volumes restaurés. Supprimer les copies temporaires conformément à la politique approuvée ; ne pas supprimer l'original ni les sauvegardes distantes.
7. Tester également une restauration depuis un hôte isolé disposant des clés récupérées par la procédure de secours.

## Critères GO/NO-GO

GO uniquement si chiffrement client vérifié, destination privée, intégrité aller-retour, restauration isolée réussie, récupération des clés démontrée et mesures RPO/RTO compatibles avec les objectifs métier approuvés. Les contrôles locaux ne suffisent pas à certifier B2.
NO-GO si secret affiché, destination ambiguë, empreinte incorrecte, restauration échouée ou capacité insuffisante. Aucune copie réelle ni automatisation de production avant qualification.

## Preuves attendues

Date UTC, SHA du code, environnement, identifiant opaque de sauvegarde, taille, statut chiffrement, contrôle d'intégrité, durée de restauration, contrôles du schéma et volumes, résultat de récupération des clés, décision de l'exploitant. Exclure les identifiants B2, secrets, données clients et contenus des dumps des rapports.
