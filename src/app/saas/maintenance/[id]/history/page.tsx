import Link from 'next/link';
import {redirect,notFound} from 'next/navigation';
import {pageSession} from '@/lib/saas-page';
import {maintenanceHistory,LogisticsError} from '@/lib/saas-logistics';
import Unavailable from '@/components/saas/unavailable';

const labels:Record<string,string>={planned:'Planifiée',in_progress:'En cours',completed:'Terminée',cancelled:'Annulée'};
export default async function History({params}:{params:Promise<{id:string}>}){
 const session=await pageSession();
 if(session.status==='anonymous')redirect('/saas/login');
 if(session.status==='unavailable')return <Unavailable/>;
 if(!['admin','manager'].includes(session.identity.role))return <h1>Accès refusé</h1>;
 const {id}=await params;
 let result;
 try{result=await maintenanceHistory(session.identity,id);}catch(error){
  if(error instanceof LogisticsError&&error.status===404)notFound();
  if(error instanceof LogisticsError&&error.status===403)return <h1>Accès refusé</h1>;
  return <Unavailable/>;
 }
 return <section className="space-y-5">
  <Link href="/saas/maintenance" prefetch={false} className="underline">Retour à la maintenance</Link>
  <h1 className="text-2xl font-bold">Journal de maintenance</h1>
  <article className="rounded-2xl border p-5 space-y-2">
   <h2 className="font-semibold">{result.request.vehicle.registration}</h2>
   <p className="break-words">{result.request.summary}</p>
   <p>Statut : {labels[result.request.status]??'Inconnu'} · Version {result.request.version}</p>
  </article>
  <p className="text-sm">Les 100 derniers événements enregistrés depuis l’activation du journal. Les transitions antérieures peuvent ne pas être disponibles. Journal en lecture seule.</p>
  {result.events.length===0?<p>Aucun événement enregistré.</p>:<ol className="space-y-3">{result.events.map(e=><li key={e.version} className="rounded-xl border p-4">
   <p className="font-semibold">{labels[e.previousStatus]??'Inconnu'} → {labels[e.newStatus]??'Inconnu'}</p>
   <p className="text-sm">Version {e.version} · <time dateTime={e.createdAt.toISOString()}>{e.createdAt.toISOString()}</time></p>
   <p className="break-all text-xs">Identifiant acteur : {e.actorId}</p>
  </li>)}</ol>}
 </section>;
}
