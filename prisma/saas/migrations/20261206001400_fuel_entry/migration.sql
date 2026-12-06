CREATE TABLE "FuelEntry" (
 "id" TEXT PRIMARY KEY,
 "organizationId" TEXT NOT NULL,
 "vehicleId" TEXT NOT NULL,
 "eventId" TEXT NOT NULL CHECK ("eventId" ~ '^[A-Za-z0-9._:-]{1,128}$'),
 "volumeMl" INTEGER NOT NULL CHECK ("volumeMl" BETWEEN 1 AND 2000000),
 "amountMinor" INTEGER NOT NULL CHECK ("amountMinor" > 0),
 "currency" TEXT NOT NULL CHECK ("currency" IN ('GNF','XOF','USD','EUR')),
 "odometerKm" INTEGER NOT NULL CHECK ("odometerKm" BETWEEN 0 AND 10000000),
 "recordedAt" TIMESTAMP(3) NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK ("recordedAt" <= "createdAt" + INTERVAL '5 minutes'),
 FOREIGN KEY ("organizationId","vehicleId") REFERENCES "Vehicle"("organizationId","id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "FuelEntry_organizationId_vehicleId_eventId_key" ON "FuelEntry"("organizationId","vehicleId","eventId");
CREATE INDEX "FuelEntry_organizationId_vehicleId_recordedAt_idx" ON "FuelEntry"("organizationId","vehicleId","recordedAt");
REVOKE ALL ON "FuelEntry" FROM PUBLIC, gl_auth, gl_tenant;
ALTER TABLE "FuelEntry" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "FuelEntry" FORCE ROW LEVEL SECURITY;
