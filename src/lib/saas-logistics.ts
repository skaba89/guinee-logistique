import {stockMovementInput} from './saas-stock-movement-input';
import {fleetResourceLockKeys} from './saas-fleet-locks';
import { randomUUID, randomBytes } from 'node:crypto';
import { PrismaClient, type Prisma, type ShipmentStatus } from '../../generated/saas';
import { hasRole, type Identity } from './saas-auth';
import { z } from 'zod';
import { transportTransitionInput,planTransportTransition } from './saas-transport-transition';
import { transportOrderInput } from './saas-transport-order-input';
import { warehouseInput,warehouseLocationInput } from './saas-warehouse-input';
import { aggregateFuelByCurrency } from './saas-fuel-aggregate';
import { vehicleInput } from './saas-vehicle-input';
import { fuelInput } from './saas-fuel-input';
import { maintenanceInput } from './saas-maintenance-input';
import { maintenanceTransitionInput,planMaintenanceTransition } from './saas-maintenance-transition';
import { gpsPositionView } from './saas-gps-view';
import { assignmentInput } from './saas-assignment-input';
import { newGpsDeviceToken } from './saas-gps-device-token';

let client: PrismaClient | undefined;
function db() {
  const url = process.env.SAAS_TENANT_DATABASE_URL;
  if (!url) throw new LogisticsError(503, 'Service indisponible');
  return client ??= new PrismaClient({ datasourceUrl: url });
}

export class LogisticsError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export const customerInput = z.object({
  name: z.string().trim().min(1).max(150),
  email: z.string().trim().email().max(254).optional(),
  phone: z.string().trim().min(1).max(40).optional(),
}).strict();
export const shipmentInput = z.object({
  customerId: z.string().min(1).max(128),
  origin: z.string().trim().min(1).max(200),
  destination: z.string().trim().min(1).max(200),
}).strict();
export const shipmentUpdate = z.object({
  version: z.number().int().min(0).max(2147483646),
  origin: z.string().trim().min(1).max(200).optional(),
  destination: z.string().trim().min(1).max(200).optional(),
  status: z.enum(['draft', 'confirmed', 'in_transit', 'delivered', 'cancelled']).optional(),
}).strict().refine(value => value.origin !== undefined || value.destination !== undefined || value.status !== undefined);

const readers = ['admin', 'manager', 'agent', 'viewer'] as const;
const writers = ['admin', 'manager', 'agent'] as const;
export function canReadLogistics(identity: Identity) { return hasRole(identity, readers); }
export function canWriteLogistics(identity: Identity) { return hasRole(identity, writers); }

async function tenant<T>(identity: Identity, write: boolean, action: (tx: Prisma.TransactionClient) => Promise<T>, portal = false, collector = false) {
  if (!(collector ? identity.role==='ramasseur' : portal ? !write && identity.role === 'client' : write ? canWriteLogistics(identity) : canReadLogistics(identity))) throw new LogisticsError(403, 'Accès refusé');
  return db().$transaction(async tx => {
    await tx.$queryRaw`SELECT set_config('gl.organization_id', ${identity.organizationId}, true)`;
    await tx.$queryRaw`SELECT set_config('gl.portal_account_id', ${portal ? identity.accountId : ''}, true)`;
    await tx.$queryRaw`SELECT set_config('gl.collector_id', ${collector ? identity.accountId : ''}, true)`;
    const membership = await tx.membership.findUnique({ where: { organizationId_accountId: { organizationId: identity.organizationId, accountId: identity.accountId } } });
    if (!membership?.active || !(collector ? membership.role==='ramasseur' : portal ? membership.role === 'client' : (write ? writers : readers).some(role => role === membership.role))) throw new LogisticsError(403, 'Accès refusé');
    return action(tx);
  });
}

export function canManageFinance(identity:Identity){return hasRole(identity,['admin','manager']);}
export async function financeTransaction<T>(identity:Identity,action:(tx:Prisma.TransactionClient)=>Promise<T>){
  if(!canManageFinance(identity))throw new LogisticsError(403,'Accès financier refusé');
  return tenant(identity,true,async tx=>{
    const membership=await tx.membership.findUnique({where:{organizationId_accountId:{organizationId:identity.organizationId,accountId:identity.accountId}}});
    if(!membership?.active||!['admin','manager'].includes(membership.role))throw new LogisticsError(403,'Accès financier refusé');
    await tx.$queryRaw`SELECT set_config('gl.finance','on',true)`;
    return action(tx);
  });
}

// Global counters use one tenant-scoped SQL statement, without the list endpoints' 100-row cap.
export function operationalOverview(identity: Identity) {
  return tenant(identity, false, async tx => {
    const rows = await tx.$queryRaw<Array<{shipments: bigint; inTransit: bigint; delivered: bigint; assigned: bigint}>>`
      SELECT
        count(*) AS shipments,
        count(*) FILTER (WHERE status = 'in_transit') AS "inTransit",
        count(*) FILTER (WHERE status = 'delivered') AS delivered,
        (SELECT count(*) FROM "Mission" WHERE "organizationId" = ${identity.organizationId} AND status = 'assigned') AS assigned
      FROM "Shipment" WHERE "organizationId" = ${identity.organizationId}
    `;
    const row = rows[0];
    if (!row) throw new LogisticsError(503, 'Indicateurs indisponibles');
    return {shipments: row.shipments.toString(), inTransit: row.inTransit.toString(), delivered: row.delivered.toString(), assigned: row.assigned.toString()};
  });
}

