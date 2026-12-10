/// <reference types="bun-types" />
import { test, expect } from 'bun:test';
import { planTransportTransition,transportTransitionInput } from '../../../src/lib/saas-transport-transition';
import { warehouseInput,warehouseLocationInput } from '../../../src/lib/saas-warehouse-input';
import { evaluateMfaVerification } from '../../../src/lib/saas-mfa-verification';
import { transportOrderInput,transportOrderStatuses,canTransitionTransportOrder } from '../../../src/lib/saas-transport-order-input';
import { boundedJson, BodyLimitError } from '../../../src/lib/saas-bounded-json';
import { maintenanceTransitionInput,planMaintenanceTransition } from '../../../src/lib/saas-maintenance-transition';
import { canTransitionMaintenance,maintenanceStatuses,maintenanceDue } from '../../../src/lib/saas-maintenance-lifecycle';
import { maintenanceInput,parseMaintenanceRequest } from '../../../src/lib/saas-maintenance-input';
import { fuelInput,parseFuelEntry } from '../../../src/lib/saas-fuel-input';
import { gpsPositionView } from '../../../src/lib/saas-gps-view';
import { gpsFreshness } from '../../../src/lib/saas-gps-freshness';
import { assignmentInput,assignmentOverlaps } from '../../../src/lib/saas-assignment-input';
import { gpsDeviceDigest,newGpsDeviceToken,matchesGpsDeviceToken } from '../../../src/lib/saas-gps-device-token';
import { parseGpsObservation } from '../../../src/lib/saas-gps-input';
import { parseMfaKey } from '../../../src/lib/saas-mfa-key';
import { newMfaChallenge, challengeDigest, isChallengeCurrent, MFA_CHALLENGE_TTL_MS } from '../../../src/lib/saas-mfa-challenge';
import { newRecoveryCodes, recoveryDigest, matchesRecoveryCode } from '../../../src/lib/saas-mfa-recovery';
import { enrollmentUri } from '../../../src/lib/saas-mfa-enrollment';
import { encryptMfaSecret, decryptMfaSecret } from '../../../src/lib/saas-mfa-encryption';
import { encodeTotpSecret, newTotpSecret, matchTotpCounter } from '../../../src/lib/saas-totp';
import { PrismaClient } from '../../../generated/saas';
import { hashPassword, verifyPassword, login, sessionIdentity, logout, hasRole, organizationMembers } from '../../../src/lib/saas-auth';
import { NextRequest } from 'next/server';
import { POST as loginRoute } from '../../../src/app/api/saas/auth/login/route';
import { GET as meRoute } from '../../../src/app/api/saas/auth/me/route';
import { POST as logoutRoute } from '../../../src/app/api/saas/auth/logout/route';

