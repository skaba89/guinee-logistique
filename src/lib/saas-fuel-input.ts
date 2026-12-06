import {z} from 'zod';

// Integer millilitres and minor currency units avoid floating-point monetary drift.
export const fuelInput=z.object({
 vehicleId:z.string().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/),
 eventId:z.string().min(1).max(128).regex(/^[A-Za-z0-9._:-]+$/),
 volumeMl:z.number().int().min(1).max(2000000),
 amountMinor:z.number().int().min(1).max(2147483647),
 currency:z.enum(['GNF','XOF','USD','EUR']),
 odometerKm:z.number().int().min(0).max(10000000),
 recordedAt:z.string().datetime({offset:true}),
}).strict();

export function parseFuelEntry(input:unknown,now:Date){
 const value=fuelInput.parse(input),recordedAt=new Date(value.recordedAt);
 if(!Number.isFinite(now.getTime())||!Number.isFinite(recordedAt.getTime())||recordedAt.getTime()>now.getTime()+300000)throw new Error('Horodatage carburant invalide');
 return {...value,recordedAt};
}
