import {NextRequest} from 'next/server';
import {listWarehouseLocations,createWarehouseLocation} from '@/lib/saas-logistics';
import {logisticsRequest} from '@/lib/saas-logistics-http';
export async function GET(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 return logisticsRequest(request,false,identity=>listWarehouseLocations(identity,id));
}
export async function POST(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 return logisticsRequest(request,true,(identity,body)=>createWarehouseLocation(identity,id,body),201);
}
