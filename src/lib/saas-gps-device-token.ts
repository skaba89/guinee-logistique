import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

// Device tokens are distinct from session and MFA challenge tokens.
// Persist only the digest; resolve organization and vehicle from trusted server storage.
export function gpsDeviceDigest(token:string):string|null {
  if(!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const bytes=Buffer.from(token,'base64url');
  if(bytes.length!==32 || bytes.toString('base64url')!==token) return null;
  return createHash('sha256').update('gl-gps-device-v1:').update(bytes).digest('hex');
}
export function newGpsDeviceToken() {
  const token=randomBytes(32).toString('base64url');
  const digest=gpsDeviceDigest(token);
  if(!digest) throw new Error('GPS token generation failed');
  return {token,digest};
}
export function matchesGpsDeviceToken(token:string,digest:string):boolean {
  const candidate=gpsDeviceDigest(token);
  if(!candidate||!/^[a-f0-9]{64}$/.test(digest)) return false;
  return timingSafeEqual(Buffer.from(candidate,'hex'),Buffer.from(digest,'hex'));
}
