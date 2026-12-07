import {NextRequest} from 'next/server';
import {listWarehouses,createWarehouse} from '@/lib/saas-logistics';
import {logisticsRequest} from '@/lib/saas-logistics-http';
export function GET(request:NextRequest){return logisticsRequest(request,false,identity=>listWarehouses(identity));}
export function POST(request:NextRequest){return logisticsRequest(request,true,(identity,body)=>createWarehouse(identity,body),201);}
