import Link from 'next/link';
import {redirect,notFound} from 'next/navigation';
import {pageSession} from '@/lib/saas-page';
import {listGpsDevices,LogisticsError} from '@/lib/saas-logistics';
import Unavailable from '@/components/saas/unavailable';
import GpsDeviceControls from '@/components/saas/gps-device-controls';

export default async function Devices({params}:{params:Promise<{id:string}>}){
 const session=await pageSession();
 if(session.status==='anonymous')redirect('/saas/login');
 if(session.status==='unavailable')return <Unavailable/>;
 if(!['admin','manager'].includes(session.identity.role))return <h1>Accès refusé</h1>;
 const {id}=await params;
 let devices;
 try{devices=await listGpsDevices(session.identity,id);}catch(error){
  if(error instanceof LogisticsError&&error.status===404)notFound();
  if(error instanceof LogisticsError&&error.status===403)return <h1>Accès refusé</h1>;
  return <Unavailable/>;
 }
 return <section className="space-y-5">
  <Link href="/saas/fleet" prefetch={false} className="underline">Retour à la flotte</Link>
  <h1 className="text-2xl font-bold">Équipements GPS</h1>
  <p className="text-sm">Gestion des identifiants uniquement. La collecte des positions nécessite une activation et une qualification distinctes.</p>
  <GpsDeviceControls vehicleId={id} devices={devices.map(d=>({id:d.id,label:d.label,expiresAt:d.expiresAt.toISOString(),revokedAt:d.revokedAt?.toISOString()??null}))}/>
 </section>;
}
