CREATE TABLE "GpsObservation" (
 "id" TEXT PRIMARY KEY,
 "organizationId" TEXT NOT NULL,
 "vehicleId" TEXT NOT NULL,
 "eventId" TEXT NOT NULL CHECK ("eventId" ~ '^[A-Za-z0-9._:-]{1,128}$'),
 "latitude" DOUBLE PRECISION NOT NULL CHECK ("latitude" BETWEEN -90 AND 90),
 "longitude" DOUBLE PRECISION NOT NULL CHECK ("longitude" BETWEEN -180 AND 180),
 "observedAt" TIMESTAMP(3) NOT NULL,
 "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "accuracyMeters" DOUBLE PRECISION CHECK ("accuracyMeters" BETWEEN 0 AND 100000),
 "speedKmh" DOUBLE PRECISION CHECK ("speedKmh" BETWEEN 0 AND 300),
 "heading" DOUBLE PRECISION CHECK ("heading" >= 0 AND "heading" < 360),
 FOREIGN KEY ("organizationId","vehicleId") REFERENCES "Vehicle"("organizationId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CHECK ("observedAt" BETWEEN "receivedAt" - INTERVAL '7 days' AND "receivedAt" + INTERVAL '5 minutes')
);
CREATE UNIQUE INDEX "GpsObservation_organizationId_vehicleId_eventId_key" ON "GpsObservation"("organizationId","vehicleId","eventId");
CREATE INDEX "GpsObservation_organizationId_vehicleId_observedAt_idx" ON "GpsObservation"("organizationId","vehicleId","observedAt");
REVOKE ALL ON "GpsObservation" FROM PUBLIC, gl_auth, gl_tenant;
ALTER TABLE "GpsObservation" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "GpsObservation" FORCE ROW LEVEL SECURITY;
