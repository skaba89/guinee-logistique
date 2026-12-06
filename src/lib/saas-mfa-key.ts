// Server-side only. No fallback, whitespace normalization or implicit key generation.
export function parseMfaKey(value: string | undefined): Buffer {
  if (!value || !/^[a-fA-F0-9]{64}$/.test(value)) throw new Error('MFA encryption key missing or invalid');
  return Buffer.from(value,'hex');
}

export function configuredMfaKey(): Buffer {
  return parseMfaKey(process.env.SAAS_MFA_ENCRYPTION_KEY);
}
