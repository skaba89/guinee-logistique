import { createHash, randomBytes } from 'node:crypto';

// Opaque short-lived challenge. Persist the digest only, bind the record to the
// account and organization, and consume it atomically with the second factor.
export const MFA_CHALLENGE_TTL_MS = 5 * 60 * 1000;
export function challengeDigest(token: string): string | null {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const bytes = Buffer.from(token, 'base64url');
  if (bytes.length !== 32 || bytes.toString('base64url') !== token) return null;
  return createHash('sha256').update('gl-mfa-challenge-v1:').update(bytes).digest('hex');
}
export function newMfaChallenge(nowMs: number) {
  if (!Number.isSafeInteger(nowMs) || nowMs < 0 || nowMs > 8640000000000000 - MFA_CHALLENGE_TTL_MS) throw new Error('Invalid challenge clock');
  const token = randomBytes(32).toString('base64url');
  return {token, digest: challengeDigest(token)!, expiresAt: new Date(nowMs + MFA_CHALLENGE_TTL_MS)};
}
export function isChallengeCurrent(expiresAt: Date, nowMs: number): boolean {
  const expiry = expiresAt.getTime();
  return Number.isSafeInteger(nowMs) && nowMs >= 0 && Number.isFinite(expiry) && expiry > nowMs && expiry - nowMs <= MFA_CHALLENGE_TTL_MS;
}