test('restricted auth role: credentials, tenant membership, expiry, revocation and throttling', async () => {
  const admin = new PrismaClient({ datasourceUrl: process.env.SAAS_DATABASE_URL! });
  const password = 'CI-test-only-strong-password';
  const hash = await hashPassword(password);
  expect(await verifyPassword(password, hash)).toBe(true);
  expect(await verifyPassword('wrong', hash)).toBe(false);
  await admin.organization.createMany({ data: [{ id: 'auth-a', name: 'A', slug: 'auth-a' }, { id: 'auth-b', name: 'B', slug: 'auth-b' }] });
  await admin.account.createMany({ data: [{ id: 'auth-u', email: 'auth@example.invalid', displayName: 'Test', passwordHash: hash }, { id: 'auth-other', email: 'other@example.invalid', displayName: 'Other tenant', passwordHash: hash }] });
  await admin.membership.create({ data: { organizationId: 'auth-a', accountId: 'auth-u', role: 'admin' } });
  await admin.membership.create({ data: { organizationId: 'auth-b', accountId: 'auth-other', role: 'admin' } });
  try {
    expect((await login('auth@example.invalid', 'wrong', 'auth-a')).status).toBe('invalid');
    expect((await login('auth@example.invalid', password, 'auth-b')).status).toBe('invalid');
    const result = await login('auth@example.invalid', password, 'auth-a');
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') throw new Error('Login failed');
    const identity = await sessionIdentity(result.token);
    expect(identity?.organizationId).toBe('auth-a');
    expect(hasRole(identity, ['admin'])).toBe(true);
    expect(hasRole(identity, ['viewer'])).toBe(false);
    const members = await organizationMembers(result.token);
    expect(members?.map(member => member.accountId)).toEqual(['auth-u']);
    expect(await organizationMembers(undefined)).toBeNull();
    await admin.membership.update({ where: { organizationId_accountId: { organizationId: 'auth-a', accountId: 'auth-u' } }, data: { role: 'viewer' } });
    expect(await organizationMembers(result.token)).toBeNull();
    await admin.membership.update({ where: { organizationId_accountId: { organizationId: 'auth-a', accountId: 'auth-u' } }, data: { role: 'admin' } });
    expect(await sessionIdentity('invalid')).toBeNull();
    await logout(result.token);
    expect(await sessionIdentity(result.token)).toBeNull();
    const next = await login('auth@example.invalid', password, 'auth-a');
    if (next.status !== 'ok') throw new Error('Second login failed');
    await admin.membership.update({ where: { organizationId_accountId: { organizationId: 'auth-a', accountId: 'auth-u' } }, data: { active: false } });
    expect(await sessionIdentity(next.token)).toBeNull();
    expect((await login('auth@example.invalid', password, 'auth-a')).status).toBe('invalid');
    expect((await login('auth@example.invalid', password, 'auth-a')).status).toBe('limited');
    await admin.membership.update({ where: { organizationId_accountId: { organizationId: 'auth-a', accountId: 'auth-u' } }, data: { active: true } });
    await admin.session.updateMany({ where: { accountId: 'auth-u' }, data: { expiresAt: new Date(0) } });
    expect(await sessionIdentity(next.token)).toBeNull();
  } finally {
    await admin.session.deleteMany({ where: { accountId: { in: ['auth-u', 'auth-other'] } } });
    await admin.membership.deleteMany({ where: { accountId: { in: ['auth-u', 'auth-other'] } } });
    await admin.account.deleteMany({ where: { id: { in: ['auth-u', 'auth-other'] } } });
    await admin.organization.deleteMany({ where: { id: { in: ['auth-a', 'auth-b'] } } });
    await admin.loginAttempt.deleteMany({});
    await admin.$disconnect();
  }
}, 30000);

test('HTTP auth: origin check, cookie flags, identity and logout', async () => {
  const admin = new PrismaClient({ datasourceUrl: process.env.SAAS_DATABASE_URL! });
  const origin = 'https://saas.example.invalid';
  process.env.SAAS_AUTH_ENABLED = 'true';
  process.env.SAAS_PUBLIC_ORIGIN = origin;
  const password = 'CI-http-strong-password';
  const passwordHash = await hashPassword(password);
  await admin.organization.create({ data: { id: 'http-org', name: 'HTTP', slug: 'http-org' } });
  await admin.account.create({ data: { id: 'http-user', email: 'http@example.invalid', displayName: 'HTTP', passwordHash } });
  await admin.membership.create({ data: { organizationId: 'http-org', accountId: 'http-user', role: 'viewer' } });
  const credentials = JSON.stringify({ email: 'http@example.invalid', password, organizationId: 'http-org' });
  const request = (requestOrigin: string) => new NextRequest(origin + '/api/saas/auth/login', { method: 'POST', headers: { origin: requestOrigin, 'content-type': 'application/json' }, body: credentials });
  try {
    expect((await loginRoute(request('https://evil.example.invalid'))).status).toBe(403);
    expect((await meRoute(new NextRequest(origin + '/api/saas/auth/me'))).status).toBe(401);
    const response = await loginRoute(request(origin));
    expect(response.status).toBe(200);
    const setCookie = response.headers.get('set-cookie')!;
    expect(setCookie.toLowerCase()).toContain('httponly');
    expect(setCookie.toLowerCase()).toContain('secure');
    expect(setCookie.toLowerCase()).toContain('samesite=strict');
    const cookie = setCookie.split(';')[0];
    const me = () => meRoute(new NextRequest(origin + '/api/saas/auth/me', { headers: { cookie } }));
    expect(await (await me()).json()).toEqual({ accountId: 'http-user', organizationId: 'http-org', role: 'viewer', displayName: 'HTTP' });
    const end = (requestOrigin: string) => logoutRoute(new NextRequest(origin + '/api/saas/auth/logout', { method: 'POST', headers: { origin: requestOrigin, cookie } }));
    expect((await end('https://evil.example.invalid')).status).toBe(403);
    expect((await me()).status).toBe(200);
    expect((await end(origin)).status).toBe(200);
    expect((await me()).status).toBe(401);
  } finally {
    await admin.session.deleteMany({ where: { accountId: 'http-user' } });
    await admin.membership.deleteMany({ where: { accountId: 'http-user' } });
    await admin.account.delete({ where: { id: 'http-user' } });
    await admin.organization.delete({ where: { id: 'http-org' } });
    await admin.loginAttempt.deleteMany({});
    await admin.$disconnect();
  }
}, 30000);

