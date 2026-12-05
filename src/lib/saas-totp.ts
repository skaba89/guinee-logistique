import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

// RFC 6238, SHA-1, six digits, 30 seconds; server-only primitive.
// The caller MUST atomically persist the accepted counter and throttle attempts.
// This module alone does not enable MFA or authorize any session.
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function newTotpSecret(): Buffer { return randomBytes(20); }

export function encodeTotpSecret(secret: Buffer): string {
  if (secret.length !== 20) throw new Error('Invalid TOTP secret length');
  let bits = 0, value = 0, result = '';
  for (const byte of secret) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) { bits -= 5; result += alphabet[(value >>> bits) & 31]; }
  }
  if (bits) result += alphabet[(value << (5 - bits)) & 31];
  return result;
}

function codeAt(secret: Buffer, counter: number): string {
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac('sha1', secret).update(message).digest();
  const offset = digest[digest.length - 1] & 15;
  return ((digest.readUInt32BE(offset) & 0x7fffffff) % 1000000).toString().padStart(6, '0');
}

export function matchTotpCounter(secret: Buffer, code: string, nowMs: number, lastAcceptedCounter: number | null): number | null {
  if (secret.length !== 20 || !/^\d{6}$/.test(code) || !Number.isSafeInteger(nowMs) || nowMs < 0 ||
      (lastAcceptedCounter !== null && (!Number.isSafeInteger(lastAcceptedCounter) || lastAcceptedCounter < 0))) return null;
  const current = Math.floor(nowMs / 30000);
  const supplied = Buffer.from(code, 'ascii');
  let matched: number | null = null;
  for (const counter of [current - 1, current, current + 1]) {
    if (counter < 0) continue;
    const equal = timingSafeEqual(supplied, Buffer.from(codeAt(secret, counter), 'ascii'));
    if (equal && (lastAcceptedCounter === null || counter > lastAcceptedCounter)) matched = counter;
  }
  return matched;
}
