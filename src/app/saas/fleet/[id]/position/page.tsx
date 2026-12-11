import Link from 'next/link';
import {redirect,notFound} from 'next/navigation';
import {pageSession} from '@/lib/saas-page';
import {latestVehiclePosition,LogisticsError} from '@/lib/saas-logistics';
import Unavailable from '@/components/saas/unavailable';

export default async function Position({params}:{params:Promise<{id:string}>}){
 const session=await pageSession();
 if(session.status==='anonymous')redirect('/saas/login');
 if(session.status==='unavailable')return <Unavailable/>;
 if(!['admin','manager'].includes(session.identity.role))return <h1>Accès refusé</h1>;
 const {id}=await params;
 let result;
 try{result=await latestVehiclePosition(session.identity,id);}catch(error){
  if(error instanceof LogisticsError&&error.status===404)notFound();
  if(error instanceof LogisticsError&&error.status===403)return <h1>Accès refusé</h1>;
  return <Unavailable/>;
 }
 const labels={recent:'Récente',delayed:'Retardée',stale:'Ancienne',unknown:'Inconnue'};
 const position=result.position;
 const ageMinutes=position?Math.max(0,Math.floor((Date.now()-Date.parse(position.observedAt))/60000)):null;
 return <section className="space-y-5">
  <Link href="/saas/fleet" prefetch={false} className="underline">Retour à la flotte</Link>
  <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold">Position GPS · {result.vehicle.registration}</h1><Link href={'/saas/fleet/'+encodeURIComponent(id)+'/position'} prefetch={false} className="rounded-lg border px-4 py-2">Actualiser la page</Link></div>
  <p className="text-sm">Dernière observation enregistrée, et non position en temps réel. Aucune coordonnée n’est envoyée à un service cartographique externe.</p>
  <section className="space-y-3 rounded-2xl border p-5">
   <h2 className="text-lg font-semibold">Fraîcheur : {labels[result.freshness]}</h2>
   {result.freshness==='stale'&&<p role="status" className="rounded border p-3">Position ancienne : ne pas utiliser pour confirmer une présence actuelle.</p>}
   {result.freshness==='delayed'&&<p role="status" className="rounded border p-3">Transmission retardée : vérifier la dernière observation avant toute décision.</p>}
   {position?<dl className="grid gap-4 sm:grid-cols-2">{[{label:'Latitude',value:position.latitude.toFixed(5)},{label:'Longitude',value:position.longitude.toFixed(5)},{label:'Observation UTC',value:position.observedAt},{label:'Âge au chargement',value:ageMinutes===null?'Non renseigné':ageMinutes+' min'},{label:'Vitesse observée',value:position.speedKmh===null?'Non renseignée':position.speedKmh+' km/h'},{label:'Précision',value:position.accuracyMeters===null?'Non renseignée':position.accuracyMeters+' m'}].map(item=><div key={item.label} className="min-w-0 rounded-xl bg-slate-50 p-4 dark:bg-slate-800"><dt className="text-sm">{item.label}</dt><dd className="mt-1 break-words font-medium tabular-nums">{item.value}</dd></div>)}</dl>:<p role="status">Aucune position GPS valide enregistrée.</p>}
  </section>
  <p className="text-xs">La fraîcheur est calculée lors du chargement. Le statut administratif du véhicule ne prouve pas son déplacement.</p>
 </section>;
}