export function listCustomers(identity: Identity) {
  return tenant(identity, false, tx => tx.customer.findMany({ where: { organizationId: identity.organizationId }, orderBy: [{createdAt:'desc'}, {id:'asc'}], take: 100 }));
}
export function createCustomer(identity: Identity, input: z.infer<typeof customerInput>) {
  return tenant(identity, true, tx => tx.customer.create({ data: { ...customerInput.parse(input), organizationId: identity.organizationId } }));
}
export function listShipments(identity: Identity) {
  return tenant(identity, false, tx => tx.shipment.findMany({ where: { organizationId: identity.organizationId }, include: { customer: {select:{name:true}} }, orderBy: [{createdAt:'desc'}, {id:'asc'}], take: 100 }));
}
export function getShipment(identity: Identity, id: string) {
  return tenant(identity, false, async tx => {
    const shipment = await tx.shipment.findUnique({ where: { organizationId_id: { organizationId: identity.organizationId, id } }, include: { events: { orderBy: {version:'asc'} }, customer: {select:{name:true}}, parcels: {orderBy:{createdAt:'asc'}} } });
    if (!shipment) throw new LogisticsError(404, 'Expédition introuvable');
    return shipment;
  });
}

export const parcelInput = z.object({
  description: z.string().trim().min(1).max(200),
  weightGrams: z.number().int().min(1).max(100000000),
  version: z.number().int().min(0).max(2147483646),
}).strict();

export function createParcel(identity: Identity, shipmentId: string, input: z.infer<typeof parcelInput>) {
  return tenant(identity,true,async tx=>{
    const data=parcelInput.parse(input);
    const shipment=await tx.shipment.findUnique({where:{organizationId_id:{organizationId:identity.organizationId,id:shipmentId}}});
    if(!shipment)throw new LogisticsError(404,'Expédition introuvable');
    // Serialize with status transitions using the same optimistic version.
    const updated=await tx.shipment.updateMany({where:{id:shipmentId,organizationId:identity.organizationId,status:'draft',version:data.version},data:{version:{increment:1}}});
    if(updated.count!==1)throw new LogisticsError(409,'Expédition non modifiable ou version obsolète');
    return tx.parcel.create({data:{organizationId:identity.organizationId,shipmentId,description:data.description,weightGrams:data.weightGrams,barcode:randomBytes(8).toString('hex').toUpperCase()}});
  });
}

export function scanParcel(identity: Identity, barcode: string) {
  return tenant(identity,false,async tx=>{
    const parcel=await tx.parcel.findFirst({where:{organizationId:identity.organizationId,barcode},include:{shipment:{select:{id:true,trackingNumber:true,status:true}}}});
    if(!parcel)throw new LogisticsError(404,'Colis introuvable');
    return parcel;
  });
}

const portalFields = {
  trackingNumber:true,origin:true,destination:true,status:true,createdAt:true,
  events:{orderBy:{version:'asc' as const},select:{status:true,createdAt:true}},
  parcels:{orderBy:{createdAt:'asc' as const},select:{barcode:true,description:true,weightGrams:true}},
} as const;
export function portalShipments(identity: Identity) {
  return tenant(identity,false,tx=>tx.shipment.findMany({
    where:{organizationId:identity.organizationId,customer:{portalAccess:{some:{accountId:identity.accountId,organizationId:identity.organizationId}}}},
    select:portalFields,orderBy:{createdAt:'desc'},take:100,
  }),true);
}
export function createShipment(identity: Identity, input: z.infer<typeof shipmentInput>) {
  return tenant(identity, true, async tx => {
    const data = shipmentInput.parse(input);
    if (!await tx.customer.findUnique({where:{organizationId_id:{organizationId:identity.organizationId,id:data.customerId}}})) throw new LogisticsError(404, 'Client introuvable');
    const shipment = await tx.shipment.create({ data: { ...data, organizationId: identity.organizationId, trackingNumber: 'GL-' + randomUUID().toUpperCase() } });
    await tx.shipmentEvent.create({data:{organizationId:identity.organizationId,shipmentId:shipment.id,actorId:identity.accountId,status:shipment.status,version:0}});
    return shipment;
  });
}
const transitions: Record<ShipmentStatus, readonly ShipmentStatus[]> = {
  draft: ['confirmed','cancelled'], confirmed: ['in_transit','cancelled'], in_transit: ['delivered'], delivered: [], cancelled: [],
};
export function updateShipment(identity: Identity, id: string, input: z.infer<typeof shipmentUpdate>) {
  return tenant(identity, true, async tx => {
    const data = shipmentUpdate.parse(input);
    const where = { organizationId_id: { organizationId: identity.organizationId, id } };
    const current = await tx.shipment.findUnique({where});
    if (!current) throw new LogisticsError(404, 'Expédition introuvable');
    if (current.version !== data.version) throw new LogisticsError(409, 'Version obsolète');
    if (data.status && await tx.mission.findFirst({where:{organizationId:identity.organizationId,shipmentId:id,status:'assigned'}})) throw new LogisticsError(409,'Mission active : terminer ou annuler la mission');
    if (data.status && !transitions[current.status].includes(data.status)) throw new LogisticsError(409, 'Transition interdite');
    if ((data.origin !== undefined || data.destination !== undefined) && current.status !== 'draft') throw new LogisticsError(409, 'Itinéraire modifiable uniquement en brouillon');
    const next = await tx.shipment.updateMany({where:{id,organizationId:identity.organizationId,version:data.version},data:{origin:data.origin,destination:data.destination,status:data.status,version:{increment:1}}});
    if (next.count !== 1) throw new LogisticsError(409, 'Version obsolète');
    if (data.status) await tx.shipmentEvent.create({data:{organizationId:identity.organizationId,shipmentId:id,actorId:identity.accountId,status:data.status,version:data.version+1}});
    return tx.shipment.findUniqueOrThrow({where});
  });
}

