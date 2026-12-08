CREATE TABLE "StockBalance" (
 "organizationId" TEXT NOT NULL,
 "locationId" TEXT NOT NULL,
 "sku" TEXT NOT NULL,
 "quantity" BIGINT NOT NULL DEFAULT 0,
 CONSTRAINT "StockBalance_pkey" PRIMARY KEY ("organizationId","locationId","sku"),
 CONSTRAINT "StockBalance_location_fkey" FOREIGN KEY ("organizationId","locationId") REFERENCES "WarehouseLocation"("organizationId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "StockBalance_sku_check" CHECK ("sku" ~ '^[A-Za-z0-9_-]{1,128}$'),
 CONSTRAINT "StockBalance_quantity_check" CHECK ("quantity" >= 0)
);
REVOKE ALL ON "StockBalance" FROM PUBLIC, gl_auth, gl_tenant;
ALTER TABLE "StockBalance" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StockBalance" FORCE ROW LEVEL SECURITY;
