import {z} from 'zod';

const entityId=z.string().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/);
const place=z.string().trim().min(1).max(200);
export const transportOrderInput=z.object({
 customerId:entityId,
 eventId:z.string().min(1).max(128).regex(/^[A-Za-z0-9._:-]+$/),
 origin:place,
 destination:place,
 pickupFrom:z.string().datetime({offset:true}),
 pickupUntil:z.string().datetime({offset:true}),
 deliveryUntil:z.string().datetime({offset:true}),
 weightKg:z.number().int().min(1).max(2147483647).optional(),
}).strict().superRefine((data,ctx)=>{
 const start=Date.parse(data.pickupFrom),end=Date.parse(data.pickupUntil),delivery=Date.parse(data.deliveryUntil);
 if(![start,end,delivery].every(Number.isFinite)||start>end||end>delivery||delivery-start>90*86400000){
  ctx.addIssue({code:'custom',path:['deliveryUntil'],message:'Fenêtre de transport invalide'});
 }
});

export const transportOrderStatuses=['draft','confirmed','planned','in_progress','delivered','cancelled'] as const;
export type TransportOrderStatus=typeof transportOrderStatuses[number];
const transitions:Record<TransportOrderStatus,readonly TransportOrderStatus[]>={
 draft:['confirmed','cancelled'],
 confirmed:['planned','cancelled'],
 planned:['in_progress','cancelled'],
 in_progress:['delivered'],
 delivered:[],
 cancelled:[],
};
export function canTransitionTransportOrder(from:TransportOrderStatus,to:TransportOrderStatus){
 return transitions[from]?.includes(to)??false;
}
