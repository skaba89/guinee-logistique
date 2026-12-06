CREATE POLICY vehicle_event_read ON "VehicleEvent" FOR SELECT TO gl_tenant USING (
 "organizationId"=NULLIF(current_setting('gl.organization_id',true),'')
 AND NULLIF(current_setting('gl.portal_account_id',true),'') IS NULL
 AND NULLIF(current_setting('gl.collector_id',true),'') IS NULL
 AND EXISTS (SELECT 1 FROM "Membership" m WHERE m."organizationId"="VehicleEvent"."organizationId" AND m."accountId"=NULLIF(current_setting('gl.vehicle_history_actor',true),'') AND m.active AND m.role IN ('admin','manager'))
);
GRANT SELECT ON "VehicleEvent" TO gl_tenant;
