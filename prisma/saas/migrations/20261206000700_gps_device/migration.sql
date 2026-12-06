CREATE TABLE "GpsDevice" (
 "id" TEXT PRIMARY KEY,
 "organizationId" TEXT NOT NULL,
 "vehicleId" TEXT NOT NULL,
 "label" TEXT NOT NULL CHECK (char_length(btrim("label")) BETWEEN 1 AND 100),
 "tokenHash" TEXT NOT NULL CHECK ("tokenHash" ~ '^[0-9a-f]{64}$'),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "expiresAt" TIMESTAMP(3) NOT NULL,
 "revokedAt" TIMESTAMP(3),
 FOREIGN KEY ("organizationId","vehicleId") REFERENCES "Vehicle"("organizationId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CHECK ("expiresAt">"createdAt" AND "expiresAt"<="createdAt"+INTERVAL '365 days'),
 CHECK ("revokedAt" IS NULL OR "revokedAt">="createdAt")
);
CREATE UNIQUE INDEX "GpsDevice_tokenHash_key" ON "GpsDevice"("tokenHash");
CREATE INDEX "GpsDevice_organizationId_vehicleId_idx" ON "GpsDevice"("organizationId","vehicleId");
REVOKE ALL ON "GpsDevice" FROM PUBLIC, gl_auth, gl_tenant;
ALTER TABLE "GpsDevice" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "GpsDevice" FORCE ROW LEVEL SECURITY;
