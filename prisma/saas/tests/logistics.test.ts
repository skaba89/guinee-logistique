/// <reference types="bun-types" />
import { test, expect } from 'bun:test';
import { GET as maintenanceHistoryGet } from '../../../src/app/api/saas/maintenance/[id]/history/route';
import { PATCH as maintenancePatch } from '../../../src/app/api/saas/maintenance/[id]/route';
import { GET as maintenanceGet, POST as maintenancePost } from '../../../src/app/api/saas/maintenance/route';
import { GET as fuelGet, POST as fuelPost } from '../../../src/app/api/saas/fuel/route';
import { GET as positionGet } from '../../../src/app/api/saas/vehicles/[id]/position/route';
import { GET as assignmentGet, POST as assignmentPost } from '../../../src/app/api/saas/assignments/route';
import { POST as gpsPost } from '../../../src/app/api/saas/gps/observations/route';
import { POST as deviceRevoke } from '../../../src/app/api/saas/vehicles/[id]/devices/[deviceId]/revoke/route';
import { GET as deviceGet, POST as devicePost } from '../../../src/app/api/saas/vehicles/[id]/devices/route';
import { gpsDeviceDigest } from '../../../src/lib/saas-gps-device-token';
import { GET as driverGet, POST as driverPost } from '../../../src/app/api/saas/drivers/route';
import { PATCH as vehiclePatch } from '../../../src/app/api/saas/vehicles/[id]/route';
import { POST as vehiclePost } from '../../../src/app/api/saas/vehicles/route';
import { listVehicles, fleetOverview, vehicleHistory } from '../../../src/lib/saas-logistics';
import { vehicleInput } from '../../../src/lib/saas-vehicle-input';
import { PrismaClient } from '../../../generated/saas';
import { hashPassword, login, type Identity } from '../../../src/lib/saas-auth';
import { NextRequest } from 'next/server';
import { POST as customerPost, GET as customerGet } from '../../../src/app/api/saas/customers/route';
import { POST as shipmentPost } from '../../../src/app/api/saas/shipments/route';
import { GET as shipmentGet, PATCH as shipmentPatch } from '../../../src/app/api/saas/shipments/[id]/route';
import { listCustomers, createCustomer, operationalOverview } from '../../../src/lib/saas-logistics';

