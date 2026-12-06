import Link from 'next/link';
import {redirect,notFound} from 'next/navigation';
import {pageSession} from '@/lib/saas-page';
import {vehicleHistory,LogisticsError} from '@/lib/saas-logistics';
import Unavailable from '@/components/saas/unavailable';

export default async function History({params}:{params:Promise<{id:string}>}) {
  const session=await pageSession();
  if(session.status==='anonymous') redirect('/saas/login');
  if(session.status==='unavailable') return <Unavailable/>;
  if(!['admin','manager'].includes(session.identity.role)) return <h1>Accès refusé</h1>;
  const {id}=await params;
  let result;
  try {result=await vehicleHistory(session.identity,id);} catch(error) {
    if(error instanceof LogisticsError && error.status===404) notFound();
    if(error instanceof LogisticsError && error.status===403) return <h1>Accès refusé</h1>;
    return <Unavailable/>;
  }
  const labels={available:'Disponible',maintenance:'Maintenance',inactive:'Inactif'};
  return <section className="space-y-4">
    <Link href="/saas/fleet" prefetch={false} className="underline">Retour à la flotte</Link>
    <h1 className="text-2xl font-bold">Historique · {result.vehicle.registration}</h1>
    <p className="text-sm">Les 100 derniers événements enregistrés. Journal non modifiable depuis cette interface.</p>
    {result.events.length===0 ? <p>Aucun événement enregistré.</p> : <ol className="space-y-3">{result.events.map(e=><li key={e.id} className="rounded-xl border p-4">
      <p className="font-medium">{e.action==='created'?'Véhicule créé':e.previousStatus&&e.newStatus?labels[e.previousStatus]+' → '+labels[e.newStatus]:e.action}</p>
      <p className="text-sm"><time dateTime={e.createdAt.toISOString()}>{e.createdAt.toISOString()}</time> · UTC</p>
      <p className="break-all text-xs">Identifiant acteur : {e.actorId}</p>
    </li>)}</ol>}
  </section>;
}