export const missionInput=z.object({assigneeId:z.string().min(1).max(128),kind:z.enum(['pickup','delivery']),address:z.string().trim().min(1).max(300),version:z.number().int().min(0).max(2147483646)}).strict();
export const receiptInput=z.object({recipient:z.string().trim().min(1).max(150),note:z.string().trim().max(500).optional()}).strict();
export function listCollectors(identity:Identity){
  return tenant(identity,false,tx=>tx.membership.findMany({where:{organizationId:identity.organizationId,role:'ramasseur',active:true},select:{accountId:true},take:100}));
}
export function listMissions(identity:Identity,shipmentId?:string){
  const collector=identity.role==='ramasseur';
  return tenant(identity,false,tx=>tx.mission.findMany({where:{organizationId:identity.organizationId,...(collector?{assigneeId:identity.accountId}:{}),...(shipmentId?{shipmentId}:{})},include:{shipment:{select:{trackingNumber:true,status:true}}},orderBy:{createdAt:'desc'},take:100}),false,collector);
}
export function assignMission(identity:Identity,shipmentId:string,input:z.infer<typeof missionInput>){
  return tenant(identity,true,async tx=>{
    const data=missionInput.parse(input);
    const shipment=await tx.shipment.findUnique({where:{organizationId_id:{organizationId:identity.organizationId,id:shipmentId}}});
    if(!shipment)throw new LogisticsError(404,'Expédition introuvable');
    const assignee=await tx.membership.findUnique({where:{organizationId_accountId:{organizationId:identity.organizationId,accountId:data.assigneeId}}});
    if(!assignee?.active||assignee.role!=='ramasseur')throw new LogisticsError(404,'Ramasseur introuvable');
    const expected=data.kind==='pickup'?'confirmed':'in_transit';
    const locked=await tx.shipment.updateMany({where:{id:shipmentId,organizationId:identity.organizationId,status:expected,version:data.version},data:{version:{increment:1}}});
    if(locked.count!==1)throw new LogisticsError(409,'Statut ou version incompatible');
    if(await tx.mission.findFirst({where:{organizationId:identity.organizationId,shipmentId,status:{not:'cancelled'},kind:data.kind}}))throw new LogisticsError(409,'Mission déjà existante');
    return tx.mission.create({data:{organizationId:identity.organizationId,shipmentId,assigneeId:data.assigneeId,kind:data.kind,address:data.address}});
  });
}
export function cancelMission(identity:Identity,id:string){
  return tenant(identity,true,async tx=>{
    const mission=await tx.mission.findFirst({where:{id,organizationId:identity.organizationId,status:'assigned'},include:{shipment:true}});
    if(!mission)throw new LogisticsError(404,'Mission active introuvable');
    const lock=await tx.shipment.updateMany({where:{id:mission.shipmentId,organizationId:identity.organizationId,version:mission.shipment.version},data:{version:{increment:1}}});
    if(lock.count!==1)throw new LogisticsError(409,'Version obsolète');
    const result=await tx.mission.updateMany({where:{id,organizationId:identity.organizationId,status:'assigned'},data:{status:'cancelled'}});
    if(result.count!==1)throw new LogisticsError(409,'Mission non modifiable');
    return {ok:true};
  });
}
export function completeMission(identity:Identity,id:string,input:z.infer<typeof receiptInput>){
  return tenant(identity,true,async tx=>{
    const data=receiptInput.parse(input);
    const mission=await tx.mission.findFirst({where:{id,organizationId:identity.organizationId,assigneeId:identity.accountId},include:{shipment:true}});
    if(!mission)throw new LogisticsError(404,'Mission introuvable');
    if(mission.status==='completed' && mission.recipient===data.recipient && mission.note===(data.note??null))return {ok:true};
    if(mission.status!=='assigned')throw new LogisticsError(409,'Mission non modifiable');
    const from=mission.kind==='pickup'?'confirmed':'in_transit';
    const to=mission.kind==='pickup'?'in_transit':'delivered';
    const lock=await tx.shipment.updateMany({where:{id:mission.shipmentId,organizationId:identity.organizationId,status:from,version:mission.shipment.version},data:{status:to,version:{increment:1}}});
    if(lock.count!==1)throw new LogisticsError(409,'Statut ou version incompatible');
    await tx.shipmentEvent.create({data:{organizationId:identity.organizationId,shipmentId:mission.shipmentId,actorId:identity.accountId,status:to,version:mission.shipment.version+1}});
    const done=await tx.mission.updateMany({where:{id,organizationId:identity.organizationId,assigneeId:identity.accountId,status:'assigned'},data:{status:'completed',recipient:data.recipient,note:data.note??null,completedAt:new Date()}});
    if(done.count!==1)throw new LogisticsError(409,'Mission non modifiable');
    return {ok:true};
  },false,true);
}

// Activity derived from committed operational records.
export async function operationalFeed(identity:Identity){
  if(identity.role==='ramasseur'){
    const missions=await listMissions(identity);
    return missions.map(m=>({id:m.id,reference:m.shipment.trackingNumber,
      message:m.status==='assigned'?'Mission affectée':m.status==='completed'?'Remise confirmée':'Mission annulée (date d’affectation)',
      date:m.completedAt??m.createdAt,kind:m.kind})).sort((a,b)=>b.date.getTime()-a.date.getTime()).slice(0,50);
  }
  const portal=identity.role==='client';
  return tenant(identity,false,async tx=>{
    const events=await tx.shipmentEvent.findMany({
      where:{organizationId:identity.organizationId,...(portal?{shipment:{customer:{portalAccess:{some:{accountId:identity.accountId,organizationId:identity.organizationId}}}}}:{})},
      select:{id:true,status:true,createdAt:true,shipment:{select:{trackingNumber:true}}},
      orderBy:[{createdAt:'desc'},{id:'asc'}],take:50,
    });
    const labels:Record<ShipmentStatus,string>={draft:'Expédition créée',confirmed:'Expédition confirmée',in_transit:'Expédition en transit',delivered:'Expédition livrée',cancelled:'Expédition annulée'};
    return events.map(e=>({id:e.id,reference:e.shipment.trackingNumber,message:labels[e.status],date:e.createdAt,kind:'shipment'}));
  },portal);
}

