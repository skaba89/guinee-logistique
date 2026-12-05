import { encodeTotpSecret } from './saas-totp';

// Server-only URI builder. Never log, cache, or transmit the URI to a third-party QR service.
// Enrollment must be authenticated and confirmed before enabling MFA.
export function enrollmentUri(secret: Buffer, email: string): string {
  const account = email.trim();
  if (!account || account.length > 254 || /[:\u0000-\u001f\u007f]/.test(account)) throw new Error('Invalid enrollment account');
  const issuer = 'LogistiQ 360 Africa';
  const query = new URLSearchParams({secret: encodeTotpSecret(secret), issuer, algorithm: 'SHA1', digits: '6', period: '30'});
  return 'otpauth://totp/' + encodeURIComponent(issuer) + ':' + encodeURIComponent(account) + '?' + query.toString();
}
