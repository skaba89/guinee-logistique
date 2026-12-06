-- Separate provisioning from ingestion. Never expose token hashes to tenant reads.
CREATE POLICY gps_device_provision ON "GpsDevice" FOR INSERT TO gl_tenant WITH CHECK (
 "organizationId"=NULLIF(current_setting('gl.organization_id',true),'')
 AND NULLIF(current_setting('gl.portal_account_id',true),'') IS NULL
 AND NULLIF(current_setting('gl.collector_id',true),'') IS NULL
 AND "revokedAt" IS NULL
 AND EXISTS (SELECT 1 FROM "Membership" m WHERE m."organizationId"="GpsDevice"."organizationId" AND m."accountId"=NULLIF(current_setting('gl.gps_actor',true),'') AND m.active AND m.role IN ('admin','manager'))
 AND EXISTS (SELECT 1 FROM "Vehicle" v WHERE v."organizationId"="GpsDevice"."organizationId" AND v.id="GpsDevice"."vehicleId" AND v.status<>'inactive')
);
GRANT INSERT ON "GpsDevice" TO gl_tenant;
