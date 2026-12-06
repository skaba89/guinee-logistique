import {NextRequest} from 'next/server';
import {listFleetAssignments,createFleetAssignment} from '@/lib/saas-logistics';
import {logisticsRequest} from '@/lib/saas-logistics-http';
export function GET(request:NextRequest){return logisticsRequest(request,false,identity=>listFleetAssignments(identity));}
export function POST(request:NextRequest){return logisticsRequest(request,true,(identity,body)=>createFleetAssignment(identity,body),201);}
