import {z} from 'zod';
const id=z.string().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/);
export const transportPlanningInput=z.object({
 version:z.number().int().min(0).max(2147483646),
 vehicleId:id,driverId:id,
 startsAt:z.string().datetime({offset:true}),
 endsAt:z.string().datetime({offset:true}),
}).strict().refine(value=>{
 const start=Date.parse(value.startsAt),end=Date.parse(value.endsAt);
 return Number.isFinite(start)&&Number.isFinite(end)&&end>start&&end-start<=30*86400000;
},{message:'Invalid planning window'});
export function transportCapacity(weightKg:number|null,payloadKg:number|null):'fits'|'exceeds'|'unknown'{
 if(weightKg===null||payloadKg===null||!Number.isSafeInteger(weightKg)||!Number.isSafeInteger(payloadKg)||weightKg<=0||payloadKg<=0)return 'unknown';
 return weightKg<=payloadKg?'fits':'exceeds';
}
// The service must prove tenant ownership, availability, non-overlap and order version in a single transaction.
