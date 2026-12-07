CREATE POLICY warehouse_read ON "Warehouse" FOR SELECT TO gl_tenant USING (
 "organizationId"=NULLIF(current_setting('gl.organization_id',true),'')
 AND NULLIF(current_setting('gl.portal_account_id',true),'') IS NULL
 AND NULLIF(current_setting('gl.collector_id',true),'') IS NULL
 AND EXISTS (SELECT 1 FROM "Membership" m WHERE m."organizationId"="Warehouse"."organizationId" AND m."accountId"=NULLIF(current_setting('gl.warehouse_actor',true),'') AND m.active AND m.role IN ('admin','manager'))
);
CREATE POLICY warehouse_create ON "Warehouse" FOR INSERT TO gl_tenant WITH CHECK (
 "organizationId"=NULLIF(current_setting('gl.organization_id',true),'')
 AND NULLIF(current_setting('gl.portal_account_id',true),'') IS NULL
 AND NULLIF(current_setting('gl.collector_id',true),'') IS NULL
 AND EXISTS (SELECT 1 FROM "Membership" m WHERE m."organizationId"="Warehouse"."organizationId" AND m."accountId"=NULLIF(current_setting('gl.warehouse_actor',true),'') AND m.active AND m.role IN ('admin','manager'))
);
GRANT SELECT, INSERT ON "Warehouse" TO gl_tenant;
CREATE POLICY warehouselocation_read ON "WarehouseLocation" FOR SELECT TO gl_tenant USING (
 "organizationId"=NULLIF(current_setting('gl.organization_id',true),'')
 AND NULLIF(current_setting('gl.portal_account_id',true),'') IS NULL
 AND NULLIF(current_setting('gl.collector_id',true),'') IS NULL
 AND EXISTS (SELECT 1 FROM "Membership" m WHERE m."organizationId"="WarehouseLocation"."organizationId" AND m."accountId"=NULLIF(current_setting('gl.warehouse_actor',true),'') AND m.active AND m.role IN ('admin','manager'))
);
CREATE POLICY warehouselocation_create ON "WarehouseLocation" FOR INSERT TO gl_tenant WITH CHECK (
 "organizationId"=NULLIF(current_setting('gl.organization_id',true),'')
 AND NULLIF(current_setting('gl.portal_account_id',true),'') IS NULL
 AND NULLIF(current_setting('gl.collector_id',true),'') IS NULL
 AND EXISTS (SELECT 1 FROM "Membership" m WHERE m."organizationId"="WarehouseLocation"."organizationId" AND m."accountId"=NULLIF(current_setting('gl.warehouse_actor',true),'') AND m.active AND m.role IN ('admin','manager'))
);
GRANT SELECT, INSERT ON "WarehouseLocation" TO gl_tenant;
