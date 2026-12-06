-- Location data is more sensitive than ordinary fleet metadata.
CREATE POLICY gps_observation_read ON "GpsObservation" FOR SELECT TO gl_tenant USING (
 "organizationId"=NULLIF(current_setting('gl.organization_id',true),'')
 AND NULLIF(current_setting('gl.portal_account_id',true),'') IS NULL
 AND NULLIF(current_setting('gl.collector_id',true),'') IS NULL
 AND EXISTS (SELECT 1 FROM "Membership" m WHERE m."organizationId"="GpsObservation"."organizationId" AND m."accountId"=NULLIF(current_setting('gl.gps_actor',true),'') AND m.active AND m.role IN ('admin','manager'))
);
GRANT SELECT ("id","organizationId","vehicleId","latitude","longitude","observedAt","speedKmh","accuracyMeters") ON "GpsObservation" TO gl_tenant;
