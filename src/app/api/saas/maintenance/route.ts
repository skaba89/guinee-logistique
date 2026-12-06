import {NextRequest} from 'next/server';
import {createMaintenanceRequest,listMaintenanceRequests} from '@/lib/saas-logistics';
import {logisticsRequest} from '@/lib/saas-logistics-http';
import {json} from '@/lib/saas-auth-http';

export function GET(request:NextRequest){
 return logisticsRequest(request,false,identity=>listMaintenanceRequests(identity));
}
export function POST(request:NextRequest){
 return logisticsRequest(request,true,async(identity,body)=>{
  const result=await createMaintenanceRequest(identity,body);
  return json({data:result.entry},result.created?201:200);
 });
}
