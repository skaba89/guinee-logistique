CREATE TABLE "MaintenanceRequest" (
 "id" TEXT PRIMARY KEY,
 "organizationId" TEXT NOT NULL,
 "vehicleId" TEXT NOT NULL,
 "eventId" TEXT NOT NULL CHECK ("eventId" ~ '^[A-Za-z0-9._:-]{1,128}$'),
 "category" TEXT NOT NULL CHECK ("category" IN ('preventive','corrective','inspection')),
 "summary" TEXT NOT NULL CHECK (char_length(btrim("summary")) BETWEEN 1 AND 200 AND "summary"=btrim("summary")),
 "scheduledAt" TIMESTAMP(3) NOT NULL,
 "dueOdometerKm" INTEGER CHECK ("dueOdometerKm" BETWEEN 0 AND 10000000),
 "status" TEXT NOT NULL DEFAULT 'planned' CHECK ("status" IN ('planned','in_progress','completed','cancelled')),
 "version" INTEGER NOT NULL DEFAULT 0 CHECK ("version">=0),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK ("scheduledAt"<="createdAt"+INTERVAL '366 days'),
 FOREIGN KEY ("organizationId","vehicleId") REFERENCES "Vehicle"("organizationId","id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "MaintenanceRequest_organizationId_vehicleId_eventId_key" ON "MaintenanceRequest"("organizationId","vehicleId","eventId");
CREATE INDEX "MaintenanceRequest_organizationId_status_scheduledAt_idx" ON "MaintenanceRequest"("organizationId","status","scheduledAt");
REVOKE ALL ON "MaintenanceRequest" FROM PUBLIC, gl_auth, gl_tenant;
ALTER TABLE "MaintenanceRequest" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MaintenanceRequest" FORCE ROW LEVEL SECURITY;
