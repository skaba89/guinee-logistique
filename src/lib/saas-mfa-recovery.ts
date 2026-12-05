import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

// Each code has 128 random bits. Store only digests, never the displayed code.
// Consumption must be atomic in the future challenge transaction.
export function newRecoveryCodes(count = 8): string[] {
  if (!Number.isInteger(count) || count < 1 || count > 16) throw new Error('Invalid recovery code count');
  return Array.from({length: count}, () => randomBytes(16).toString('hex').toUpperCase().match(/.{4}/g)!.join('-'));
}

export function recoveryDigest(code: string): string | null {
  const normalized = code.trim().toUpperCase();
  if (!/^(?:[0-9A-F]{4}-){7}[0-9A-F]{4}$/.test(normalized)) return null;
  return createHash('sha256').update('gl-mfa-recovery-v1:' + normalized).digest('hex');
}

export function matchesRecoveryCode(code: string, digest: string): boolean {
  const candidate = recoveryDigest(code);
  if (!candidate || !/^[a-f0-9]{64}$/.test(digest)) return false;
  return timingSafeEqual(Buffer.from(candidate, 'hex'), Buffer.from(digest, 'hex'));
}
