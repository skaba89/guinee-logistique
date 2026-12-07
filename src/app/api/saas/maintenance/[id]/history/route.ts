import {NextRequest} from 'next/server';
import {maintenanceHistory} from '@/lib/saas-logistics';
import {logisticsRequest} from '@/lib/saas-logistics-http';
export async function GET(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 return logisticsRequest(request,false,identity=>maintenanceHistory(identity,id));
}
