-- Dormant persistence: no runtime role may use this table before the challenge flow is qualified.
CREATE TABLE "MfaCredential" (
  "accountId" TEXT PRIMARY KEY,
  "encryptedSecret" TEXT NOT NULL,
  "lastAcceptedCounter" BIGINT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MfaCredential_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "MfaCredential_envelope_check" CHECK ("encryptedSecret" ~ '^v1[.][0-9a-f]{24}[.][0-9a-f]{40}[.][0-9a-f]{32}$'),
  CONSTRAINT "MfaCredential_counter_check" CHECK ("lastAcceptedCounter" IS NULL OR "lastAcceptedCounter" >= 0)
);
REVOKE ALL ON "MfaCredential" FROM PUBLIC, gl_auth, gl_tenant;
ALTER TABLE "MfaCredential" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MfaCredential" FORCE ROW LEVEL SECURITY;
