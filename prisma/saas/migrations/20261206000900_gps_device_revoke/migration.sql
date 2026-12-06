-- Only metadata may be read. Credential digests are never returned to tenant users.
CREATE POLICY gps_device_metadata_read ON "GpsDevice" FOR SELECT TO gl_tenant USING (
 "organizationId"=NULLIF(current_setting('gl.organization_id',true),'')
 AND NULLIF(current_setting('gl.portal_account_id',true),'') IS NULL
 AND NULLIF(current_setting('gl.collector_id',true),'') IS NULL
 AND EXISTS (SELECT 1 FROM "Membership" m WHERE m."organizationId"="GpsDevice"."organizationId" AND m."accountId"=NULLIF(current_setting('gl.gps_actor',true),'') AND m.active AND m.role IN ('admin','manager'))
);
CREATE POLICY gps_device_revoke ON "GpsDevice" FOR UPDATE TO gl_tenant
 USING ("organizationId"=NULLIF(current_setting('gl.organization_id',true),'')
 AND "revokedAt" IS NULL
 AND NULLIF(current_setting('gl.portal_account_id',true),'') IS NULL
 AND NULLIF(current_setting('gl.collector_id',true),'') IS NULL
 AND EXISTS (SELECT 1 FROM "Membership" m WHERE m."organizationId"="GpsDevice"."organizationId" AND m."accountId"=NULLIF(current_setting('gl.gps_actor',true),'') AND m.active AND m.role IN ('admin','manager')))
 WITH CHECK ("organizationId"=NULLIF(current_setting('gl.organization_id',true),'')
 AND "revokedAt" IS NOT NULL
 AND NULLIF(current_setting('gl.portal_account_id',true),'') IS NULL
 AND NULLIF(current_setting('gl.collector_id',true),'') IS NULL
 AND EXISTS (SELECT 1 FROM "Membership" m WHERE m."organizationId"="GpsDevice"."organizationId" AND m."accountId"=NULLIF(current_setting('gl.gps_actor',true),'') AND m.active AND m.role IN ('admin','manager')));
GRANT SELECT ("id","organizationId","vehicleId","label","createdAt","expiresAt","revokedAt") ON "GpsDevice" TO gl_tenant;
GRANT UPDATE ("revokedAt") ON "GpsDevice" TO gl_tenant;
