import {z} from 'zod';
import {challengeDigest,isChallengeCurrent} from './saas-mfa-challenge';
import {matchTotpCounter} from './saas-totp';

export const mfaVerificationInput=z.object({
 challenge:z.string().length(43).regex(/^[A-Za-z0-9_-]+$/),
 code:z.string().regex(/^\d{6}$/),
}).strict();

export function evaluateMfaVerification(record:{tokenHash:string;expiresAt:Date;consumedAt:Date|null;attempts:number;lastAcceptedCounter:bigint|null},secret:Buffer,input:unknown,nowMs:number){
 const parsed=mfaVerificationInput.safeParse(input);
 if(!parsed.success)return {status:'invalid'} as const;
 const digest=challengeDigest(parsed.data.challenge);
 if(!digest||digest!==record.tokenHash||record.consumedAt!==null||!isChallengeCurrent(record.expiresAt,nowMs)||!Number.isInteger(record.attempts)||record.attempts<0||record.attempts>=5)return {status:'invalid'} as const;
 const previous=record.lastAcceptedCounter===null?null:Number(record.lastAcceptedCounter);
 if(previous!==null&&(!Number.isSafeInteger(previous)||previous<0))return {status:'invalid'} as const;
 const counter=matchTotpCounter(secret,parsed.data.code,nowMs,previous);
 if(counter===null)return {status:'invalid_code'} as const;
 return {status:'accepted',counter:BigInt(counter)} as const;
}
// A successful evaluation is not authorization. The caller must lock and
// recheck membership, challenge and credential in one database transaction,
// increment failed attempts and consume the challenge before issuing a session.
