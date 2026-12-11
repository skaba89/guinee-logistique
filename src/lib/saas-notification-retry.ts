// Pure scheduling policy; no provider dispatch or persistence is performed here.
export function notificationRetryDelay(attempt:number,status:number):number|null{
 if(!Number.isInteger(attempt)||attempt<1||attempt>5||!Number.isInteger(status))return null;
 if(status!==408&&status!==429&&(status<500||status>599))return null;
 return Math.min(3600,30*2**(attempt-1));
}