export function listVehicles(identity: Identity, filters: {q?: string; status?: 'available' | 'maintenance' | 'inactive'} = {}) {
  const q = (filters.q ?? '').trim().slice(0,80);
  const plate = q.toUpperCase().replace(/[ -]/g, '');
  return tenant(identity, false, tx => tx.vehicle.findMany({
    where: {organizationId: identity.organizationId, status: filters.status,
      ...(q ? {OR: [
        {registration: {contains:q, mode:'insensitive'}},
        ...(plate ? [{normalizedRegistration:{contains:plate}}] : []),
        {make: {contains:q, mode:'insensitive'}},
        {model: {contains:q, mode:'insensitive'}},
      ]} : {}),
    },
    orderBy: [{createdAt:'desc'}, {id:'asc'}],
    take: 100,
  }));
}

export function createVehicle(identity: Identity, input: unknown) {
  if (!hasRole(identity, ['admin','manager'])) throw new LogisticsError(403, 'Accès refusé');
  const data = vehicleInput.parse(input);
  return tenant(identity, true, async tx => {
    const membership = await tx.membership.findUnique({where:{organizationId_accountId:{organizationId:identity.organizationId,accountId:identity.accountId}}});
    if (!membership?.active || !['admin','manager'].includes(membership.role)) throw new LogisticsError(403, 'Accès refusé');
    await tx.$queryRaw`SELECT set_config('gl.vehicle_actor', ${identity.accountId}, true)`;
    try {
      const vehicle = await tx.vehicle.create({data:{...data,organizationId:identity.organizationId}});
      await tx.vehicleEvent.createMany({data:[{organizationId:identity.organizationId,vehicleId:vehicle.id,actorId:identity.accountId,action:'created'}]});
      return vehicle;
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') throw new LogisticsError(409, 'Immatriculation déjà enregistrée');
      throw error;
    }
  });
}

export function fleetOverview(identity: Identity) {
  return tenant(identity, false, async tx => {
    const rows = await tx.$queryRaw<Array<{total:bigint; available:bigint; maintenance:bigint; inactive:bigint}>>`
      SELECT count(*) AS total,
        count(*) FILTER (WHERE status='available') AS available,
        count(*) FILTER (WHERE status='maintenance') AS maintenance,
        count(*) FILTER (WHERE status='inactive') AS inactive
      FROM "Vehicle" WHERE "organizationId"=${identity.organizationId}
    `;
    const row=rows[0];
    if (!row) throw new LogisticsError(503,'Indicateurs flotte indisponibles');
    return {total:row.total.toString(),available:row.available.toString(),maintenance:row.maintenance.toString(),inactive:row.inactive.toString()};
  });
}

export const vehicleStatusInput = z.object({
  version:z.number().int().min(0).max(2147483646),
  status:z.enum(['available','maintenance','inactive']),
}).strict();

export function updateVehicleStatus(identity:Identity,id:string,input:unknown) {
  if (!hasRole(identity,['admin','manager'])) throw new LogisticsError(403,'Accès refusé');
  const data=vehicleStatusInput.parse(input);
  return tenant(identity,true,async tx=>{
    const membership=await tx.membership.findUnique({where:{organizationId_accountId:{organizationId:identity.organizationId,accountId:identity.accountId}}});
    if (!membership?.active || !['admin','manager'].includes(membership.role)) throw new LogisticsError(403,'Accès refusé');
    await tx.$queryRaw`SELECT set_config('gl.vehicle_actor', ${identity.accountId}, true)`;
    const where={organizationId:identity.organizationId,id};
    const current=await tx.vehicle.findFirst({where});
    if (!current) throw new LogisticsError(404,'Véhicule introuvable');
    if (current.version!==data.version || current.status===data.status) throw new LogisticsError(409,'Version ou statut incompatible');
    const changed=await tx.vehicle.updateMany({where:{...where,version:data.version},data:{status:data.status,version:{increment:1}}});
    if(changed.count!==1) throw new LogisticsError(409,'Version incompatible');
    await tx.vehicleEvent.createMany({data:[{organizationId:identity.organizationId,vehicleId:id,actorId:identity.accountId,action:'status_changed',previousStatus:current.status,newStatus:data.status}]});
    return {id,status:data.status,version:data.version+1};
  });
}

export function vehicleHistory(identity:Identity,id:string) {
  if(!hasRole(identity,['admin','manager'])) throw new LogisticsError(403,'Accès refusé');
  return tenant(identity,false,async tx=>{
    const membership=await tx.membership.findUnique({where:{organizationId_accountId:{organizationId:identity.organizationId,accountId:identity.accountId}}});
    if(!membership?.active||!['admin','manager'].includes(membership.role)) throw new LogisticsError(403,'Accès refusé');
    await tx.$queryRaw`SELECT set_config('gl.vehicle_history_actor', ${identity.accountId}, true)`;
    const vehicle=await tx.vehicle.findFirst({where:{id,organizationId:identity.organizationId},select:{id:true,registration:true,status:true}});
    if(!vehicle) throw new LogisticsError(404,'Véhicule introuvable');
    const events=await tx.vehicleEvent.findMany({where:{organizationId:identity.organizationId,vehicleId:id},select:{id:true,actorId:true,action:true,previousStatus:true,newStatus:true,createdAt:true},orderBy:[{createdAt:'desc'},{id:'desc'}],take:100});
    return {vehicle,events};
  });
}

