import { z } from 'zod';

// Provider adapters must authenticate devices and resolve tenant/vehicle server-side.
// This contract intentionally excludes organization, vehicle and actor identifiers.
export const gpsObservationInput = z.object({
  eventId: z.string().min(1).max(128).regex(/^[A-Za-z0-9._:-]+$/),
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
  observedAt: z.string().datetime({offset:true}),
  accuracyMeters: z.number().finite().min(0).max(100000).optional(),
  speedKmh: z.number().finite().min(0).max(300).optional(),
  heading: z.number().finite().min(0).lt(360).optional(),
}).strict();

export function parseGpsObservation(input:unknown,receivedAt:Date) {
  const data=gpsObservationInput.parse(input);
  const observedAt=new Date(data.observedAt);
  const now=receivedAt.getTime(), observed=observedAt.getTime();
  if(!Number.isFinite(now)||!Number.isFinite(observed)||observed>now+5*60*1000||observed<now-7*24*60*60*1000) throw new Error('Horodatage GPS hors fenêtre');
  return {...data,observedAt};
}
