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

export function qualifyTransportPlanning(order:{status:string;version:number;pickupFrom:Date;deliveryUntil:Date;weightKg:number|null},vehicle:{status:string;payloadKg:number|null},driver:{status:string},input:unknown){
 const parsed=transportPlanningInput.safeParse(input);
 if(!parsed.success)return 'invalid' as const;
 const data=parsed.data;
 if(!Number.isSafeInteger(order.version)||order.version<0||order.version!==data.version)return 'conflict' as const;
 if(order.status!=='confirmed')return 'invalid_status' as const;
 const start=Date.parse(data.startsAt),end=Date.parse(data.endsAt),pickup=order.pickupFrom.getTime(),delivery=order.deliveryUntil.getTime();
 if(!Number.isFinite(pickup)||!Number.isFinite(delivery)||pickup>delivery||start>pickup||end<delivery)return 'window_not_covered' as const;
 if(vehicle.status!=='available'||driver.status!=='available')return 'unavailable_resource' as const;
 const capacity=transportCapacity(order.weightKg,vehicle.payloadKg);
 if(capacity!=='fits')return capacity==='unknown'?'unknown_capacity' as const:'exceeds_capacity' as const;
 return 'eligible' as const;
}
// Eligibility does not establish tenant ownership or reserve resources. Recheck under transactional locks.
