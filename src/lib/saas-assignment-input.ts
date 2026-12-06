import {z} from 'zod';

// Tenant and actor are resolved from the authenticated session, not the payload.
export const assignmentInput=z.object({
 vehicleId:z.string().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/),
 driverId:z.string().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/),
 startsAt:z.string().datetime({offset:true}),
 endsAt:z.string().datetime({offset:true}),
}).strict().refine(value=>{
 const start=Date.parse(value.startsAt),end=Date.parse(value.endsAt);
 return Number.isFinite(start)&&Number.isFinite(end)&&end>start&&end-start<=30*24*60*60*1000;
},{message:'Période d’affectation invalide'});

export function assignmentOverlaps(a:{startsAt:Date;endsAt:Date},b:{startsAt:Date;endsAt:Date}){
 const values=[a.startsAt.getTime(),a.endsAt.getTime(),b.startsAt.getTime(),b.endsAt.getTime()];
 if(!values.every(Number.isFinite)||values[0]>=values[1]||values[2]>=values[3])throw new Error('Invalid assignment interval');
 return values[0]<values[3]&&values[2]<values[1];
}
