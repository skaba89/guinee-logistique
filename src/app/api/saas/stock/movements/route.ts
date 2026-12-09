import {NextRequest} from 'next/server';
import {applyStockMovement} from '@/lib/saas-logistics';
import {logisticsRequest} from '@/lib/saas-logistics-http';
import {json} from '@/lib/saas-auth-http';
export function POST(request:NextRequest){
 return logisticsRequest(request,true,async(identity,body)=>{
  const result=await applyStockMovement(identity,body);
  return json({data:result},result.created?201:200);
 });
}
