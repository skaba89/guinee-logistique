import Link from 'next/link';
import {redirect} from 'next/navigation';
import {pageSession} from '@/lib/saas-page';
import {canReadLogistics,listFleetAssignments,listVehicles,listDrivers} from '@/lib/saas-logistics';
import AssignmentCreateForm from '@/components/saas/assignment-create-form';
import Unavailable from '@/components/saas/unavailable';

export default async function Assignments(){
 const session=await pageSession();
 if(session.status==='anonymous')redirect('/saas/login');
 if(session.status==='unavailable')return <Unavailable/>;
 const identity=session.identity;
 if(!canReadLogistics(identity))return <h1>Accès refusé</h1>;
 const canManage=['admin','manager'].includes(identity.role);
 let assignments,vehicles,drivers;
 try{[assignments,vehicles,drivers]=await Promise.all([listFleetAssignments(identity),canManage?listVehicles(identity,{status:'available'}):Promise.resolve([]),canManage?listDrivers(identity):Promise.resolve([])]);}catch{return <Unavailable/>;}
 return <section className="space-y-5">
  <Link href="/saas/fleet" prefetch={false} className="underline">Retour à la flotte</Link>
  <h1 className="text-2xl font-bold">Planification de la flotte</h1>
  <p className="text-sm">Les 100 dernières affectations selon leur date de début. Les sélecteurs affichent au maximum 100 ressources issues des référentiels.</p>
  {canManage&&<AssignmentCreateForm vehicles={vehicles.map(v=>({id:v.id,registration:v.registration}))} drivers={drivers.filter(d=>d.status==='available').map(d=>({id:d.id,displayName:d.displayName,employeeCode:d.employeeCode}))}/>}
  <h2 className="text-lg font-semibold">Affectations enregistrées</h2>
  {assignments.length===0?<p className="rounded-xl border p-4">Aucune affectation enregistrée.</p>:<div className="overflow-x-auto rounded-xl border"><table className="w-full text-left text-sm"><thead><tr>{['Véhicule','Chauffeur','Début UTC','Fin UTC'].map(label=><th key={label} scope="col" className="p-3">{label}</th>)}</tr></thead><tbody>{assignments.map(a=><tr key={a.id} className="border-t"><td className="p-3">{a.vehicle.registration}</td><td className="p-3">{a.driver.employeeCode} · {a.driver.displayName}</td><td className="p-3"><time dateTime={a.startsAt.toISOString()}>{a.startsAt.toISOString().slice(0,16).replace('T',' ')}</time></td><td className="p-3"><time dateTime={a.endsAt.toISOString()}>{a.endsAt.toISOString().slice(0,16).replace('T',' ')}</time></td></tr>)}</tbody></table></div>}
 </section>;
}
