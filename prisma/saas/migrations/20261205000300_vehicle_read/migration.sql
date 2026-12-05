-- Read-only first release. No mutation privileges until the audited write service exists.
CREATE POLICY tenant_vehicle_read ON "Vehicle" FOR SELECT TO gl_tenant
 USING ("organizationId" = NULLIF(current_setting('gl.organization_id',true),'')
 AND NULLIF(current_setting('gl.portal_account_id',true),'') IS NULL
 AND NULLIF(current_setting('gl.collector_id',true),'') IS NULL);
GRANT SELECT ON "Vehicle" TO gl_tenant;