export const driverInput=z.object({
  employeeCode:z.string().trim().min(1).max(32).regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/).transform(v=>v.toUpperCase()),
  displayName:z.string().trim().min(1).max(150),
}).strict();

export function listDrivers(identity:Identity) {
  return tenant(identity,false,tx=>tx.driver.findMany({where:{organizationId:identity.organizationId},orderBy:[{displayName:'asc'},{id:'asc'}],take:100}));
}

export function createDriver(identity:Identity,input:unknown) {
  if(!hasRole(identity,['admin','manager'])) throw new LogisticsError(403,'Accès refusé');
  const data=driverInput.parse(input);
  return tenant(identity,true,async tx=>{
    const membership=await tx.membership.findUnique({where:{organizationId_accountId:{organizationId:identity.organizationId,accountId:identity.accountId}}});
    if(!membership?.active||!['admin','manager'].includes(membership.role)) throw new LogisticsError(403,'Accès refusé');
    await tx.$queryRaw`SELECT set_config('gl.driver_actor', ${identity.accountId}, true)`;
    try {return await tx.driver.create({data:{...data,organizationId:identity.organizationId}});}
    catch(error) {
      if(typeof error==='object'&&error!==null&&'code' in error&&error.code==='P2002') throw new LogisticsError(409,'Matricule déjà enregistré');
      throw error;
    }
  });
}

export const gpsDeviceProvisionInput=z.object({
 label:z.string().trim().min(1).max(100),
}).strict();

export function provisionGpsDevice(identity:Identity,vehicleId:string,input:unknown){
 if(!hasRole(identity,['admin','manager']))throw new LogisticsError(403,'Accès refusé');
 const data=gpsDeviceProvisionInput.parse(input);
 return tenant(identity,true,async tx=>{
  const membership=await tx.membership.findUnique({where:{organizationId_accountId:{organizationId:identity.organizationId,accountId:identity.accountId}}});
  if(!membership?.active||!['admin','manager'].includes(membership.role))throw new LogisticsError(403,'Accès refusé');
  const vehicle=await tx.vehicle.findFirst({where:{id:vehicleId,organizationId:identity.organizationId}});
  if(!vehicle)throw new LogisticsError(404,'Véhicule introuvable');
  if(vehicle.status==='inactive')throw new LogisticsError(409,'Véhicule inactif');
  await tx.$queryRaw`SELECT set_config('gl.gps_actor', ${identity.accountId}, true)`;
  const {token,digest}=newGpsDeviceToken();
  const id=randomUUID(),createdAt=new Date(),expiresAt=new Date(createdAt.getTime()+30*24*60*60*1000);
  await tx.gpsDevice.createMany({data:[{id,organizationId:identity.organizationId,vehicleId,label:data.label,tokenHash:digest,createdAt,expiresAt}]});
  return {id,vehicleId,label:data.label,token,expiresAt};
 });
}

async function gpsManager<T>(identity:Identity,write:boolean,action:(tx:Prisma.TransactionClient)=>Promise<T>){
 if(!hasRole(identity,['admin','manager']))throw new LogisticsError(403,'Accès refusé');
 return tenant(identity,write,async tx=>{
  const membership=await tx.membership.findUnique({where:{organizationId_accountId:{organizationId:identity.organizationId,accountId:identity.accountId}}});
  if(!membership?.active||!['admin','manager'].includes(membership.role))throw new LogisticsError(403,'Accès refusé');
  await tx.$queryRaw`SELECT set_config('gl.gps_actor', ${identity.accountId}, true)`;
  return action(tx);
 });
}
const gpsMetadata={id:true,vehicleId:true,label:true,createdAt:true,expiresAt:true,revokedAt:true} as const;

export function listGpsDevices(identity:Identity,vehicleId:string){
 return gpsManager(identity,false,async tx=>{
  if(!await tx.vehicle.findFirst({where:{id:vehicleId,organizationId:identity.organizationId},select:{id:true}}))throw new LogisticsError(404,'Véhicule introuvable');
  return tx.gpsDevice.findMany({where:{organizationId:identity.organizationId,vehicleId},select:gpsMetadata,orderBy:[{createdAt:'desc'},{id:'desc'}],take:100});
 });
}

export function revokeGpsDevice(identity:Identity,vehicleId:string,id:string,input:unknown){
 z.object({}).strict().parse(input);
 return gpsManager(identity,true,async tx=>{
  const where={organizationId:identity.organizationId,vehicleId,id};
  const device=await tx.gpsDevice.findFirst({where,select:gpsMetadata});
  if(!device)throw new LogisticsError(404,'Équipement introuvable');
  if(device.revokedAt)return {id,revoked:true};
  await tx.gpsDevice.updateMany({where:{...where,revokedAt:null},data:{revokedAt:new Date()}});
  return {id,revoked:true};
 });
}

export function listFleetAssignments(identity:Identity){
 return tenant(identity,false,tx=>tx.fleetAssignment.findMany({where:{organizationId:identity.organizationId},include:{vehicle:{select:{registration:true}},driver:{select:{employeeCode:true,displayName:true}}},orderBy:[{startsAt:'desc'},{id:'desc'}],take:100}));
}

