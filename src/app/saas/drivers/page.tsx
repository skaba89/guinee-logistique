import Link from 'next/link';
import {redirect} from 'next/navigation';
import {pageSession} from '@/lib/saas-page';
import {canReadLogistics,listDrivers} from '@/lib/saas-logistics';
import DriverStatusLabel from '@/components/saas/driver-status-label';
import DriverCreateForm from '@/components/saas/driver-create-form';
import Unavailable from '@/components/saas/unavailable';

export default async function Drivers(){
 const session=await pageSession();
 if(session.status==='anonymous')redirect('/saas/login');
 if(session.status==='unavailable')return <Unavailable/>;
 if(!canReadLogistics(session.identity))return <h1>Accès refusé</h1>;
 let drivers;
 try{drivers=await listDrivers(session.identity);}catch{return <Unavailable/>;}

 return <section className="space-y-5">
  <Link href="/saas/fleet" prefetch={false} className="underline">Retour à la flotte</Link>
  <h1 className="text-2xl font-bold">Gestion des chauffeurs</h1>
  <p className="text-sm text-slate-500">Les 100 premiers chauffeurs de votre organisation, triés par nom.</p>
  {['admin','manager'].includes(session.identity.role)&&<DriverCreateForm/>}
  {drivers.length===0?<p className="rounded-xl border p-5">Aucun chauffeur enregistré.</p>:<div className="overflow-x-auto rounded-xl border"><table className="w-full text-left text-sm"><thead><tr>{['Matricule','Nom complet','Statut'].map(label=><th key={label} scope="col" className="p-3">{label}</th>)}</tr></thead><tbody>{drivers.map(d=><tr key={d.id} className="border-t"><td className="p-3">{d.employeeCode}</td><td className="p-3">{d.displayName}</td><td className="p-3"><DriverStatusLabel status={d.status}/></td></tr>)}</tbody></table></div>}
 </section>;
}
