import {NextRequest} from 'next/server';
import {json} from '@/lib/saas-auth-http';
import {observeSaas} from '@/lib/saas-observability';
import {ingestGpsObservation} from '@/lib/saas-gps-ingestion';
import {boundedJson,BodyLimitError} from '@/lib/saas-bounded-json';
import {parseGpsObservation} from '@/lib/saas-gps-input';

export async function POST(request:NextRequest){
 return observeSaas(request,async()=>{
  if(process.env.SAAS_GPS_INGESTION_ENABLED!=='true')return json({error:'Service indisponible'},503);
  const authorization=request.headers.get('authorization')??'';
  const match=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(authorization);
  if(!match)return json({error:'Non authentifié'},401);
  if(request.headers.get('content-type')?.split(';',1)[0].trim().toLowerCase()!=='application/json')return json({error:'Format invalide'},415);
  let body:unknown;
  try{
   body=await boundedJson(request,4096);
   parseGpsObservation(body,new Date());
  }catch(error){return error instanceof BodyLimitError?json({error:'Requête trop volumineuse'},413):json({error:'Données invalides'},400);}
  try{
   const result=await ingestGpsObservation(match[1],body);
   if(result==='invalid')return json({error:'Données invalides'},400);
   if(result==='unauthorized')return json({error:'Non authentifié'},401);
   if(result==='accepted')return json({data:{status:result}},201);
   if(result==='duplicate')return json({data:{status:result}},200);
   if(result==='conflict')return json({error:'Identifiant événement déjà utilisé'},409);
   return json({error:'Service indisponible'},503);
  }catch{return json({error:'Service indisponible'},503);}
 });
}