test('TOTP core: RFC vectors, bounded clock skew and replay counter', () => {
  const secret = Buffer.from('12345678901234567890', 'ascii');
  expect(encodeTotpSecret(secret)).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  expect(newTotpSecret().length).toBe(20);
  for (const [seconds, code] of [[59,'287082'],[1111111109,'081804'],[1111111111,'050471'],[1234567890,'005924'],[2000000000,'279037'],[20000000000,'353130']] as const) {
    const counter = Math.floor(seconds / 30);
    expect(matchTotpCounter(secret, code, seconds * 1000, null)).toBe(counter);
    expect(matchTotpCounter(secret, code, seconds * 1000, counter)).toBeNull();
  }
  expect(matchTotpCounter(secret,'287082',60000,null)).toBe(1);
  expect(matchTotpCounter(secret,'287082',0,null)).toBe(1);
  expect(matchTotpCounter(secret,'287082',90000,null)).toBeNull();
  expect(matchTotpCounter(secret,'12345',59000,null)).toBeNull();
  expect(matchTotpCounter(secret,'287082',-1,null)).toBeNull();
  expect(matchTotpCounter(Buffer.alloc(1),'287082',59000,null)).toBeNull();
});

test('MFA envelope authenticates ciphertext and binds it to its account', () => {
  const key = Buffer.alloc(32, 7);
  const secret = Buffer.alloc(20, 42);
  const envelope = encryptMfaSecret(secret, key, 'account-a');
  expect(decryptMfaSecret(envelope, key, 'account-a')).toEqual(secret);
  expect(encryptMfaSecret(secret, key, 'account-a')).not.toBe(envelope);
  expect(() => decryptMfaSecret(envelope, key, 'account-b')).toThrow();
  expect(() => decryptMfaSecret(envelope, Buffer.alloc(32, 8), 'account-a')).toThrow();
  for (const index of [1, 2, 3]) {
    const parts = envelope.split('.');
    parts[index] = (parts[index][0] === '0' ? '1' : '0') + parts[index].slice(1);
    expect(() => decryptMfaSecret(parts.join('.'), key, 'account-a')).toThrow();
  }
  expect(() => decryptMfaSecret(envelope + '0', key, 'account-a')).toThrow();
  expect(() => encryptMfaSecret(secret, Buffer.alloc(16), 'account-a')).toThrow();
  expect(() => encryptMfaSecret(Buffer.alloc(19), key, 'account-a')).toThrow();
  expect(() => encryptMfaSecret(secret, key, '')).toThrow();
});

test('MFA enrollment URI encodes account and issuer without query injection', () => {
  const secret = Buffer.from('12345678901234567890');
  const uri = new URL(enrollmentUri(secret, 'user+test@example.invalid'));
  expect(uri.protocol).toBe('otpauth:');
  expect(uri.hostname).toBe('totp');
  expect(decodeURIComponent(uri.pathname)).toBe('/LogistiQ 360 Africa:user+test@example.invalid');
  expect(uri.searchParams.get('secret')).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  expect(uri.searchParams.get('issuer')).toBe('LogistiQ 360 Africa');
  expect(uri.searchParams.get('algorithm')).toBe('SHA1');
  expect(uri.searchParams.get('digits')).toBe('6');
  expect(uri.searchParams.get('period')).toBe('30');
  expect(() => enrollmentUri(secret, 'bad:label')).toThrow();
  expect(() => enrollmentUri(secret, '')).toThrow();
  expect(() => enrollmentUri(Buffer.alloc(1), 'user@example.invalid')).toThrow();
});

test('recovery codes have strict format and digest comparison', () => {
  const codes = newRecoveryCodes();
  expect(codes.length).toBe(8);
  expect(new Set(codes).size).toBe(8);
  const digest = recoveryDigest(codes[0]);
  expect(digest).toMatch(/^[a-f0-9]{64}$/);
  if (!digest) throw new Error('Missing digest');
  expect(matchesRecoveryCode(codes[0].toLowerCase(), digest)).toBe(true);
  expect(matchesRecoveryCode(codes[1], digest)).toBe(false);
  expect(matchesRecoveryCode('invalid', digest)).toBe(false);
  expect(matchesRecoveryCode(codes[0], 'invalid')).toBe(false);
  expect(() => newRecoveryCodes(0)).toThrow();
  expect(() => newRecoveryCodes(17)).toThrow();
});

