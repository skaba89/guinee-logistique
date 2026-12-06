import {NextRequest} from 'next/server';
import {revokeGpsDevice} from '@/lib/saas-logistics';
import {logisticsRequest} from '@/lib/saas-logistics-http';
export async function POST(request:NextRequest,{params}:{params:Promise<{id:string;deviceId:string}>}){
 const {id,deviceId}=await params;
 return logisticsRequest(request,true,(identity,body)=>revokeGpsDevice(identity,id,deviceId,body));
}
