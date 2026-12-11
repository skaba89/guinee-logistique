import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

// Server-side envelope. Key management is external; no fallback key.
// Bind ciphertext to the account and purpose to prevent record substitution.
function aad(accountId: string): Buffer {
  if (typeof accountId !== 'string' || !accountId.trim() || accountId.length > 128) throw new Error('Invalid MFA context');
  return Buffer.from(JSON.stringify(['gl-mfa-totp-v1', accountId]), 'utf8');
}
function validateKey(key: Buffer) {
  if (key.length !== 32) throw new Error('Invalid MFA encryption key');
}
export function encryptMfaSecret(secret: Buffer, key: Buffer, accountId: string): string {
  validateKey(key);
  if (secret.length !== 20) throw new Error('Invalid TOTP secret');
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce, { authTagLength: 16 });
  cipher.setAAD(aad(accountId));
  const encrypted = Buffer.concat([cipher.update(secret), cipher.final()]);
  return ['v1', nonce.toString('hex'), encrypted.toString('hex'), cipher.getAuthTag().toString('hex')].join('.');
}
export function decryptMfaSecret(envelope: string, key: Buffer, accountId: string): Buffer {
  validateKey(key);
  if (!/^v1\.[a-f0-9]{24}\.[a-f0-9]{40}\.[a-f0-9]{32}$/.test(envelope)) throw new Error('Invalid MFA envelope');
  const [, nonce, encrypted, tag] = envelope.split('.');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(nonce, 'hex'), { authTagLength: 16 });
  decipher.setAAD(aad(accountId));
  decipher.setAuthTag(Buffer.from(tag, 'hex'));
  return Buffer.concat([decipher.update(Buffer.from(encrypted, 'hex')), decipher.final()]);
}
