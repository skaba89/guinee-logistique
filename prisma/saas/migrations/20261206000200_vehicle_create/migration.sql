CREATE TABLE "VehicleEvent" (
 "id" TEXT PRIMARY KEY,
 "organizationId" TEXT NOT NULL,
 "vehicleId" TEXT NOT NULL,
 "actorId" TEXT NOT NULL,
 "action" TEXT NOT NULL CHECK ("action" = 'created'),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY ("organizationId","vehicleId") REFERENCES "Vehicle"("organizationId","id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "VehicleEvent_organizationId_vehicleId_idx" ON "VehicleEvent"("organizationId","vehicleId");
ALTER TABLE "VehicleEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "VehicleEvent" FORCE ROW LEVEL SECURITY;
REVOKE ALL ON "VehicleEvent" FROM PUBLIC, gl_auth, gl_tenant;
CREATE POLICY vehicle_create ON "Vehicle" FOR INSERT TO gl_tenant WITH CHECK (
 "organizationId" = NULLIF(current_setting('gl.organization_id',true),'')
 AND NULLIF(current_setting('gl.portal_account_id',true),'') IS NULL
 AND NULLIF(current_setting('gl.collector_id',true),'') IS NULL
 AND EXISTS (SELECT 1 FROM "Membership" m WHERE m."organizationId"="Vehicle"."organizationId" AND m."accountId"=NULLIF(current_setting('gl.vehicle_actor',true),'') AND m.active AND m.role IN ('admin','manager'))
);
CREATE POLICY vehicle_event_create ON "VehicleEvent" FOR INSERT TO gl_tenant WITH CHECK (
 "organizationId" = NULLIF(current_setting('gl.organization_id',true),'')
 AND "actorId" = NULLIF(current_setting('gl.vehicle_actor',true),'')
 AND NULLIF(current_setting('gl.portal_account_id',true),'') IS NULL
 AND NULLIF(current_setting('gl.collector_id',true),'') IS NULL
 AND EXISTS (SELECT 1 FROM "Membership" m WHERE m."organizationId"="VehicleEvent"."organizationId" AND m."accountId"="VehicleEvent"."actorId" AND m.active AND m.role IN ('admin','manager'))
);
GRANT INSERT ON "Vehicle" TO gl_tenant;
GRANT INSERT ON "VehicleEvent" TO gl_tenant;
