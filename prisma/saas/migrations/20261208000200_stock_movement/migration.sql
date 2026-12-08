CREATE TABLE "StockMovement" (
 "organizationId" TEXT NOT NULL, "eventId" TEXT NOT NULL, "sku" TEXT NOT NULL,
 "kind" TEXT NOT NULL, "quantity" INTEGER NOT NULL, "sourceId" TEXT, "destinationId" TEXT,
 "actorId" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "StockMovement_pkey" PRIMARY KEY ("organizationId","eventId"),
 CONSTRAINT "StockMovement_source_fkey" FOREIGN KEY ("organizationId","sourceId") REFERENCES "WarehouseLocation"("organizationId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "StockMovement_destination_fkey" FOREIGN KEY ("organizationId","destinationId") REFERENCES "WarehouseLocation"("organizationId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "StockMovement_sku_check" CHECK ("sku" ~ '^[A-Za-z0-9_-]{1,128}$'),
 CONSTRAINT "StockMovement_event_check" CHECK ("eventId" ~ '^[A-Za-z0-9._:-]{1,128}$'),
 CONSTRAINT "StockMovement_qty_check" CHECK ("quantity">0),
 CONSTRAINT "StockMovement_actor_check" CHECK (length("actorId") BETWEEN 1 AND 128),
 CONSTRAINT "StockMovement_shape_check" CHECK (
 ("kind"='receipt' AND "sourceId" IS NULL AND "destinationId" IS NOT NULL) OR
 ("kind"='issue' AND "sourceId" IS NOT NULL AND "destinationId" IS NULL) OR
 ("kind"='transfer' AND "sourceId" IS NOT NULL AND "destinationId" IS NOT NULL AND "sourceId"<>"destinationId"))
);
CREATE INDEX "StockMovement_organizationId_sku_createdAt_idx" ON "StockMovement"("organizationId","sku","createdAt");
REVOKE ALL ON "StockMovement" FROM PUBLIC,gl_auth,gl_tenant;
ALTER TABLE "StockMovement" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StockMovement" FORCE ROW LEVEL SECURITY;
