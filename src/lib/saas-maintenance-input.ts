import {z} from 'zod';

// Maintenance requests are tenant-scoped by the service, never by client input.
export const maintenanceInput=z.object({
 vehicleId:z.string().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/),
 eventId:z.string().min(1).max(128).regex(/^[A-Za-z0-9._:-]+$/),
 category:z.enum(['preventive','corrective','inspection']),
 summary:z.string().trim().min(1).max(200),
 scheduledAt:z.string().datetime({offset:true}),
 dueOdometerKm:z.number().int().min(0).max(10000000).optional(),
}).strict();

export function parseMaintenanceRequest(input:unknown,now:Date){
 const value=maintenanceInput.parse(input),scheduledAt=new Date(value.scheduledAt);
 if(!Number.isFinite(now.getTime())||!Number.isFinite(scheduledAt.getTime())||scheduledAt.getTime()>now.getTime()+366*86400000)throw new Error('Date de maintenance invalide');
 return {...value,scheduledAt};
}
