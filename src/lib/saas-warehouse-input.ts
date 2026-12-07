import {z} from 'zod';

const warehouseCode=z.string().trim().min(1).max(32).regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/).transform(value=>value.toUpperCase());
const entityId=z.string().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/);
export const warehouseInput=z.object({
 code:warehouseCode,
 name:z.string().trim().min(1).max(150),
 address:z.string().trim().min(1).max(250).optional(),
 country:z.string().trim().regex(/^[A-Za-z]{2}$/).transform(value=>value.toUpperCase()),
}).strict();

export const warehouseLocationInput=z.object({
 warehouseId:entityId,
 code:warehouseCode,
 name:z.string().trim().min(1).max(150),
 kind:z.enum(['receiving','storage','picking','dispatch','quarantine']),
}).strict();