test('logistics API and database RLS: role, tenant, workflow and version conflicts', async () => {
  const admin=new PrismaClient({datasourceUrl:process.env.SAAS_DATABASE_URL!});
  const restricted=new PrismaClient({datasourceUrl:process.env.SAAS_TENANT_DATABASE_URL!});
  const origin='https://saas.example.invalid';
  process.env.SAAS_AUTH_ENABLED='true';
  process.env.SAAS_PUBLIC_ORIGIN=origin;
  const password='CI-logistics-strong-password';
  const passwordHash=await hashPassword(password);
  const orgs=['log-a','log-b'];
  const users=['log-admin','log-viewer','log-other','log-client'];
  await admin.organization.createMany({data:orgs.map(id=>({id,name:id,slug:id}))});
  await admin.account.createMany({data:users.map(id=>({id,email:id+'@example.invalid',displayName:id,passwordHash}))});
  await admin.membership.createMany({data:[
    {organizationId:'log-a',accountId:users[0],role:'admin'},
    {organizationId:'log-a',accountId:users[1],role:'viewer'},
    {organizationId:'log-b',accountId:users[2],role:'admin'},
    {organizationId:'log-a',accountId:users[3],role:'client'},
  ]});
  try {
    const tokens: string[]=[];
    for(const [i,user] of users.entries()){
      const result=await login(user+'@example.invalid',password,i===2?'log-b':'log-a');
      if(result.status!=='ok')throw new Error('Login failed');
      tokens.push(result.token);
    }
    function req(path:string,method:string,token?:string,body?:object,requestOrigin=origin){
      return new NextRequest(origin+path,{method,headers:{origin:requestOrigin,'content-type':'application/json',...(token?{cookie:'gl_session='+token}:{})},...(body?{body:JSON.stringify(body)}:{})});
    }
    const customers='/api/saas/customers',shipments='/api/saas/shipments';
    expect((await customerGet(req(customers,'GET'))).status).toBe(401);
    expect((await customerPost(req(customers,'POST',tokens[0],{name:'A'},'https://evil.invalid'))).status).toBe(403);
    expect((await customerPost(req(customers,'POST',tokens[1],{name:'A'}))).status).toBe(403);
    expect((await customerGet(req(customers,'GET',tokens[3]))).status).toBe(403);
    expect((await customerPost(req(customers,'POST',tokens[0],{name:'A',organizationId:'log-b'}))).status).toBe(400);
    const a=await customerPost(req(customers,'POST',tokens[0],{name:'Client A'}));
    const b=await customerPost(req(customers,'POST',tokens[2],{name:'Client B'}));
    expect(a.status).toBe(201);expect(b.status).toBe(201);
    const aid=(await a.json()).data.id,bid=(await b.json()).data.id;
    const viewer=await customerGet(req(customers,'GET',tokens[1]));
    expect((await viewer.json()).data.map((c:{id:string})=>c.id)).toEqual([aid]);
    expect((await shipmentPost(req(shipments,'POST',tokens[0],{customerId:bid,origin:'Conakry',destination:'Kankan'}))).status).toBe(404);
    const created=await shipmentPost(req(shipments,'POST',tokens[0],{customerId:aid,origin:'Conakry',destination:'Kankan'}));
    expect(created.status).toBe(201);
    const shipment=(await created.json()).data;
    expect(shipment.trackingNumber.startsWith('GL-')).toBe(true);
    const path=shipments+'/'+shipment.id,context={params:Promise.resolve({id:shipment.id})};
    expect((await shipmentGet(req(path,'GET',tokens[2]),context)).status).toBe(404);
    expect((await shipmentPatch(req(path,'PATCH',tokens[2],{version:0,status:'confirmed'}),context)).status).toBe(404);
    expect((await shipmentPatch(req(path,'PATCH',tokens[0],{version:0,status:'delivered'}),context)).status).toBe(409);
    const updates=await Promise.all([0,1].map(()=>shipmentPatch(req(path,'PATCH',tokens[0],{version:0,status:'confirmed'}),context)));
    expect(updates.map(r=>r.status).sort()).toEqual([200,409]);
    expect((await shipmentPatch(req(path,'PATCH',tokens[0],{version:1,status:'in_transit'}),context)).status).toBe(200);
    expect((await shipmentPatch(req(path,'PATCH',tokens[0],{version:2,status:'delivered'}),context)).status).toBe(200);
    const detail=await shipmentGet(req(path,'GET',tokens[1]),context);
    expect((await detail.json()).data.events.map((e:{status:string})=>e.status)).toEqual(['draft','confirmed','in_transit','delivered']);
    expect(await restricted.customer.count()).toBe(0);
    expect(await restricted.shipment.count()).toBe(0);
    expect(await restricted.shipmentEvent.count()).toBe(0);
    await restricted.$transaction(async tx=>{
      await tx.$queryRaw`SELECT set_config('gl.organization_id','log-a',true)`;
      expect(await tx.customer.count()).toBe(1);
      expect(await tx.shipment.count()).toBe(1);
      expect(await tx.shipmentEvent.count()).toBe(4);
    });
    await expect(restricted.$transaction(async tx=>{
      await tx.$queryRaw`SELECT set_config('gl.organization_id','log-a',true)`;
      return tx.shipment.create({data:{organizationId:'log-a',customerId:bid,origin:'A',destination:'B',trackingNumber:'cross-tenant'}});
    })).rejects.toThrow();
    await expect(restricted.$transaction(async tx=>{
      await tx.$queryRaw`SELECT set_config('gl.organization_id','log-a',true)`;
      return tx.shipmentEvent.deleteMany({});
    })).rejects.toThrow();
    const identity:Identity={accountId:users[0],organizationId:'log-a',role:'admin',displayName:'Admin'};
    const fleetPath='/api/saas/vehicles';
    const fleetInput={registrationCountry:'GN',registration:'RC 1234-AB',category:'truck',payloadKg:20000};
    expect((await vehiclePost(req(fleetPath,'POST',tokens[1],fleetInput))).status).toBe(403);
    expect((await vehiclePost(req(fleetPath,'POST',tokens[0],fleetInput,'https://evil.invalid'))).status).toBe(403);
    expect((await vehiclePost(req(fleetPath,'POST',tokens[0],{...fleetInput,organizationId:'log-b'}))).status).toBe(400);
    const fleetResponse=await vehiclePost(req(fleetPath,'POST',tokens[0],fleetInput));
    expect(fleetResponse.status).toBe(201);
    const vehicle=(await fleetResponse.json()).data;
    expect((await vehiclePost(req(fleetPath,'POST',tokens[0],{...fleetInput,registration:'rc1234ab'}))).status).toBe(409);
    expect(await admin.vehicleEvent.count({where:{vehicleId:vehicle.id,actorId:users[0],action:'created'}})).toBe(1);
    expect((await listVehicles(identity,{q:'rc1234ab',status:'available'})).map(v=>v.id)).toEqual([vehicle.id]);
    expect(await listVehicles(identity,{status:'maintenance'})).toEqual([]);
    expect(await fleetOverview(identity)).toEqual({total:'1',available:'1',maintenance:'0',inactive:'0'});
    expect(await fleetOverview({...identity,accountId:users[2],organizationId:'log-b'})).toEqual({total:'0',available:'0',maintenance:'0',inactive:'0'});
    await expect(fleetOverview({...identity,accountId:users[3],role:'client'})).rejects.toThrow('Accès refusé');
    expect(await listVehicles({...identity,accountId:users[2],organizationId:'log-b'})).toEqual([]);
    const vehiclePath=fleetPath+'/'+vehicle.id, vehicleContext={params:Promise.resolve({id:vehicle.id})};
    expect((await vehiclePatch(req(vehiclePath,'PATCH',tokens[1],{version:0,status:'maintenance'}),vehicleContext)).status).toBe(403);
    expect((await vehiclePatch(req(vehiclePath,'PATCH',tokens[2],{version:0,status:'maintenance'}),vehicleContext)).status).toBe(404);
    expect((await vehiclePatch(req(vehiclePath,'PATCH',tokens[0],{version:0,status:'maintenance',organizationId:'log-b'}),vehicleContext)).status).toBe(400);
    const fleetChanges=await Promise.all([0,1].map(()=>vehiclePatch(req(vehiclePath,'PATCH',tokens[0],{version:0,status:'maintenance'}),vehicleContext)));
    expect(fleetChanges.map(r=>r.status).sort()).toEqual([200,409]);
    expect(await admin.vehicleEvent.count({where:{vehicleId:vehicle.id,action:'status_changed',previousStatus:'available',newStatus:'maintenance'}})).toBe(1);
    expect(await fleetOverview(identity)).toEqual({total:'1',available:'0',maintenance:'1',inactive:'0'});
    expect((await vehiclePatch(req(vehiclePath,'PATCH',tokens[0],{version:1,status:'inactive'}),vehicleContext)).status).toBe(200);
    expect(await admin.vehicleEvent.count({where:{vehicleId:vehicle.id,action:'status_changed'}})).toBe(2);
    const history=await vehicleHistory(identity,vehicle.id);
    expect(history.events.length).toBe(3);
    expect(history.events.filter(e=>e.action==='status_changed').map(e=>e.newStatus).sort()).toEqual(['inactive','maintenance']);
    await expect(vehicleHistory({...identity,accountId:users[2],organizationId:'log-b'},vehicle.id)).rejects.toThrow('Véhicule introuvable');
    expect(()=>vehicleHistory({...identity,accountId:users[1],role:'viewer'},vehicle.id)).toThrow('Accès refusé');
    expect(await restricted.vehicleEvent.count()).toBe(0);

    const devicePath=vehiclePath+'/devices';
    expect((await devicePost(req(devicePath,'POST',tokens[0],{label:'CI device'}),vehicleContext)).status).toBe(409);
    expect((await devicePost(req(devicePath,'POST',tokens[1],{label:'CI device'}),vehicleContext)).status).toBe(403);
    expect((await devicePost(req(devicePath,'POST',tokens[2],{label:'CI device'}),vehicleContext)).status).toBe(404);
    await admin.vehicle.update({where:{id:vehicle.id},data:{status:'available'}});
    expect((await devicePost(req(devicePath,'POST',tokens[0],{label:'CI device',organizationId:'log-b'}),vehicleContext)).status).toBe(400);
    const provisioned=await devicePost(req(devicePath,'POST',tokens[0],{label:'CI device'}),vehicleContext);
    expect(provisioned.status).toBe(201);
    const credential=(await provisioned.json()).data;
    expect(credential.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(credential.tokenHash).toBeUndefined();
    const storedDevice=await admin.gpsDevice.findUniqueOrThrow({where:{id:credential.id}});
    const expectedDigest=gpsDeviceDigest(credential.token);
    if (!expectedDigest) throw new Error('Invalid issued GPS token');
    expect(storedDevice.tokenHash).toBe(expectedDigest);
    expect(storedDevice.tokenHash).not.toBe(credential.token);
    expect(storedDevice.organizationId).toBe('log-a');
    expect(storedDevice.vehicleId).toBe(vehicle.id);
    expect(storedDevice.expiresAt.getTime()-storedDevice.createdAt.getTime()).toBe(30*24*60*60*1000);
    await expect((async()=>{await restricted.gpsDevice.findMany();})()).rejects.toThrow();
    const deviceList=await deviceGet(req(devicePath,'GET',tokens[0]),vehicleContext);
    expect(deviceList.status).toBe(200);
    const listed=(await deviceList.json()).data;
    expect(listed.length).toBe(1);
    expect(listed[0].tokenHash).toBeUndefined();
    expect(listed[0].token).toBeUndefined();
    expect((await deviceGet(req(devicePath,'GET',tokens[1]),vehicleContext)).status).toBe(403);
    expect((await deviceGet(req(devicePath,'GET',tokens[2]),vehicleContext)).status).toBe(404);
    const revokePath=devicePath+'/'+credential.id+'/revoke';
    const revokeContext={params:Promise.resolve({id:vehicle.id,deviceId:credential.id})};
    expect((await deviceRevoke(req(revokePath,'POST',tokens[2],{}),revokeContext)).status).toBe(404);
    expect((await deviceRevoke(req(revokePath,'POST',tokens[1],{}),revokeContext)).status).toBe(403);
    expect((await deviceRevoke(req(revokePath,'POST',tokens[0],{revokedAt:null}),revokeContext)).status).toBe(400);
    expect((await deviceRevoke(req(revokePath,'POST',tokens[0],{}),revokeContext)).status).toBe(200);
    const revoked=await admin.gpsDevice.findUniqueOrThrow({where:{id:credential.id}});
    expect(revoked.revokedAt).not.toBeNull();
    expect((await deviceRevoke(req(revokePath,'POST',tokens[0],{}),revokeContext)).status).toBe(200);
    const repeated=await admin.gpsDevice.findUniqueOrThrow({where:{id:credential.id}});
    expect(repeated.revokedAt?.getTime()).toEqual(revoked.revokedAt?.getTime());

    const freshDevice=await devicePost(req(devicePath,'POST',tokens[0],{label:'CI ingestion'}),vehicleContext);
    expect(freshDevice.status).toBe(201);
    const fresh=(await freshDevice.json()).data;
    const observation={eventId:'ci-gps-001',latitude:9.64,longitude:-13.58,observedAt:new Date().toISOString(),speedKmh:40};
    const gpsRequest=(token:string,body:unknown)=>new NextRequest(origin+'/api/saas/gps/observations',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)});
    const previousGpsFlag=process.env.SAAS_GPS_INGESTION_ENABLED;
    try {
      process.env.SAAS_GPS_INGESTION_ENABLED='false';
      expect((await gpsPost(gpsRequest(fresh.token,observation))).status).toBe(503);
      process.env.SAAS_GPS_INGESTION_ENABLED='true';
      expect((await gpsPost(gpsRequest(fresh.token,{...observation,eventId:'x'.repeat(5000)}))).status).toBe(413);
      expect((await gpsPost(gpsRequest(fresh.token,{...observation,eventId:'é'.repeat(2100)}))).status).toBe(413);
      expect((await gpsPost(new NextRequest(origin+'/api/saas/gps/observations',{method:'POST',headers:{Authorization:'Bearer '+fresh.token,'Content-Type':'application/json','Content-Length':'999999'},body:JSON.stringify(observation)}))).status).toBe(413);

      expect((await gpsPost(gpsRequest(credential.token,observation))).status).toBe(401);
      expect((await gpsPost(gpsRequest(fresh.token,{...observation,organizationId:'log-b'}))).status).toBe(400);
      const deviceHash=(await admin.gpsDevice.findUniqueOrThrow({where:{id:fresh.id}})).tokenHash;
      const forgedObserved=new Date(Date.now()-8*86400000);
      const rejected=await restricted.$queryRaw<Array<{result:string}>>`SELECT public.gl_ingest_gps(${deviceHash}::text,'forged-gps-id'::text,'forged-gps-event'::text,9.64::double precision,-13.58::double precision,${forgedObserved}::timestamp,${forgedObserved}::timestamp,NULL::double precision,NULL::double precision,NULL::double precision) AS result`;
      expect(rejected[0]?.result).toBe('invalid');
      expect(await admin.gpsObservation.count({where:{eventId:'forged-gps-event'}})).toBe(0);
      const submissions=await Promise.all([0,1].map(()=>gpsPost(gpsRequest(fresh.token,observation))));
      expect(submissions.map(res=>res.status).sort()).toEqual([200,201]);
      expect((await gpsPost(gpsRequest(fresh.token,{...observation,latitude:10}))).status).toBe(409);
      const stored=await admin.gpsObservation.findMany({where:{eventId:observation.eventId}});
      expect(stored.length).toBe(1);
      expect(stored[0].organizationId).toBe('log-a');
      expect(stored[0].vehicleId).toBe(vehicle.id);
      expect(stored[0].latitude).toBe(observation.latitude);
      await admin.gpsDevice.update({where:{id:fresh.id},data:{revokedAt:new Date()}});
      expect((await gpsPost(gpsRequest(fresh.token,{...observation,eventId:'ci-gps-002'}))).status).toBe(401);
      expect(await admin.gpsObservation.count({where:{vehicleId:vehicle.id}})).toBe(1);
      await expect((async()=>{await restricted.gpsObservation.findMany();})()).rejects.toThrow();
      const positionPath=vehiclePath+'/position';
      const positionResponse=await positionGet(req(positionPath,'GET',tokens[0]),vehicleContext);
      expect(positionResponse.status).toBe(200);
      const position=(await positionResponse.json()).data;
      expect(position.vehicle.id).toBe(vehicle.id);
      expect(position.position.latitude).toBe(observation.latitude);
      expect(position.position.longitude).toBe(observation.longitude);
      expect(position.freshness).toBe('recent');
      expect(position.position.eventId).toBeUndefined();
      expect((await positionGet(req(positionPath,'GET',tokens[1]),vehicleContext)).status).toBe(403);
      expect((await positionGet(req(positionPath,'GET',tokens[2]),vehicleContext)).status).toBe(404);
      expect((await positionGet(req(positionPath,'GET',tokens[3]),vehicleContext)).status).toBe(403);
      expect(await restricted.gpsObservation.findMany({select:{latitude:true}})).toEqual([]);

    } finally {
      if(previousGpsFlag===undefined)delete process.env.SAAS_GPS_INGESTION_ENABLED;
      else process.env.SAAS_GPS_INGESTION_ENABLED=previousGpsFlag;
    }
    const driverPath='/api/saas/drivers', driverFixture={employeeCode:'drv-001',displayName:'Conducteur fictif'};
    expect((await driverPost(req(driverPath,'POST',tokens[1],driverFixture))).status).toBe(403);
    expect((await driverPost(req(driverPath,'POST',tokens[0],{...driverFixture,organizationId:'log-b'}))).status).toBe(400);
    const driverResponse=await driverPost(req(driverPath,'POST',tokens[0],driverFixture));
    expect(driverResponse.status).toBe(201);
    expect((await driverResponse.json()).data.employeeCode).toBe('DRV-001');
    expect((await driverPost(req(driverPath,'POST',tokens[0],driverFixture))).status).toBe(409);
    expect((await (await driverGet(req(driverPath,'GET',tokens[1]))).json()).data.length).toBe(1);
    expect((await (await driverGet(req(driverPath,'GET',tokens[2]))).json()).data).toEqual([]);
    expect(await restricted.driver.count()).toBe(0);
    const assignmentPath='/api/saas/assignments';
    const driver=await admin.driver.findFirstOrThrow({where:{organizationId:'log-a',employeeCode:'DRV-001'}});
    const assignment={vehicleId:vehicle.id,driverId:driver.id,startsAt:'2026-12-07T08:00:00Z',endsAt:'2026-12-07T10:00:00Z'};
    expect((await assignmentPost(req(assignmentPath,'POST',tokens[1],assignment))).status).toBe(403);
    expect((await assignmentPost(req(assignmentPath,'POST',tokens[2],assignment))).status).toBe(404);
    expect((await assignmentPost(req(assignmentPath,'POST',tokens[0],{...assignment,organizationId:'log-b'}))).status).toBe(400);
    const reservations=await Promise.all([0,1].map(()=>assignmentPost(req(assignmentPath,'POST',tokens[0],assignment))));
    expect(reservations.map(r=>r.status).sort()).toEqual([201,409]);
    expect(await admin.fleetAssignment.count({where:{organizationId:'log-a'}})).toBe(1);
    expect((await assignmentPost(req(assignmentPath,'POST',tokens[0],{...assignment,startsAt:assignment.endsAt,endsAt:'2026-12-07T11:00:00Z'}))).status).toBe(201);
    const ownAssignments=await assignmentGet(req(assignmentPath,'GET',tokens[1]));
    expect(ownAssignments.status).toBe(200);
    expect((await ownAssignments.json()).data.length).toBe(2);
    expect((await (await assignmentGet(req(assignmentPath,'GET',tokens[2]))).json()).data).toEqual([]);
    expect((await assignmentGet(req(assignmentPath,'GET',tokens[3]))).status).toBe(403);
    expect(await restricted.fleetAssignment.count()).toBe(0);
    const fuelPath='/api/saas/fuel';
    const fuelFixture={vehicleId:vehicle.id,eventId:'ci-fuel-001',volumeMl:50000,amountMinor:600000,currency:'GNF',odometerKm:125000,recordedAt:new Date().toISOString()};
    expect((await fuelPost(req(fuelPath,'POST',tokens[1],fuelFixture))).status).toBe(403);
    expect((await fuelPost(req(fuelPath,'POST',tokens[2],fuelFixture))).status).toBe(404);
    expect((await fuelPost(req(fuelPath,'POST',tokens[0],{...fuelFixture,organizationId:'log-b'}))).status).toBe(400);
    const fuelWrites=await Promise.all([0,1].map(()=>fuelPost(req(fuelPath,'POST',tokens[0],fuelFixture))));
    expect(fuelWrites.map(response=>response.status).sort()).toEqual([200,201]);
    expect(await admin.fuelEntry.count({where:{vehicleId:vehicle.id}})).toBe(1);
    expect((await fuelPost(req(fuelPath,'POST',tokens[0],{...fuelFixture,amountMinor:700000}))).status).toBe(409);
    expect((await fuelPost(req(fuelPath,'POST',tokens[0],{...fuelFixture,eventId:'future',recordedAt:new Date(Date.now()+3600000).toISOString()}))).status).toBe(400);
    const fuelList=await fuelGet(req(fuelPath,'GET',tokens[0]));
    expect(fuelList.status).toBe(200);
    expect((await fuelList.json()).data[0]).toMatchObject({volumeMl:50000,amountMinor:600000,currency:'GNF'});
    expect((await fuelGet(req(fuelPath,'GET',tokens[1]))).status).toBe(403);
    expect((await fuelGet(req(fuelPath,'GET',tokens[3]))).status).toBe(403);
    expect((await (await fuelGet(req(fuelPath,'GET',tokens[2]))).json()).data).toEqual([]);
    expect(await restricted.fuelEntry.count()).toBe(0);
    const boundedRequest=(body:string,mime:string)=>new NextRequest(origin+'/api/saas/customers',{method:'POST',headers:{Origin:origin,Cookie:'gl_session='+tokens[0],'Content-Type':mime},body});
    expect((await customerPost(boundedRequest(JSON.stringify({name:'é'.repeat(4200)}),'application/json'))).status).toBe(413);
    expect((await customerPost(boundedRequest('{"name":"Fixture"}','application/jsonx'))).status).toBe(415);
    const malformedJsonResponse=await customerPost(boundedRequest('{','application/json'));
    expect(malformedJsonResponse.status).toBe(400);
    const maintenancePath='/api/saas/maintenance';
    const maintenanceFixture={vehicleId:vehicle.id,eventId:'ci-maint-001',category:'preventive',summary:'Vidange',scheduledAt:new Date(Date.now()+86400000).toISOString(),dueOdometerKm:130000};
    expect((await maintenancePost(req(maintenancePath,'POST',tokens[1],maintenanceFixture))).status).toBe(403);
    expect((await maintenancePost(req(maintenancePath,'POST',tokens[2],maintenanceFixture))).status).toBe(404);
    expect((await maintenancePost(req(maintenancePath,'POST',tokens[0],{...maintenanceFixture,status:'completed'}))).status).toBe(400);
    const maintenanceWrites=await Promise.all([0,1].map(()=>maintenancePost(req(maintenancePath,'POST',tokens[0],maintenanceFixture))));
    expect(maintenanceWrites.map(response=>response.status).sort()).toEqual([200,201]);
    expect(await admin.maintenanceRequest.count({where:{vehicleId:vehicle.id}})).toBe(1);
    expect((await maintenancePost(req(maintenancePath,'POST',tokens[0],{...maintenanceFixture,summary:'Different'}))).status).toBe(409);
    const maintenanceList=await maintenanceGet(req(maintenancePath,'GET',tokens[0]));
    expect(maintenanceList.status).toBe(200);
    expect((await maintenanceList.json()).data[0]).toMatchObject({status:'planned',version:0,summary:'Vidange'});
    expect((await maintenanceGet(req(maintenancePath,'GET',tokens[1]))).status).toBe(403);
    expect((await maintenanceGet(req(maintenancePath,'GET',tokens[3]))).status).toBe(403);
    expect((await (await maintenanceGet(req(maintenancePath,'GET',tokens[2]))).json()).data).toEqual([]);
    expect(await restricted.maintenanceRequest.count()).toBe(0);
    const maintenanceRecord=await admin.maintenanceRequest.findFirstOrThrow({where:{vehicleId:vehicle.id}});
    const maintenanceContext={params:Promise.resolve({id:maintenanceRecord.id})};
    const transitionPath=maintenancePath+'/'+maintenanceRecord.id;
    const transition={status:'in_progress',version:0};
    expect((await maintenancePatch(req(transitionPath,'PATCH',tokens[1],transition),maintenanceContext)).status).toBe(403);
    expect((await maintenancePatch(req(transitionPath,'PATCH',tokens[2],transition),maintenanceContext)).status).toBe(404);
    expect((await maintenancePatch(req(transitionPath,'PATCH',tokens[0],{status:'completed',version:0}),maintenanceContext)).status).toBe(409);
    const maintenanceTransitions=await Promise.all([0,1].map(()=>maintenancePatch(req(transitionPath,'PATCH',tokens[0],transition),maintenanceContext)));
    expect(maintenanceTransitions.map(response=>response.status).sort()).toEqual([200,409]);
    expect((await maintenancePatch(req(transitionPath,'PATCH',tokens[0],{status:'completed',version:1}),maintenanceContext)).status).toBe(200);
    expect((await maintenancePatch(req(transitionPath,'PATCH',tokens[0],{status:'planned',version:2}),maintenanceContext)).status).toBe(409);
    expect(await admin.maintenanceRequest.findUnique({where:{id:maintenanceRecord.id}})).toMatchObject({status:'completed',version:2});
    const audit=await admin.maintenanceTransitionEvent.findMany({where:{organizationId:'log-a',requestId:maintenanceRecord.id},orderBy:{version:'asc'}});
    expect(audit.map(e=>({version:e.version,actorId:e.actorId,previousStatus:e.previousStatus,newStatus:e.newStatus}))).toEqual([
      {version:1,actorId:users[0],previousStatus:'planned',newStatus:'in_progress'},
      {version:2,actorId:users[0],previousStatus:'in_progress',newStatus:'completed'}
    ]);
    expect(await restricted.maintenanceTransitionEvent.findMany()).toEqual([]);
    const historyPath=transitionPath+'/history';
    const maintenanceHistoryResponse=await maintenanceHistoryGet(req(historyPath,'GET',tokens[0]),maintenanceContext);
    expect(maintenanceHistoryResponse.status).toBe(200);
    expect((await maintenanceHistoryResponse.json()).data.events.map((e:{version:number})=>e.version)).toEqual([2,1]);
    expect((await maintenanceHistoryGet(req(historyPath,'GET',tokens[1]),maintenanceContext)).status).toBe(403);
    expect((await maintenanceHistoryGet(req(historyPath,'GET',tokens[2]),maintenanceContext)).status).toBe(404);
    expect((await maintenanceHistoryGet(req(historyPath,'GET',tokens[3]),maintenanceContext)).status).toBe(403);


    // Seed above the former 100-row UI limit; the second tenant must not leak.
    await admin.shipment.createMany({data:Array.from({length:101},(_,i)=>({organizationId:'log-a',customerId:aid,origin:'A',destination:'B',trackingNumber:'overview-a-'+i,status:'in_transit' as const}))});
    await admin.shipment.create({data:{organizationId:'log-b',customerId:bid,origin:'B',destination:'C',trackingNumber:'overview-b',status:'delivered'}});
    expect(await operationalOverview(identity)).toEqual({shipments:'102',inTransit:'101',delivered:'1',assigned:'0'});
    expect(await operationalOverview({...identity,accountId:users[1],role:'viewer'})).toEqual({shipments:'102',inTransit:'101',delivered:'1',assigned:'0'});
    expect(await operationalOverview({...identity,accountId:users[2],organizationId:'log-b'})).toEqual({shipments:'1',inTransit:'0',delivered:'1',assigned:'0'});
    await expect(operationalOverview({...identity,accountId:users[3],role:'client'})).rejects.toThrow('Accès refusé');
    await admin.membership.update({where:{organizationId_accountId:{organizationId:'log-a',accountId:users[0]}},data:{role:'viewer'}});
    await expect(createCustomer(identity,{name:'Denied'})).rejects.toThrow('Accès refusé');
    await admin.membership.update({where:{organizationId_accountId:{organizationId:'log-a',accountId:users[0]}},data:{active:false}});
    await expect(listCustomers(identity)).rejects.toThrow('Accès refusé');
    await expect(operationalOverview(identity)).rejects.toThrow('Accès refusé');
  } finally {
    await admin.maintenanceTransitionEvent.deleteMany({where:{organizationId:{in:orgs}}});
    await admin.maintenanceRequest.deleteMany({where:{organizationId:{in:orgs}}});
    await admin.fuelEntry.deleteMany({where:{organizationId:{in:orgs}}});
    await admin.fleetAssignment.deleteMany({where:{organizationId:{in:orgs}}});
    await admin.gpsObservation.deleteMany({where:{organizationId:{in:orgs}}});
    await admin.gpsDevice.deleteMany({where:{organizationId:{in:orgs}}});
    await admin.driver.deleteMany({where:{organizationId:{in:orgs}}});
    await admin.vehicleEvent.deleteMany({where:{organizationId:{in:orgs}}});
    await admin.vehicle.deleteMany({where:{organizationId:{in:orgs}}});
    await admin.shipmentEvent.deleteMany({where:{organizationId:{in:orgs}}});
    await admin.shipment.deleteMany({where:{organizationId:{in:orgs}}});
    await admin.customer.deleteMany({where:{organizationId:{in:orgs}}});
    await admin.session.deleteMany({where:{accountId:{in:users}}});
    await admin.membership.deleteMany({where:{organizationId:{in:orgs}}});
    await admin.account.deleteMany({where:{id:{in:users}}});
    await admin.organization.deleteMany({where:{id:{in:orgs}}});
    await admin.$disconnect();await restricted.$disconnect();
  }
},30000);

test('vehicle registry input normalizes plates and rejects unsafe or ambiguous values', () => {
  const valid = {registrationCountry:'gn', registration:'RC 1234-AB', category:'truck', payloadKg:20000};
  expect(vehicleInput.parse(valid)).toMatchObject({registrationCountry:'GN',registration:'RC 1234-AB',normalizedRegistration:'RC1234AB',status:'available'});
  expect(vehicleInput.parse({...valid,registration:'rc1234ab'}).normalizedRegistration).toBe('RC1234AB');
  for (const invalid of [{registration:'---'}, {registration:'A/B'}, {registration:'A\nB'}, {registrationCountry:'GIN'}, {payloadKg:-1}, {payloadKg:1.5}, {payloadKg:2147483648}, {category:'unknown'}, {organizationId:'other'}, {normalizedRegistration:'forged'}]) {
    expect(vehicleInput.safeParse({...valid,...invalid}).success).toBe(false);
  }
});
