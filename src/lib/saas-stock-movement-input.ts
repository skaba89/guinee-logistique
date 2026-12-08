import {z} from 'zod';
const id=z.string().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/);
const common={eventId:z.string().min(1).max(128).regex(/^[A-Za-z0-9._:-]+$/),sku:id,quantity:z.number().int().min(1).max(2147483647)};
export const stockMovementInput=z.discriminatedUnion('kind',[
 z.object({...common,kind:z.literal('receipt'),destinationId:id}).strict(),
 z.object({...common,kind:z.literal('issue'),sourceId:id}).strict(),
 z.object({...common,kind:z.literal('transfer'),sourceId:id,destinationId:id}).strict(),
]).refine(value=>value.kind!=='transfer'||value.sourceId!==value.destinationId,{message:'Distinct locations required'});
// Persistence must enforce tenant ownership, atomic stock balance and event idempotency.
