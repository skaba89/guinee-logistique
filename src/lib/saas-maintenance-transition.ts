import {z} from 'zod';
import {maintenanceStatuses,canTransitionMaintenance,type MaintenanceStatus} from './saas-maintenance-lifecycle';

export const maintenanceTransitionInput=z.object({
 version:z.number().int().min(0).max(2147483646),
 status:z.enum(maintenanceStatuses),
}).strict();

export function planMaintenanceTransition(current:{status:string;version:number},input:unknown){
 const data=maintenanceTransitionInput.parse(input);
 if(!maintenanceStatuses.includes(current.status as MaintenanceStatus)||!Number.isInteger(current.version)||current.version<0||current.version>2147483646)return {status:'invalid_current'} as const;
 if(current.version!==data.version)return {status:'conflict'} as const;
 if(!canTransitionMaintenance(current.status as MaintenanceStatus,data.status))return {status:'forbidden_transition'} as const;
 return {status:'accepted',previousStatus:current.status,nextStatus:data.status,previousVersion:current.version,nextVersion:current.version+1} as const;
}
