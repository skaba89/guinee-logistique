CREATE POLICY maintenance_audit_read ON "MaintenanceTransitionEvent" FOR SELECT TO gl_tenant USING (
 "organizationId"=NULLIF(current_setting('gl.organization_id',true),'')
 AND NULLIF(current_setting('gl.portal_account_id',true),'') IS NULL
 AND NULLIF(current_setting('gl.collector_id',true),'') IS NULL
 AND EXISTS (SELECT 1 FROM "Membership" m WHERE m."organizationId"="MaintenanceTransitionEvent"."organizationId" AND m."accountId"=NULLIF(current_setting('gl.maintenance_actor',true),'') AND m.active AND m.role IN ('admin','manager'))
);
GRANT SELECT ON "MaintenanceTransitionEvent" TO gl_tenant;