test('MFA challenge is opaque, canonical and expires at the exact boundary', () => {
  const now = 1700000000000;
  const challenge = newMfaChallenge(now);
  expect(challenge.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(challenge.digest).toMatch(/^[a-f0-9]{64}$/);
  expect(challengeDigest(challenge.token)).toBe(challenge.digest);
  expect(newMfaChallenge(now).digest).not.toBe(challenge.digest);
  expect(challengeDigest('invalid')).toBeNull();
  expect(challengeDigest('A'.repeat(42)+'B')).toBeNull();
  expect(isChallengeCurrent(challenge.expiresAt, now)).toBe(true);
  expect(isChallengeCurrent(challenge.expiresAt, now+MFA_CHALLENGE_TTL_MS-1)).toBe(true);
  expect(isChallengeCurrent(challenge.expiresAt, now+MFA_CHALLENGE_TTL_MS)).toBe(false);
  expect(isChallengeCurrent(challenge.expiresAt, now-1)).toBe(false);
  expect(isChallengeCurrent(new Date(NaN), now)).toBe(false);
  expect(() => newMfaChallenge(-1)).toThrow();
});

test('MFA key configuration fails closed without leaking key contents', () => {
  expect(parseMfaKey('ab'.repeat(32))).toEqual(Buffer.alloc(32,171));
  for (const value of [undefined,'','ab'.repeat(31),'zz'.repeat(32),' '+ 'ab'.repeat(32), 'ab'.repeat(32)+'\n']) {
    expect(()=>parseMfaKey(value)).toThrow('MFA encryption key missing or invalid');
  }
});

test('GPS observation contract rejects invalid coordinates, timestamps and tenant injection',()=>{
  const now=new Date('2026-12-06T03:00:00Z');
  const valid={eventId:'fixture-1',latitude:9.64,longitude:-13.58,observedAt:now.toISOString(),speedKmh:40,heading:180,accuracyMeters:5};
  expect(parseGpsObservation(valid,now).observedAt).toEqual(now);
  for(const invalid of [{latitude:91},{longitude:-181},{latitude:NaN},{speedKmh:-1},{heading:360},{accuracyMeters:-1},{organizationId:'foreign'},{vehicleId:'foreign'},{observedAt:'2026-12-06T03:06:00Z'},{observedAt:'2026-11-28T03:00:00Z'},{observedAt:'bad'},{eventId:'bad id'}]) {
    expect(()=>parseGpsObservation({...valid,...invalid},now)).toThrow();
  }
  expect(()=>parseGpsObservation(valid,new Date(NaN))).toThrow();
});

test('GPS device credentials are canonical, opaque and domain-separated',()=>{
  const first=newGpsDeviceToken(),second=newGpsDeviceToken();
  expect(first.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(first.digest).toMatch(/^[a-f0-9]{64}$/);
  expect(first.digest).not.toBe(second.digest);
  expect(gpsDeviceDigest(first.token)).toBe(first.digest);
  expect(gpsDeviceDigest(first.token)).not.toBe(challengeDigest(first.token));
  expect(matchesGpsDeviceToken(first.token,first.digest)).toBe(true);
  expect(matchesGpsDeviceToken(second.token,first.digest)).toBe(false);
  expect(matchesGpsDeviceToken(first.token,'invalid')).toBe(false);
  expect(gpsDeviceDigest('A'.repeat(42)+'B')).toBeNull();
  expect(gpsDeviceDigest('invalid')).toBeNull();
});

test('assignment contract rejects invalid intervals and tenant injection',()=>{
 const valid={vehicleId:'vehicle-1',driverId:'driver-1',startsAt:'2026-12-06T08:00:00Z',endsAt:'2026-12-06T10:00:00Z'};
 expect(assignmentInput.safeParse(valid).success).toBe(true);
 for(const invalid of [{endsAt:valid.startsAt},{endsAt:'2026-12-05T10:00:00Z'},{endsAt:'2027-02-01T10:00:00Z'},{organizationId:'foreign'},{actorId:'forged'},{driverId:'../driver'},{startsAt:'invalid'}]){
  expect(assignmentInput.safeParse({...valid,...invalid}).success).toBe(false);
 }
 const a={startsAt:new Date(valid.startsAt),endsAt:new Date(valid.endsAt)};
 expect(assignmentOverlaps(a,{startsAt:new Date('2026-12-06T09:00:00Z'),endsAt:new Date('2026-12-06T11:00:00Z')})).toBe(true);
 expect(assignmentOverlaps(a,{startsAt:new Date('2026-12-06T10:00:00Z'),endsAt:new Date('2026-12-06T11:00:00Z')})).toBe(false);
 expect(()=>assignmentOverlaps(a,{startsAt:new Date(NaN),endsAt:new Date()})).toThrow();
});

test('GPS freshness uses observation time, never invented positions or motion',()=>{
 const now=new Date('2026-12-06T09:00:00Z');
 const ago=(minutes:number)=>new Date(now.getTime()-minutes*60000);
 expect(gpsFreshness(null,now)).toBe('unknown');
 expect(gpsFreshness(ago(0),now)).toBe('recent');
 expect(gpsFreshness(ago(5),now)).toBe('recent');
 expect(gpsFreshness(ago(5.01),now)).toBe('delayed');
 expect(gpsFreshness(ago(60),now)).toBe('delayed');
 expect(gpsFreshness(ago(60.01),now)).toBe('stale');
 expect(gpsFreshness(ago(-1),now)).toBe('unknown');
 expect(gpsFreshness(new Date(NaN),now)).toBe('unknown');
 expect(gpsFreshness(ago(1),new Date(NaN))).toBe('unknown');
});

test('GPS display contract exposes only validated observation fields and freshness',()=>{
 const now=new Date('2026-12-06T09:00:00Z');
 const fixture={latitude:9.64,longitude:-13.58,observedAt:new Date('2026-12-06T08:59:00Z'),speedKmh:40,accuracyMeters:5,tokenHash:'must-not-expose',organizationId:'fixture'};
 expect(gpsPositionView(fixture,now)).toEqual({position:{latitude:9.64,longitude:-13.58,observedAt:'2026-12-06T08:59:00.000Z',speedKmh:40,accuracyMeters:5},freshness:'recent'});
 expect(gpsPositionView(null,now)).toEqual({position:null,freshness:'unknown'});
 expect(gpsPositionView({...fixture,latitude:91},now)).toEqual({position:null,freshness:'unknown'});
 expect(gpsPositionView({...fixture,longitude:NaN},now)).toEqual({position:null,freshness:'unknown'});
 expect(gpsPositionView({...fixture,observedAt:new Date('2026-12-06T09:01:00Z')},now)).toEqual({position:null,freshness:'unknown'});
 expect(gpsPositionView({...fixture,speedKmh:-1,accuracyMeters:Infinity},now).position).toMatchObject({speedKmh:null,accuracyMeters:null});
});

test('fuel contract enforces integer quantities, currency and tenant boundaries',()=>{
 const now=new Date('2026-12-06T12:00:00Z');
 const fixture={vehicleId:'vehicle-1',eventId:'fuel-001',volumeMl:50000,amountMinor:600000,currency:'GNF',odometerKm:125000,recordedAt:now.toISOString()};
 expect(parseFuelEntry(fixture,now)).toMatchObject({volumeMl:50000,amountMinor:600000,recordedAt:now});
 for(const invalid of [{volumeMl:0},{volumeMl:1.5},{volumeMl:2000001},{amountMinor:0},{amountMinor:2.5},{currency:'XXX'},{odometerKm:-1},{organizationId:'foreign'},{actorId:'forged'},{eventId:'bad event'},{recordedAt:'invalid'}]){
  expect(fuelInput.safeParse({...fixture,...invalid}).success).toBe(false);
 }
 expect(()=>parseFuelEntry({...fixture,recordedAt:'2026-12-06T12:06:00Z'},now)).toThrow();
 expect(()=>parseFuelEntry(fixture,new Date(NaN))).toThrow();
});

test('maintenance contract validates categories, schedule and tenant boundaries',()=>{
 const now=new Date('2026-12-06T12:00:00Z');
 const fixture={vehicleId:'vehicle-1',eventId:'maintenance-001',category:'preventive',summary:' Vidange et contrôle ',scheduledAt:'2026-12-07T08:00:00Z',dueOdometerKm:130000};
 expect(parseMaintenanceRequest(fixture,now)).toMatchObject({summary:'Vidange et contrôle',scheduledAt:new Date(fixture.scheduledAt),dueOdometerKm:130000});
 for(const invalid of [{category:'unknown'},{summary:' '},{summary:'x'.repeat(201)},{scheduledAt:'invalid'},{dueOdometerKm:-1},{dueOdometerKm:1.5},{organizationId:'foreign'},{actorId:'forged'},{status:'completed'},{vehicleId:'../vehicle'}]){
  expect(maintenanceInput.safeParse({...fixture,...invalid}).success).toBe(false);
 }
 expect(()=>parseMaintenanceRequest({...fixture,scheduledAt:'2028-01-01T00:00:00Z'},now)).toThrow();
 expect(()=>parseMaintenanceRequest(fixture,new Date(NaN))).toThrow();
});

test('maintenance lifecycle permits explicit transitions only',()=>{
 const allowed=new Set(['planned:in_progress','planned:cancelled','in_progress:completed','in_progress:cancelled']);
 for(const from of maintenanceStatuses)for(const to of maintenanceStatuses){
  expect(canTransitionMaintenance(from,to)).toBe(allowed.has(from+':'+to));
 }
});
test('maintenance due evaluation does not invent missing mileage',()=>{
 const now=new Date('2026-12-06T14:00:00Z'),future=new Date('2026-12-07T08:00:00Z');
 expect(maintenanceDue(now,null,null,now)).toBe('due');
 expect(maintenanceDue(future,null,null,now)).toBe('upcoming');
 expect(maintenanceDue(future,130000,130000,now)).toBe('due');
 expect(maintenanceDue(future,130000,129999,now)).toBe('upcoming');
 expect(maintenanceDue(future,130000,null,now)).toBe('unknown');
 expect(maintenanceDue(future,130000,-1,now)).toBe('unknown');
 expect(maintenanceDue(new Date(NaN),null,null,now)).toBe('unknown');
});

test('maintenance transition contract rejects stale versions and terminal transitions',()=>{
 expect(planMaintenanceTransition({status:'planned',version:0},{status:'in_progress',version:0})).toEqual({status:'accepted',previousStatus:'planned',nextStatus:'in_progress',previousVersion:0,nextVersion:1});
 expect(planMaintenanceTransition({status:'in_progress',version:1},{status:'completed',version:0})).toEqual({status:'conflict'});
 expect(planMaintenanceTransition({status:'planned',version:0},{status:'completed',version:0})).toEqual({status:'forbidden_transition'});
 expect(planMaintenanceTransition({status:'completed',version:2},{status:'planned',version:2})).toEqual({status:'forbidden_transition'});
 expect(planMaintenanceTransition({status:'unknown',version:0},{status:'cancelled',version:0})).toEqual({status:'invalid_current'});
 expect(planMaintenanceTransition({status:'planned',version:2147483647},{status:'cancelled',version:0})).toEqual({status:'invalid_current'});
 for(const invalid of [{version:-1},{version:1.5},{version:2147483647},{status:'unknown'},{organizationId:'foreign'},{actorId:'forged'}])expect(maintenanceTransitionInput.safeParse({version:0,status:'in_progress',...invalid}).success).toBe(false);
});

test('bounded JSON rejects oversized streams without trusting content length', async()=>{
 const bytes=new TextEncoder();
 let cancelled=false;
 const stream=new ReadableStream<Uint8Array>({
  start(controller){controller.enqueue(bytes.encode('{"data":"'));controller.enqueue(bytes.encode('é'.repeat(2048)));},
  cancel(){cancelled=true;}
 });
 const request=new Request('https://fixture.invalid',{method:'POST',body:stream,duplex:'half'} as RequestInit);
 await expect(boundedJson(request,4096)).rejects.toBeInstanceOf(BodyLimitError);
 expect(cancelled).toBe(true);
});
test('bounded JSON counts UTF-8 bytes and handles split multibyte sequences',async()=>{
 const payload=new TextEncoder().encode('{"data":"é"}');
 const stream=new ReadableStream<Uint8Array>({start(controller){
  for(const byte of payload)controller.enqueue(Uint8Array.of(byte));
  controller.close();
 }});
 const request=new Request('https://fixture.invalid',{method:'POST',body:stream,duplex:'half'} as RequestInit);
 expect(await boundedJson(request,payload.length)).toEqual({data:'é'});
 const invalid=new Request('https://fixture.invalid',{method:'POST',body:Uint8Array.of(0xff)});
 await expect(boundedJson(invalid,4096)).rejects.toThrow();
});

test('transport order validates chronological windows and refuses client tenant fields',()=>{
 const fixture={customerId:'customer-1',eventId:'tms-001',origin:' Conakry ',destination:'Kankan',pickupFrom:'2026-12-08T08:00:00Z',pickupUntil:'2026-12-08T10:00:00Z',deliveryUntil:'2026-12-09T18:00:00Z',weightKg:12000};
 expect(transportOrderInput.parse(fixture).origin).toBe('Conakry');
 for(const invalid of [{organizationId:'foreign'},{actorId:'forged'},{status:'delivered'},{weightKg:-1},{weightKg:0},{weightKg:1.5},{origin:' '},{customerId:'../customer'},{pickupUntil:'2026-12-08T07:00:00Z'},{deliveryUntil:'2026-12-08T09:00:00Z'},{deliveryUntil:'2027-12-08T09:00:00Z'}])expect(transportOrderInput.safeParse({...fixture,...invalid}).success).toBe(false);
});
test('transport order lifecycle permits only explicit transitions',()=>{
 const allowed=new Set(['draft:confirmed','draft:cancelled','confirmed:planned','confirmed:cancelled','planned:in_progress','planned:cancelled','in_progress:delivered']);
 for(const from of transportOrderStatuses)for(const to of transportOrderStatuses)expect(canTransitionTransportOrder(from,to)).toBe(allowed.has(from+':'+to));
});

test('MFA verification fails closed for invalid, expired, exhausted and replayed challenges',()=>{
 const now=59000,secret=Buffer.from('12345678901234567890'),challenge=newMfaChallenge(now);
 const input={challenge:challenge.token,code:'287082'};
 const record={tokenHash:challenge.digest,expiresAt:challenge.expiresAt,consumedAt:null,attempts:0,lastAcceptedCounter:null};
 expect(evaluateMfaVerification(record,secret,input,now)).toEqual({status:'accepted',counter:BigInt(1)});
 for(const invalid of [{...record,attempts:5},{...record,attempts:-1},{...record,consumedAt:new Date(now)},{...record,expiresAt:new Date(now)},{...record,tokenHash:'0'.repeat(64)}])expect(evaluateMfaVerification(invalid,secret,input,now)).toEqual({status:'invalid'});
 expect(evaluateMfaVerification(record,secret,{...input,accountId:'forged'},now)).toEqual({status:'invalid'});
 expect(evaluateMfaVerification(record,secret,{...input,code:'abcdef'},now)).toEqual({status:'invalid'});
 expect(evaluateMfaVerification(record,secret,{...input,code:'000000'},now)).toEqual({status:'invalid_code'});
 expect(evaluateMfaVerification({...record,lastAcceptedCounter:BigInt(1)},secret,input,now)).toEqual({status:'invalid_code'});
});

test('warehouse registry normalizes codes and refuses untrusted tenant fields',()=>{
 const fixture={code:' cky-01 ',name:' Entrepôt Conakry ',country:'gn'};
 expect(warehouseInput.parse(fixture)).toEqual({code:'CKY-01',name:'Entrepôt Conakry',country:'GN'});
 for(const invalid of [{code:'../warehouse'},{code:' '},{code:'A'.repeat(33)},{name:' '},{country:'GIN'},{organizationId:'foreign'},{active:false}])expect(warehouseInput.safeParse({...fixture,...invalid}).success).toBe(false);
 const location={warehouseId:'wh-1',code:'zone-a',name:'Zone A',kind:'storage'};
 expect(warehouseLocationInput.parse(location).code).toBe('ZONE-A');
 for(const invalid of [{warehouseId:'../wh'},{kind:'unknown'},{organizationId:'foreign'},{quantity:500},{code:'a/b'}])expect(warehouseLocationInput.safeParse({...location,...invalid}).success).toBe(false);
});

test('transport transition planning rejects stale versions, invalid states and injected fields',()=>{
 expect(planTransportTransition({status:'draft',version:0},{status:'confirmed',version:0})).toEqual({status:'accepted',previousStatus:'draft',nextStatus:'confirmed',previousVersion:0,nextVersion:1});
 expect(planTransportTransition({status:'confirmed',version:1},{status:'planned',version:0})).toEqual({status:'conflict'});
 expect(planTransportTransition({status:'draft',version:0},{status:'delivered',version:0})).toEqual({status:'forbidden_transition'});
 expect(planTransportTransition({status:'delivered',version:4},{status:'draft',version:4})).toEqual({status:'forbidden_transition'});
 expect(planTransportTransition({status:'unknown',version:0},{status:'confirmed',version:0})).toEqual({status:'invalid_current'});
 expect(planTransportTransition({status:'draft',version:2147483647},{status:'confirmed',version:0})).toEqual({status:'invalid_current'});
 for(const invalid of [{version:-1},{version:1.5},{version:2147483647},{status:'unknown'},{organizationId:'foreign'},{actorId:'forged'}])expect(transportTransitionInput.safeParse({version:0,status:'confirmed',...invalid}).success).toBe(false);
});

 test('transport planning validates duration and capacity without assuming unknown capacity',async()=>{
 const {transportPlanningInput,transportCapacity}=await import('../../../src/lib/saas-transport-planning');
 const value={version:1,vehicleId:'v1',driverId:'d1',startsAt:'2026-12-08T10:00:00Z',endsAt:'2026-12-08T12:00:00Z'};
 expect(transportPlanningInput.safeParse(value).success).toBe(true);
 expect(transportPlanningInput.safeParse({...value,endsAt:value.startsAt}).success).toBe(false);
 expect(transportPlanningInput.safeParse({...value,organizationId:'other'}).success).toBe(false);
 expect(transportCapacity(100,100)).toBe('fits');expect(transportCapacity(101,100)).toBe('exceeds');expect(transportCapacity(100,null)).toBe('unknown');
 });

test('planning eligibility requires confirmed order, matching version, full window and capacity',async()=>{
 const {qualifyTransportPlanning}=await import('../../../src/lib/saas-transport-planning');
 const input={version:1,vehicleId:'v1',driverId:'d1',startsAt:'2026-12-08T08:00:00Z',endsAt:'2026-12-08T18:00:00Z'};
 const order={status:'confirmed',version:1,pickupFrom:new Date('2026-12-08T09:00:00Z'),deliveryUntil:new Date('2026-12-08T17:00:00Z'),weightKg:100};
 const vehicle={status:'available',payloadKg:100},driver={status:'available'};
 expect(qualifyTransportPlanning(order,vehicle,driver,input)).toBe('eligible');
 expect(qualifyTransportPlanning({...order,version:2},vehicle,driver,input)).toBe('conflict');
 expect(qualifyTransportPlanning({...order,status:'draft'},vehicle,driver,input)).toBe('invalid_status');
 expect(qualifyTransportPlanning(order,vehicle,driver,{...input,endsAt:'2026-12-08T16:00:00Z'})).toBe('window_not_covered');
 expect(qualifyTransportPlanning(order,vehicle,{status:'inactive'},input)).toBe('unavailable_resource');
 expect(qualifyTransportPlanning(order,{...vehicle,payloadKg:99},driver,input)).toBe('exceeds_capacity');
 expect(qualifyTransportPlanning({...order,weightKg:null},vehicle,driver,input)).toBe('unknown_capacity');
});

test('fleet locks retain tenant-scoped canonical resource keys',async()=>{
 const {fleetResourceLockKeys}=await import('../../../src/lib/saas-fleet-locks');
 expect(fleetResourceLockKeys('a','v','d')).toEqual(['["fleet-driver","a","d"]','["fleet-vehicle","a","v"]']);
 expect(fleetResourceLockKeys('b','v','d')).not.toEqual(fleetResourceLockKeys('a','v','d'));
});

test('TMS reservation must match tenant, resources and full order window',async()=>{
 const {reservationMatches}=await import('../../../src/lib/saas-transport-reservation');
 const order={organizationId:'a',pickupFrom:new Date('2026-12-09T09:00:00Z'),deliveryUntil:new Date('2026-12-09T17:00:00Z')};
 const selection={vehicleId:'v',driverId:'d'};
 const reservation={organizationId:'a',...selection,startsAt:new Date('2026-12-09T08:00:00Z'),endsAt:new Date('2026-12-09T18:00:00Z')};
 expect(reservationMatches(order,reservation,selection)).toBe(true);
 expect(reservationMatches(order,{...reservation,organizationId:'b'},selection)).toBe(false);
 expect(reservationMatches(order,{...reservation,driverId:'other'},selection)).toBe(false);
 expect(reservationMatches(order,{...reservation,endsAt:order.pickupFrom},selection)).toBe(false);
});

test('login rejects oversized and malformed JSON before authentication',async()=>{const origin='https://saas.example.invalid';process.env.SAAS_AUTH_ENABLED='true';process.env.SAAS_PUBLIC_ORIGIN=origin;const send=(body:string,contentType='application/json')=>loginRoute(new NextRequest(origin+'/api/saas/auth/login',{method:'POST',headers:{origin,'content-type':contentType},body}));expect((await send(JSON.stringify({password:'x'.repeat(3000)}))).status).toBe(413);expect((await send('{broken')).status).toBe(400);expect((await send('{}','application/json-invalid')).status).toBe(415);});
