CREATE POLICY fuel_read ON "FuelEntry" FOR SELECT TO gl_tenant USING (
 "organizationId"=NULLIF(current_setting('gl.organization_id',true),'')
 AND NULLIF(current_setting('gl.portal_account_id',true),'') IS NULL
 AND NULLIF(current_setting('gl.collector_id',true),'') IS NULL
 AND EXISTS (SELECT 1 FROM "Membership" m WHERE m."organizationId"="FuelEntry"."organizationId" AND m."accountId"=NULLIF(current_setting('gl.fuel_actor',true),'') AND m.active AND m.role IN ('admin','manager'))
);
CREATE POLICY fuel_create ON "FuelEntry" FOR INSERT TO gl_tenant WITH CHECK (
 "organizationId"=NULLIF(current_setting('gl.organization_id',true),'')
 AND NULLIF(current_setting('gl.portal_account_id',true),'') IS NULL
 AND NULLIF(current_setting('gl.collector_id',true),'') IS NULL
 AND EXISTS (SELECT 1 FROM "Membership" m WHERE m."organizationId"="FuelEntry"."organizationId" AND m."accountId"=NULLIF(current_setting('gl.fuel_actor',true),'') AND m.active AND m.role IN ('admin','manager'))
);
GRANT SELECT, INSERT ON "FuelEntry" TO gl_tenant;
