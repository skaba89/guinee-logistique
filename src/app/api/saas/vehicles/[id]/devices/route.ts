import {NextRequest} from 'next/server';
import {provisionGpsDevice,listGpsDevices} from '@/lib/saas-logistics';
import {logisticsRequest} from '@/lib/saas-logistics-http';
export async function POST(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 return logisticsRequest(request,true,(identity,body)=>provisionGpsDevice(identity,id,body),201);
}

export async function GET(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 return logisticsRequest(request,false,identity=>listGpsDevices(identity,id));
}
