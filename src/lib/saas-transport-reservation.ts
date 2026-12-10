export function reservationMatches(order:{organizationId:string;pickupFrom:Date;deliveryUntil:Date},reservation:{organizationId:string;vehicleId:string;driverId:string;startsAt:Date;endsAt:Date},selection:{vehicleId:string;driverId:string}):boolean{
 const p=order.pickupFrom.getTime(),d=order.deliveryUntil.getTime(),s=reservation.startsAt.getTime(),e=reservation.endsAt.getTime();
 return [order.organizationId,reservation.organizationId,selection.vehicleId,selection.driverId,reservation.vehicleId,reservation.driverId].every(id=>typeof id==='string'&&id.trim().length>0)&&order.organizationId===reservation.organizationId&&selection.vehicleId===reservation.vehicleId&&selection.driverId===reservation.driverId&&[p,d,s,e].every(Number.isFinite)&&p<=d&&s<e&&s<=p&&e>=d;
}
