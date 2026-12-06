import {NextRequest} from 'next/server';
import {listDrivers,createDriver} from '@/lib/saas-logistics';
import {logisticsRequest} from '@/lib/saas-logistics-http';
export function GET(request:NextRequest){return logisticsRequest(request,false,identity=>listDrivers(identity));}
export function POST(request:NextRequest){return logisticsRequest(request,true,(identity,body)=>createDriver(identity,body),201);}
