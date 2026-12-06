import {NextRequest} from 'next/server';
import {latestVehiclePosition} from '@/lib/saas-logistics';
import {logisticsRequest} from '@/lib/saas-logistics-http';
export async function GET(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 return logisticsRequest(request,false,identity=>latestVehiclePosition(identity,id));
}
