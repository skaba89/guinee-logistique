import {randomUUID} from 'node:crypto';
import {PrismaClient} from '../../generated/saas';
import {gpsDeviceDigest} from './saas-gps-device-token';
import {parseGpsObservation} from './saas-gps-input';

let client:PrismaClient|undefined;
export async function ingestGpsObservation(token:string,input:unknown){
 const digest=gpsDeviceDigest(token);
 if(!digest)return 'unauthorized';
 const receivedAt=new Date();
 const data=parseGpsObservation(input,receivedAt);
 const url=process.env.SAAS_TENANT_DATABASE_URL;
 if(!url)throw new Error('GPS database unavailable');
 const db=client??=new PrismaClient({datasourceUrl:url});
 const rows=await db.$queryRaw<Array<{result:string}>>`SELECT public.gl_ingest_gps(${digest}::text,${randomUUID()}::text,${data.eventId}::text,${data.latitude}::double precision,${data.longitude}::double precision,${data.observedAt}::timestamp,${receivedAt}::timestamp,${data.accuracyMeters??null}::double precision,${data.speedKmh??null}::double precision,${data.heading??null}::double precision) AS result`;
 return rows[0]?.result??'unavailable';
}
