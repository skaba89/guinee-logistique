CREATE TABLE "TransportOrder" (
 "id" TEXT PRIMARY KEY,
 "organizationId" TEXT NOT NULL,
 "customerId" TEXT NOT NULL,
 "eventId" TEXT NOT NULL CHECK ("eventId" ~ '^[A-Za-z0-9._:-]{1,128}$'),
 "origin" TEXT NOT NULL CHECK (char_length(btrim("origin")) BETWEEN 1 AND 200 AND "origin"=btrim("origin")),
 "destination" TEXT NOT NULL CHECK (char_length(btrim("destination")) BETWEEN 1 AND 200 AND "destination"=btrim("destination")),
 "pickupFrom" TIMESTAMP(3) NOT NULL,
 "pickupUntil" TIMESTAMP(3) NOT NULL,
 "deliveryUntil" TIMESTAMP(3) NOT NULL,
 "weightKg" INTEGER CHECK ("weightKg">0),
 "status" TEXT NOT NULL DEFAULT 'draft' CHECK ("status" IN ('draft','confirmed','planned','in_progress','delivered','cancelled')),
 "version" INTEGER NOT NULL DEFAULT 0 CHECK ("version">=0),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK (isfinite("pickupFrom") AND isfinite("pickupUntil") AND isfinite("deliveryUntil") AND "pickupFrom"<="pickupUntil" AND "pickupUntil"<="deliveryUntil" AND "deliveryUntil"<="pickupFrom"+INTERVAL '90 days'),
 FOREIGN KEY ("organizationId","customerId") REFERENCES "Customer"("organizationId","id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "TransportOrder_organizationId_eventId_key" ON "TransportOrder"("organizationId","eventId");
CREATE INDEX "TransportOrder_organizationId_status_pickupFrom_idx" ON "TransportOrder"("organizationId","status","pickupFrom");
REVOKE ALL ON "TransportOrder" FROM PUBLIC, gl_auth, gl_tenant;
ALTER TABLE "TransportOrder" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TransportOrder" FORCE ROW LEVEL SECURITY;
