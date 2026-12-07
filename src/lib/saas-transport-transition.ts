import {z} from 'zod';
import {transportOrderStatuses,canTransitionTransportOrder,type TransportOrderStatus} from './saas-transport-order-input';

export const transportTransitionInput=z.object({
 version:z.number().int().min(0).max(2147483646),
 status:z.enum(transportOrderStatuses),
}).strict();

export function planTransportTransition(current:{status:string;version:number},input:unknown){
 const data=transportTransitionInput.parse(input);
 if(!transportOrderStatuses.includes(current.status as TransportOrderStatus)||!Number.isInteger(current.version)||current.version<0||current.version>2147483646)return {status:'invalid_current'} as const;
 if(current.version!==data.version)return {status:'conflict'} as const;
 if(!canTransitionTransportOrder(current.status as TransportOrderStatus,data.status))return {status:'forbidden_transition'} as const;
 return {status:'accepted',previousStatus:current.status,nextStatus:data.status,previousVersion:current.version,nextVersion:current.version+1} as const;
}
// A valid lifecycle edge is necessary, not sufficient: planning, dispatch and delivery
// must additionally prove their business prerequisites before any state is persisted.
