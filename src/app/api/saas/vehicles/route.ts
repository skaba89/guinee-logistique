import { NextRequest } from 'next/server';
import { createVehicle, listVehicles } from '@/lib/saas-logistics';
import { logisticsRequest } from '@/lib/saas-logistics-http';

export function GET(request: NextRequest) {
  return logisticsRequest(request, false, identity => listVehicles(identity));
}
export function POST(request: NextRequest) {
  return logisticsRequest(request, true, (identity, body) => createVehicle(identity, body), 201);
}
