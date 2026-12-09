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
