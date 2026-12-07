# Référentiel WMS — stockage initial

Le modèle Warehouse / WarehouseLocation est isolé par entreprise, avec codes normalisés et référence composite. Les zones de réception, stockage, picking, expédition et quarantaine ne représentent pas encore un stock réel.

Les deux tables sont sous RLS forcée et sans privilèges runtime. Les tests de migration et de génération Prisma doivent être verts; la prochaine étape introduira des politiques de lecture et création, des tests d'isolation et d'intégrité, puis une interface. Les mouvements, réservations, inventaires et quantités ne seront ouverts qu'après validation des invariants transactionnels.

Aucune activation en production.
