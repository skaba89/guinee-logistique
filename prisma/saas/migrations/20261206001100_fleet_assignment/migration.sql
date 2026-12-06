-- PostgreSQL exclusion constraints prevent concurrent double-booking.
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE TABLE "FleetAssignment" (
 "id" TEXT PRIMARY KEY,
 "organizationId" TEXT NOT NULL,
 "vehicleId" TEXT NOT NULL,
 "driverId" TEXT NOT NULL,
 "startsAt" TIMESTAMP(3) NOT NULL,
 "endsAt" TIMESTAMP(3) NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY ("organizationId","vehicleId") REFERENCES "Vehicle"("organizationId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
 FOREIGN KEY ("organizationId","driverId") REFERENCES "Driver"("organizationId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CHECK ("endsAt">"startsAt" AND "endsAt"<="startsAt"+INTERVAL '30 days'),
 CONSTRAINT fleet_assignment_vehicle_overlap EXCLUDE USING gist ("organizationId" WITH =, "vehicleId" WITH =, tsrange("startsAt","endsAt",'[)') WITH &&),
 CONSTRAINT fleet_assignment_driver_overlap EXCLUDE USING gist ("organizationId" WITH =, "driverId" WITH =, tsrange("startsAt","endsAt",'[)') WITH &&)
);
CREATE INDEX "FleetAssignment_organizationId_vehicleId_startsAt_idx" ON "FleetAssignment"("organizationId","vehicleId","startsAt");
CREATE INDEX "FleetAssignment_organizationId_driverId_startsAt_idx" ON "FleetAssignment"("organizationId","driverId","startsAt");
REVOKE ALL ON "FleetAssignment" FROM PUBLIC, gl_auth, gl_tenant;
ALTER TABLE "FleetAssignment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "FleetAssignment" FORCE ROW LEVEL SECURITY;
