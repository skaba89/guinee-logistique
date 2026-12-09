export function fleetResourceLockKeys(organizationId:string,vehicleId:string,driverId:string):string[]{
 return [JSON.stringify(['fleet-driver',organizationId,driverId]),JSON.stringify(['fleet-vehicle',organizationId,vehicleId])].sort();
}
