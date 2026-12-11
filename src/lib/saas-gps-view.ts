import {gpsFreshness} from './saas-gps-freshness';

// Explicit allowlist for display. Never forward provider credentials or raw payloads.
export function gpsPositionView(observation:{latitude:number;longitude:number;observedAt:Date;speedKmh:number|null;accuracyMeters:number|null}|null,now:Date){
 if(!observation)return {position:null,freshness:'unknown' as const};
 const {latitude,longitude,observedAt,speedKmh,accuracyMeters}=observation;
 const freshness=gpsFreshness(observedAt,now);
 if(freshness==='unknown'||!Number.isFinite(latitude)||!Number.isFinite(longitude)||latitude < -90||latitude > 90||longitude < -180||longitude > 180)return {position:null,freshness:'unknown' as const};
 return {position:{latitude,longitude,observedAt:observedAt.toISOString(),speedKmh:speedKmh!==null&&Number.isFinite(speedKmh)&&speedKmh>=0&&speedKmh<=300?speedKmh:null,accuracyMeters:accuracyMeters!==null&&Number.isFinite(accuracyMeters)&&accuracyMeters>=0&&accuracyMeters<=100000?accuracyMeters:null},freshness};
}

// Bounded display projection for a future tenant-scoped history query.
export function gpsHistoryView(observations:ReadonlyArray<NonNullable<Parameters<typeof gpsPositionView>[0]>>,now:Date){
 return observations.slice(0,100).map(row=>gpsPositionView(row,now)).filter(row=>row.position!==null);
}
