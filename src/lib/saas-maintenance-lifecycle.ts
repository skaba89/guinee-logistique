export const maintenanceStatuses=['planned','in_progress','completed','cancelled'] as const;
export type MaintenanceStatus=typeof maintenanceStatuses[number];

const transitions:Record<MaintenanceStatus,readonly MaintenanceStatus[]>={
 planned:['in_progress','cancelled'],
 in_progress:['completed','cancelled'],
 completed:[],
 cancelled:[],
};

export function canTransitionMaintenance(from:MaintenanceStatus,to:MaintenanceStatus):boolean{
 return transitions[from]?.includes(to)??false;
}

export function maintenanceDue(scheduledAt:Date,dueOdometerKm:number|null,currentOdometerKm:number|null,now:Date):'due'|'upcoming'|'unknown'{
 if(!Number.isFinite(scheduledAt.getTime())||!Number.isFinite(now.getTime()))return 'unknown';
 if(scheduledAt.getTime()<=now.getTime())return 'due';
 if(dueOdometerKm===null)return 'upcoming';
 if(!Number.isSafeInteger(dueOdometerKm)||dueOdometerKm<0||currentOdometerKm===null||!Number.isSafeInteger(currentOdometerKm)||currentOdometerKm<0)return 'unknown';
 return currentOdometerKm>=dueOdometerKm?'due':'upcoming';
}
