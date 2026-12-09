import {evaluateMfaVerification} from './saas-mfa-verification';
type RecordState=Parameters<typeof evaluateMfaVerification>[0];
export function planMfaMutation(record:RecordState,secret:Buffer,input:unknown,nowMs:number){
 const result=evaluateMfaVerification(record,secret,input,nowMs);
 if(result.status==='invalid')return {status:'reject'} as const;
 if(result.status==='invalid_code')return {status:'increment_attempt',expectedAttempts:record.attempts,nextAttempts:record.attempts+1} as const;
 return {status:'consume',expectedAttempts:record.attempts,expectedCounter:record.lastAcceptedCounter,nextCounter:result.counter,consumedAt:new Date(nowMs)} as const;
}
// Never issue a session until the locked DB transaction has committed consumption and counter.
