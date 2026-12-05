CREATE TYPE "VehicleCategory" AS ENUM ('truck','van','trailer','other');
CREATE TYPE "VehicleStatus" AS ENUM ('available','maintenance','inactive');
CREATE TABLE "Vehicle" (
  "id" TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "registrationCountry" TEXT NOT NULL CHECK ("registrationCountry" ~ '^[A-Z]{2}$'),
  "registration" TEXT NOT NULL CHECK (length("registration") BETWEEN 1 AND 32 AND "registration" ~ '^[A-Za-z0-9]+([ -]+[A-Za-z0-9]+)*$'),
  "normalizedRegistration" TEXT NOT NULL CHECK ("normalizedRegistration" = upper(regexp_replace("registration", '[ -]', '', 'g'))),
  "category" "VehicleCategory" NOT NULL,
  "make" TEXT CHECK (length("make") BETWEEN 1 AND 80),
  "model" TEXT CHECK (length("model") BETWEEN 1 AND 80),
  "payloadKg" INTEGER CHECK ("payloadKg" > 0),
  "status" "VehicleStatus" NOT NULL DEFAULT 'available',
  "version" INTEGER NOT NULL DEFAULT 0 CHECK ("version" >= 0),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX "Vehicle_organizationId_id_key" ON "Vehicle"("organizationId","id");
CREATE UNIQUE INDEX "Vehicle_org_country_plate_key" ON "Vehicle"("organizationId","registrationCountry","normalizedRegistration");
CREATE INDEX "Vehicle_organizationId_status_idx" ON "Vehicle"("organizationId","status");
-- Dormant schema: enable runtime access only with the audited fleet service and mutation audit.
REVOKE ALL ON "Vehicle" FROM PUBLIC, gl_auth, gl_tenant;
ALTER TABLE "Vehicle" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Vehicle" FORCE ROW LEVEL SECURITY;
