export type GpsFreshness='recent'|'delayed'|'stale'|'unknown';
export function gpsFreshness(observedAt:Date|null,now:Date):GpsFreshness{
 if(!(observedAt instanceof Date)||!(now instanceof Date))return 'unknown';
 const age=now.getTime()-observedAt.getTime();
 if(!Number.isFinite(age)||age<0)return 'unknown';
 if(age<=5*60*1000)return 'recent';
 if(age<=60*60*1000)return 'delayed';
 return 'stale';
}
