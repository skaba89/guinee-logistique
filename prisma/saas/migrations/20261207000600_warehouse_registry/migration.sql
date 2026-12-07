CREATE TABLE "Warehouse" (
 "id" TEXT PRIMARY KEY,
 "organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "code" TEXT NOT NULL CHECK ("code" ~ '^[A-Z0-9][A-Z0-9_-]{0,31}$'),
 "name" TEXT NOT NULL CHECK (char_length(btrim("name")) BETWEEN 1 AND 150 AND "name"=btrim("name")),
 "address" TEXT CHECK (char_length(btrim("address")) BETWEEN 1 AND 250 AND "address"=btrim("address")),
 "country" TEXT NOT NULL CHECK ("country" ~ '^[A-Z]{2}$'),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE ("organizationId","id"),
 UNIQUE ("organizationId","code")
);
CREATE TABLE "WarehouseLocation" (
 "id" TEXT PRIMARY KEY,
 "organizationId" TEXT NOT NULL,
 "warehouseId" TEXT NOT NULL,
 "code" TEXT NOT NULL CHECK ("code" ~ '^[A-Z0-9][A-Z0-9_-]{0,31}$'),
 "name" TEXT NOT NULL CHECK (char_length(btrim("name")) BETWEEN 1 AND 150 AND "name"=btrim("name")),
 "kind" TEXT NOT NULL CHECK ("kind" IN ('receiving','storage','picking','dispatch','quarantine')),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY ("organizationId","warehouseId") REFERENCES "Warehouse"("organizationId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
 UNIQUE ("organizationId","warehouseId","code"),
 UNIQUE ("organizationId","id")
);
REVOKE ALL ON "Warehouse","WarehouseLocation" FROM PUBLIC, gl_auth, gl_tenant;
ALTER TABLE "Warehouse" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Warehouse" FORCE ROW LEVEL SECURITY;
ALTER TABLE "WarehouseLocation" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "WarehouseLocation" FORCE ROW LEVEL SECURITY;
