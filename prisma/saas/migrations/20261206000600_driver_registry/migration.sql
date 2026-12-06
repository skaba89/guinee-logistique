CREATE TYPE "DriverStatus" AS ENUM ('available','unavailable','inactive');
CREATE TABLE "Driver" (
 "id" TEXT PRIMARY KEY,
 "organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 "employeeCode" TEXT NOT NULL CHECK ("employeeCode" ~ '^[A-Z0-9][A-Z0-9_-]{0,31}$'),
 "displayName" TEXT NOT NULL CHECK (char_length(btrim("displayName")) BETWEEN 1 AND 150),
 "status" "DriverStatus" NOT NULL DEFAULT 'available',
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "Driver_organizationId_id_key" ON "Driver"("organizationId","id");
CREATE UNIQUE INDEX "Driver_organizationId_employeeCode_key" ON "Driver"("organizationId","employeeCode");
CREATE INDEX "Driver_organizationId_status_idx" ON "Driver"("organizationId","status");
REVOKE ALL ON "Driver" FROM PUBLIC, gl_auth, gl_tenant;
ALTER TABLE "Driver" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Driver" FORCE ROW LEVEL SECURITY;
CREATE POLICY driver_read ON "Driver" FOR SELECT TO gl_tenant USING (
 "organizationId"=NULLIF(current_setting('gl.organization_id',true),'')
 AND NULLIF(current_setting('gl.portal_account_id',true),'') IS NULL
 AND NULLIF(current_setting('gl.collector_id',true),'') IS NULL
);
CREATE POLICY driver_create ON "Driver" FOR INSERT TO gl_tenant WITH CHECK (
 "organizationId"=NULLIF(current_setting('gl.organization_id',true),'')
 AND NULLIF(current_setting('gl.portal_account_id',true),'') IS NULL
 AND NULLIF(current_setting('gl.collector_id',true),'') IS NULL
 AND EXISTS (SELECT 1 FROM "Membership" m WHERE m."organizationId"="Driver"."organizationId" AND m."accountId"=NULLIF(current_setting('gl.driver_actor',true),'') AND m.active AND m.role IN ('admin','manager'))
);
GRANT SELECT, INSERT ON "Driver" TO gl_tenant;
