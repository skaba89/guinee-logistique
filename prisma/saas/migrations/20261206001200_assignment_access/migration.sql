CREATE POLICY assignment_read ON "FleetAssignment" FOR SELECT TO gl_tenant USING (
 "organizationId"=NULLIF(current_setting('gl.organization_id',true),'')
 AND NULLIF(current_setting('gl.portal_account_id',true),'') IS NULL
 AND NULLIF(current_setting('gl.collector_id',true),'') IS NULL
);
CREATE POLICY assignment_create ON "FleetAssignment" FOR INSERT TO gl_tenant WITH CHECK (
 "organizationId"=NULLIF(current_setting('gl.organization_id',true),'')
 AND NULLIF(current_setting('gl.portal_account_id',true),'') IS NULL
 AND NULLIF(current_setting('gl.collector_id',true),'') IS NULL
 AND EXISTS (SELECT 1 FROM "Membership" m WHERE m."organizationId"="FleetAssignment"."organizationId" AND m."accountId"=NULLIF(current_setting('gl.assignment_actor',true),'') AND m.active AND m.role IN ('admin','manager'))
 AND EXISTS (SELECT 1 FROM "Vehicle" v WHERE v."organizationId"="FleetAssignment"."organizationId" AND v.id="FleetAssignment"."vehicleId" AND v.status='available')
 AND EXISTS (SELECT 1 FROM "Driver" d WHERE d."organizationId"="FleetAssignment"."organizationId" AND d.id="FleetAssignment"."driverId" AND d.status='available')
);
GRANT SELECT, INSERT ON "FleetAssignment" TO gl_tenant;
