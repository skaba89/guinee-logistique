CREATE TABLE "MfaChallenge" (
  "tokenHash" TEXT PRIMARY KEY CHECK ("tokenHash" ~ '^[0-9a-f]{64}$'),
  "organizationId" TEXT NOT NULL,
  "accountId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "consumedAt" TIMESTAMP(3),
  "attempts" INTEGER NOT NULL DEFAULT 0 CHECK ("attempts" BETWEEN 0 AND 5),
  CONSTRAINT "MfaChallenge_membership_fkey" FOREIGN KEY ("organizationId","accountId") REFERENCES "Membership"("organizationId","accountId") ON DELETE CASCADE ON UPDATE CASCADE,
  CHECK ("expiresAt" > "createdAt" AND "expiresAt" <= "createdAt" + INTERVAL '5 minutes'),
  CHECK ("consumedAt" IS NULL OR ("consumedAt" >= "createdAt" AND "consumedAt" < "expiresAt"))
);
CREATE INDEX "MfaChallenge_organizationId_accountId_idx" ON "MfaChallenge"("organizationId","accountId");
CREATE INDEX "MfaChallenge_expiresAt_idx" ON "MfaChallenge"("expiresAt");
REVOKE ALL ON "MfaChallenge" FROM PUBLIC, gl_auth, gl_tenant;
ALTER TABLE "MfaChallenge" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MfaChallenge" FORCE ROW LEVEL SECURITY;
