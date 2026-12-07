import {NextRequest} from 'next/server';
import {transitionTransportOrder} from '@/lib/saas-logistics';
import {logisticsRequest} from '@/lib/saas-logistics-http';
export async function PATCH(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 return logisticsRequest(request,true,(identity,body)=>transitionTransportOrder(identity,id,body));
}
