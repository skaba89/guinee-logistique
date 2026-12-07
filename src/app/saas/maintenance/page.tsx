import Link from 'next/link';
import {redirect} from 'next/navigation';
import {pageSession} from '@/lib/saas-page';
import {listMaintenanceRequests,listVehicles} from '@/lib/saas-logistics';
import MaintenanceStatusForm from '@/components/saas/maintenance-status-form';
import MaintenanceCreateForm from '@/components/saas/maintenance-create-form';
import Unavailable from '@/components/saas/unavailable';

const categories:Record<string,string>={preventive:'Préventive',corrective:'Corrective',inspection:'Inspection'};
const statuses:Record<string,string>={planned:'Planifiée',in_progress:'En cours',completed:'Terminée',cancelled:'Annulée'};

export default async function Maintenance(){
 const session=await pageSession();
 if(session.status==='anonymous')redirect('/saas/login');
 if(session.status==='unavailable')return <Unavailable/>;
 if(!['admin','manager'].includes(session.identity.role))return <h1>Accès refusé</h1>;
 let entries,vehicles;
 try{[entries,vehicles]=await Promise.all([listMaintenanceRequests(session.identity),listVehicles(session.identity)]);}catch{return <Unavailable/>;}
 return <section className="space-y-5">
  <Link href="/saas/fleet" prefetch={false} className="underline">Retour à la flotte</Link>
  <h1 className="text-2xl font-bold">Maintenance de flotte</h1>
  <MaintenanceCreateForm vehicles={vehicles.map(v=>({id:v.id,registration:v.registration}))}/>
  <h2 className="text-lg font-semibold">Interventions enregistrées</h2>
  <p className="text-sm">Les 100 premières interventions par date planifiée. Les transitions définitives nécessitent une confirmation.</p>
  {entries.length===0?<p>Aucune intervention enregistrée.</p>:<div className="overflow-x-auto rounded-xl border"><table className="w-full text-left text-sm"><thead><tr>{['Véhicule','Catégorie','Description','Date UTC','Kilométrage cible','Statut','Actions'].map(x=><th key={x} scope="col" className="p-3">{x}</th>)}</tr></thead><tbody>{entries.map(e=><tr key={e.id} className="border-t"><td className="p-3">{e.vehicle.registration}</td><td className="p-3">{categories[e.category]??'Inconnue'}</td><td className="p-3 break-words">{e.summary}</td><td className="p-3"><time dateTime={e.scheduledAt.toISOString()}>{e.scheduledAt.toISOString().slice(0,16).replace('T',' ')}</time></td><td className="p-3">{e.dueOdometerKm===null?'—':e.dueOdometerKm+' km'}</td><td className="p-3">{statuses[e.status]??'Inconnu'}</td><td className="p-3"><MaintenanceStatusForm key={e.id+':'+e.version} id={e.id} status={e.status} version={e.version}/><Link href={'/saas/maintenance/'+encodeURIComponent(e.id)+'/history'} prefetch={false} className="mt-2 inline-block text-xs underline">Journal</Link></td></tr>)}</tbody></table></div>}
 </section>;
}