export async function createFleetAssignment(identity:Identity,input:unknown){
 if(!hasRole(identity,['admin','manager']))throw new LogisticsError(403,'Accès refusé');
 const data=assignmentInput.parse(input);
 for(let attempt=0;attempt<3;attempt++){
 try{return await tenant(identity,true,async tx=>{
  const membership=await tx.membership.findUnique({where:{organizationId_accountId:{organizationId:identity.organizationId,accountId:identity.accountId}}});
  if(!membership?.active||!['admin','manager'].includes(membership.role))throw new LogisticsError(403,'Accès refusé');
  // Serialize competing reservations of either resource in a fixed order.
  // Locks are transaction-scoped, tenant-bound and released on rollback.
  const keys=fleetResourceLockKeys(identity.organizationId,data.vehicleId,data.driverId);
  for(const key of keys){
   await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${key}::text,0::bigint))`;
  }
  const vehicle=await tx.vehicle.findFirst({where:{organizationId:identity.organizationId,id:data.vehicleId}});
  const driver=await tx.driver.findFirst({where:{organizationId:identity.organizationId,id:data.driverId}});
  if(!vehicle||!driver)throw new LogisticsError(404,'Ressource introuvable');
  if(vehicle.status!=='available'||driver.status!=='available')throw new LogisticsError(409,'Ressource indisponible');
  await tx.$queryRaw`SELECT set_config('gl.assignment_actor', ${identity.accountId}, true)`;
  const startsAt=new Date(data.startsAt),endsAt=new Date(data.endsAt),id=randomUUID();
  try{
   await tx.$executeRaw`INSERT INTO "FleetAssignment" ("id","organizationId","vehicleId","driverId","startsAt","endsAt") VALUES (${id},${identity.organizationId},${data.vehicleId},${data.driverId},${startsAt}::timestamp,${endsAt}::timestamp)`;
  }catch(error){
   if(typeof error==='object'&&error!==null&&'code' in error&&error.code==='P2010'&&'meta' in error&&typeof error.meta==='object'&&error.meta!==null&&'code' in error.meta&&error.meta.code==='23P01')throw new LogisticsError(409,'Ressource déjà affectée sur cette période');
   throw error;
  }
  return {id,vehicleId:data.vehicleId,driverId:data.driverId,startsAt,endsAt};
 });
 }catch(error){
  // Retry the entire aborted transaction; a deadlock alone is not a booking conflict.
  const retryable=typeof error==='object'&&error!==null&&'code' in error&&
   (error.code==='P2034'||(error.code==='P2010'&&'meta' in error&&typeof error.meta==='object'&&error.meta!==null&&'code' in error.meta&&['40P01','40001'].includes(String(error.meta.code))));
  if(!retryable||attempt===2)throw error;
 }
 }
 throw new LogisticsError(503,'Service indisponible');
}

export function latestVehiclePosition(identity:Identity,vehicleId:string){
 return gpsManager(identity,false,async tx=>{
  const vehicle=await tx.vehicle.findFirst({where:{id:vehicleId,organizationId:identity.organizationId},select:{id:true,registration:true}});
  if(!vehicle)throw new LogisticsError(404,'Véhicule introuvable');
  const observation=await tx.gpsObservation.findFirst({where:{organizationId:identity.organizationId,vehicleId},orderBy:[{observedAt:'desc'},{id:'desc'}],select:{latitude:true,longitude:true,observedAt:true,speedKmh:true,accuracyMeters:true}});
  return {vehicle,...gpsPositionView(observation,new Date())};
 });
}

async function fuelManager<T>(identity:Identity,write:boolean,action:(tx:Prisma.TransactionClient)=>Promise<T>){
 if(!hasRole(identity,['admin','manager']))throw new LogisticsError(403,'Accès refusé');
 return tenant(identity,write,async tx=>{
  const membership=await tx.membership.findUnique({where:{organizationId_accountId:{organizationId:identity.organizationId,accountId:identity.accountId}}});
  if(!membership?.active||!['admin','manager'].includes(membership.role))throw new LogisticsError(403,'Accès refusé');
  await tx.$queryRaw`SELECT set_config('gl.fuel_actor', ${identity.accountId}, true)`;
  return action(tx);
 });
}
export function listFuelEntries(identity:Identity){
 return fuelManager(identity,false,tx=>tx.fuelEntry.findMany({where:{organizationId:identity.organizationId},include:{vehicle:{select:{registration:true}}},orderBy:[{recordedAt:'desc'},{id:'desc'}],take:100}));
}
export function createFuelEntry(identity:Identity,input:unknown){
 if(!hasRole(identity,['admin','manager']))throw new LogisticsError(403,'Accès refusé');
 const data=fuelInput.parse(input),recordedAt=new Date(data.recordedAt);
 if(!Number.isFinite(recordedAt.getTime())||recordedAt.getTime()>Date.now()+300000)throw new LogisticsError(400,'Horodatage invalide');
 return fuelManager(identity,true,async tx=>{
  const vehicle=await tx.vehicle.findFirst({where:{organizationId:identity.organizationId,id:data.vehicleId},select:{id:true}});
  if(!vehicle)throw new LogisticsError(404,'Véhicule introuvable');
  const id=randomUUID();
  const inserted=await tx.fuelEntry.createMany({data:[{...data,recordedAt,id,organizationId:identity.organizationId}],skipDuplicates:true});
  const entry=await tx.fuelEntry.findUniqueOrThrow({where:{organizationId_vehicleId_eventId:{organizationId:identity.organizationId,vehicleId:data.vehicleId,eventId:data.eventId}}});
  if(entry.volumeMl!==data.volumeMl||entry.amountMinor!==data.amountMinor||entry.currency!==data.currency||entry.odometerKm!==data.odometerKm||entry.recordedAt.getTime()!==recordedAt.getTime())throw new LogisticsError(409,'Identifiant événement déjà utilisé avec des données différentes');
  return {entry,created:inserted.count===1};
 });
}

async function maintenanceManager<T>(identity:Identity,write:boolean,action:(tx:Prisma.TransactionClient)=>Promise<T>){
 if(!hasRole(identity,['admin','manager']))throw new LogisticsError(403,'Accès refusé');
 return tenant(identity,write,async tx=>{
  const membership=await tx.membership.findUnique({where:{organizationId_accountId:{organizationId:identity.organizationId,accountId:identity.accountId}}});
  if(!membership?.active||!['admin','manager'].includes(membership.role))throw new LogisticsError(403,'Accès refusé');
  await tx.$queryRaw`SELECT set_config('gl.maintenance_actor', ${identity.accountId}, true)`;
  return action(tx);
 });
}
export function listMaintenanceRequests(identity:Identity){
 return maintenanceManager(identity,false,tx=>tx.maintenanceRequest.findMany({where:{organizationId:identity.organizationId},include:{vehicle:{select:{registration:true}}},orderBy:[{scheduledAt:'asc'},{id:'asc'}],take:100}));
}
export function createMaintenanceRequest(identity:Identity,input:unknown){
 if(!hasRole(identity,['admin','manager']))throw new LogisticsError(403,'Accès refusé');
 const data=maintenanceInput.parse(input),scheduledAt=new Date(data.scheduledAt);
 if(!Number.isFinite(scheduledAt.getTime())||scheduledAt.getTime()>Date.now()+366*86400000)throw new LogisticsError(400,'Date de maintenance invalide');
 return maintenanceManager(identity,true,async tx=>{
  const vehicle=await tx.vehicle.findFirst({where:{organizationId:identity.organizationId,id:data.vehicleId},select:{id:true}});
  if(!vehicle)throw new LogisticsError(404,'Véhicule introuvable');
  const inserted=await tx.maintenanceRequest.createMany({data:[{...data,scheduledAt,id:randomUUID(),organizationId:identity.organizationId}],skipDuplicates:true});
  const entry=await tx.maintenanceRequest.findUniqueOrThrow({where:{organizationId_vehicleId_eventId:{organizationId:identity.organizationId,vehicleId:data.vehicleId,eventId:data.eventId}}});
  if(entry.category!==data.category||entry.summary!==data.summary||entry.scheduledAt.getTime()!==scheduledAt.getTime()||entry.dueOdometerKm!==(data.dueOdometerKm??null))throw new LogisticsError(409,'Identifiant événement déjà utilisé avec des données différentes');
  return {entry,created:inserted.count===1};
 });
}

export function transitionMaintenanceRequest(identity:Identity,id:string,input:unknown){
 if(!hasRole(identity,['admin','manager']))throw new LogisticsError(403,'Accès refusé');
 const data=maintenanceTransitionInput.parse(input);
 return maintenanceManager(identity,true,async tx=>{
  const current=await tx.maintenanceRequest.findFirst({where:{id,organizationId:identity.organizationId}});
  if(!current)throw new LogisticsError(404,'Intervention introuvable');
  const plan=planMaintenanceTransition(current,data);
  if(plan.status!=='accepted')throw new LogisticsError(409,'Version ou transition incompatible');
  const updated=await tx.maintenanceRequest.updateMany({where:{id,organizationId:identity.organizationId,version:plan.previousVersion,status:plan.previousStatus},data:{status:plan.nextStatus,version:plan.nextVersion}});
  if(updated.count!==1)throw new LogisticsError(409,'Intervention modifiée simultanément');
  return {id,status:plan.nextStatus,version:plan.nextVersion};
 });
}

export function maintenanceHistory(identity:Identity,id:string){
 return maintenanceManager(identity,false,async tx=>{
  const request=await tx.maintenanceRequest.findFirst({where:{id,organizationId:identity.organizationId},select:{id:true,summary:true,version:true,status:true,vehicle:{select:{registration:true}}}});
  if(!request)throw new LogisticsError(404,'Intervention introuvable');
  const events=await tx.maintenanceTransitionEvent.findMany({where:{organizationId:identity.organizationId,requestId:id},orderBy:{version:'desc'},take:100,select:{version:true,actorId:true,previousStatus:true,newStatus:true,createdAt:true}});
  return {request,events};
 });
}

async function transportManager<T>(identity:Identity,write:boolean,action:(tx:Prisma.TransactionClient)=>Promise<T>){
 if(!hasRole(identity,['admin','manager']))throw new LogisticsError(403,'Accès refusé');
 return tenant(identity,write,async tx=>{
  const membership=await tx.membership.findUnique({where:{organizationId_accountId:{organizationId:identity.organizationId,accountId:identity.accountId}}});
  if(!membership?.active||!['admin','manager'].includes(membership.role))throw new LogisticsError(403,'Accès refusé');
  await tx.$queryRaw`SELECT set_config('gl.transport_actor', ${identity.accountId}, true)`;
  return action(tx);
 });
}
export function listTransportOrders(identity:Identity){
 return transportManager(identity,false,tx=>tx.transportOrder.findMany({where:{organizationId:identity.organizationId},include:{customer:{select:{name:true}}},orderBy:[{pickupFrom:'asc'},{id:'asc'}],take:100}));
}
export function createTransportOrder(identity:Identity,input:unknown){
 if(!hasRole(identity,['admin','manager']))throw new LogisticsError(403,'Accès refusé');
 const data=transportOrderInput.parse(input);
 const pickupFrom=new Date(data.pickupFrom),pickupUntil=new Date(data.pickupUntil),deliveryUntil=new Date(data.deliveryUntil);
 return transportManager(identity,true,async tx=>{
  const customer=await tx.customer.findFirst({where:{organizationId:identity.organizationId,id:data.customerId},select:{id:true}});
  if(!customer)throw new LogisticsError(404,'Client introuvable');
  const inserted=await tx.transportOrder.createMany({data:[{...data,pickupFrom,pickupUntil,deliveryUntil,id:randomUUID(),organizationId:identity.organizationId}],skipDuplicates:true});
  const entry=await tx.transportOrder.findUniqueOrThrow({where:{organizationId_eventId:{organizationId:identity.organizationId,eventId:data.eventId}}});
  if(entry.customerId!==data.customerId||entry.origin!==data.origin||entry.destination!==data.destination||entry.pickupFrom.getTime()!==pickupFrom.getTime()||entry.pickupUntil.getTime()!==pickupUntil.getTime()||entry.deliveryUntil.getTime()!==deliveryUntil.getTime()||entry.weightKg!==(data.weightKg??null))throw new LogisticsError(409,'Identifiant événement déjà utilisé avec des données différentes');
  return {entry,created:inserted.count===1};
 });
}

async function warehouseManager<T>(identity:Identity,write:boolean,action:(tx:Prisma.TransactionClient)=>Promise<T>){
 if(!hasRole(identity,['admin','manager']))throw new LogisticsError(403,'Accès refusé');
 return tenant(identity,write,async tx=>{
  const membership=await tx.membership.findUnique({where:{organizationId_accountId:{organizationId:identity.organizationId,accountId:identity.accountId}}});
  if(!membership?.active||!['admin','manager'].includes(membership.role))throw new LogisticsError(403,'Accès refusé');
  await tx.$queryRaw`SELECT set_config('gl.warehouse_actor', ${identity.accountId}, true)`;
  return action(tx);
 });
}
export function listWarehouses(identity:Identity){
 return warehouseManager(identity,false,tx=>tx.warehouse.findMany({where:{organizationId:identity.organizationId},orderBy:[{code:'asc'},{id:'asc'}],take:100}));
}
export function createWarehouse(identity:Identity,input:unknown){
 if(!hasRole(identity,['admin','manager']))throw new LogisticsError(403,'Accès refusé');
 const data=warehouseInput.parse(input);
 return warehouseManager(identity,true,async tx=>{
  try{return await tx.warehouse.create({data:{...data,organizationId:identity.organizationId}});}
  catch(error){if(error&&typeof error==='object'&&'code' in error&&error.code==='P2002')throw new LogisticsError(409,'Code entrepôt déjà utilisé');throw error;}
 });
}
export function listWarehouseLocations(identity:Identity,warehouseId:string){
 return warehouseManager(identity,false,async tx=>{
  if(!await tx.warehouse.findFirst({where:{id:warehouseId,organizationId:identity.organizationId},select:{id:true}}))throw new LogisticsError(404,'Entrepôt introuvable');
  return tx.warehouseLocation.findMany({where:{warehouseId,organizationId:identity.organizationId},orderBy:[{code:'asc'},{id:'asc'}],take:100});
 });
}
export function createWarehouseLocation(identity:Identity,warehouseId:string,input:unknown){
 if(!hasRole(identity,['admin','manager']))throw new LogisticsError(403,'Accès refusé');
 const data=warehouseLocationInput.omit({warehouseId:true}).parse(input);
 return warehouseManager(identity,true,async tx=>{
  if(!await tx.warehouse.findFirst({where:{id:warehouseId,organizationId:identity.organizationId},select:{id:true}}))throw new LogisticsError(404,'Entrepôt introuvable');
  try{return await tx.warehouseLocation.create({data:{...data,warehouseId,organizationId:identity.organizationId}});}
  catch(error){if(error&&typeof error==='object'&&'code' in error&&error.code==='P2002')throw new LogisticsError(409,'Code emplacement déjà utilisé');throw error;}
 });
}

export function fuelOverview(identity:Identity){return fuelManager(identity,false,tx=>aggregateFuelByCurrency(tx,identity.organizationId));}

export function transitionTransportOrder(identity:Identity,id:string,input:unknown){
 if(!hasRole(identity,['admin','manager']))throw new LogisticsError(403,'Accès refusé');
 const data=transportTransitionInput.parse(input);
 return transportManager(identity,true,async tx=>{
  const current=await tx.transportOrder.findFirst({where:{id,organizationId:identity.organizationId}});
  if(!current)throw new LogisticsError(404,'Ordre introuvable');
  const plan=planTransportTransition(current,data);
  if(plan.status!=='accepted'||!['confirmed','cancelled'].includes(plan.nextStatus)||!['draft','confirmed'].includes(plan.previousStatus))throw new LogisticsError(409,'Version ou transition incompatible');
  const updated=await tx.transportOrder.updateMany({where:{id,organizationId:identity.organizationId,version:plan.previousVersion,status:plan.previousStatus},data:{status:plan.nextStatus,version:plan.nextVersion}});
  if(updated.count!==1)throw new LogisticsError(409,'Ordre modifié simultanément');
  return {id,status:plan.nextStatus,version:plan.nextVersion};
 });
}

export function applyStockMovement(identity:Identity,input:unknown){
 if(!hasRole(identity,['admin','manager']))throw new LogisticsError(403,'Accès refusé');
 if(process.env.SAAS_STOCK_WRITES_ENABLED!=='true')throw new LogisticsError(503,'Mouvements de stock non activés');
 const data=stockMovementInput.parse(input);
 const source=data.kind==='receipt'?null:data.sourceId;
 const destination=data.kind==='issue'?null:data.destinationId;
 return warehouseManager(identity,true,async tx=>{
  const rows=await tx.$queryRaw<Array<{result:string}>>`SELECT public.gl_apply_stock(${data.eventId}::text,${data.sku}::text,${data.kind}::text,${data.quantity}::integer,${source}::text,${destination}::text) AS result`;
  const status=rows[0]?.result;
  if(status==='accepted'||status==='duplicate')return {eventId:data.eventId,created:status==='accepted'};
  if(status==='forbidden')throw new LogisticsError(403,'Accès refusé');
  if(status==='not_found')throw new LogisticsError(404,'Emplacement introuvable');
  if(status==='invalid')throw new LogisticsError(400,'Mouvement invalide');
  if(status==='insufficient_stock'||status==='overflow'||status==='conflict')throw new LogisticsError(409,'Mouvement incompatible avec le stock ou événement existant');
  throw new LogisticsError(503,'Service indisponible');
 });
}
