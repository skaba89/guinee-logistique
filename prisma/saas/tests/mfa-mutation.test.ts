/// <reference types="bun-types" />
import {test,expect} from 'bun:test';
import {newMfaChallenge} from '../../../src/lib/saas-mfa-challenge';
import {planMfaMutation} from '../../../src/lib/saas-mfa-mutation';
test('MFA mutation distinguishes invalid attempts, consumption and replay',()=>{
 const now=59000,secret=Buffer.from('12345678901234567890'),challenge=newMfaChallenge(now);
 const record={tokenHash:challenge.digest,expiresAt:challenge.expiresAt,consumedAt:null,attempts:0,lastAcceptedCounter:null};
 const input={challenge:challenge.token,code:'287082'};
 expect(planMfaMutation(record,secret,input,now).status).toBe('consume');
 expect(planMfaMutation(record,secret,{...input,code:'000000'},now).status).toBe('increment_attempt');
 expect(planMfaMutation({...record,attempts:5},secret,input,now).status).toBe('reject');
 expect(planMfaMutation({...record,consumedAt:new Date(now)},secret,input,now).status).toBe('reject');
});

test('MFA mutation rejects expired and divergent challenges and bounds final attempt',()=>{
 const now=59000,secret=Buffer.from('12345678901234567890'),challenge=newMfaChallenge(now);
 const record={tokenHash:challenge.digest,expiresAt:challenge.expiresAt,consumedAt:null,attempts:4,lastAcceptedCounter:null};
 const input={challenge:challenge.token,code:'287082'};
 expect(planMfaMutation(record,secret,{...input,code:'000000'},now)).toEqual({status:'increment_attempt',expectedAttempts:4,nextAttempts:5});
 expect(planMfaMutation(record,secret,input,challenge.expiresAt.getTime()).status).toBe('reject');
 expect(planMfaMutation(record,secret,{...input,challenge:newMfaChallenge(now).token},now).status).toBe('reject');
 expect(planMfaMutation({...record,lastAcceptedCounter:BigInt(1)},secret,input,now).status).not.toBe('consume');
});


test('MFA challenge rejects invalid clocks and exact expiration',async()=>{
 const {isChallengeCurrent,MFA_CHALLENGE_TTL_MS,challengeDigest}=await import('../../../src/lib/saas-mfa-challenge');
 const now=1000000,challenge=newMfaChallenge(now);
 expect(challengeDigest(challenge.token)).toBe(challenge.digest);
 expect(challengeDigest(challenge.token+'=')).toBeNull();
 expect(isChallengeCurrent(challenge.expiresAt,now)).toBe(true);
 expect(isChallengeCurrent(challenge.expiresAt,now-1)).toBe(false);
 expect(isChallengeCurrent(challenge.expiresAt,now+MFA_CHALLENGE_TTL_MS)).toBe(false);
 expect(()=>newMfaChallenge(NaN)).toThrow();
 expect(()=>newMfaChallenge(-1)).toThrow();
});

test('MFA rejects corrupt persisted counters without incrementing attempts',()=>{const now=59000,secret=Buffer.from('12345678901234567890'),challenge=newMfaChallenge(now);for(const lastAcceptedCounter of [BigInt(-1),BigInt('9007199254740993')])expect(planMfaMutation({tokenHash:challenge.digest,expiresAt:challenge.expiresAt,consumedAt:null,attempts:0,lastAcceptedCounter},secret,{challenge:challenge.token,code:'287082'},now).status).toBe('reject');});
