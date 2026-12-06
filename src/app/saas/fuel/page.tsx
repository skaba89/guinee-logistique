import Link from 'next/link';
import {redirect} from 'next/navigation';
import {pageSession} from '@/lib/saas-page';
import {listFuelEntries,listVehicles} from '@/lib/saas-logistics';
import FuelCreateForm from '@/components/saas/fuel-create-form';
import Unavailable from '@/components/saas/unavailable';

export default async function Fuel(){
 const session=await pageSession();
 if(session.status==='anonymous')redirect('/saas/login');
 if(session.status==='unavailable')return <Unavailable/>;
 if(!['admin','manager'].includes(session.identity.role))return <h1>Accès refusé</h1>;
 let entries,vehicles;
 try{[entries,vehicles]=await Promise.all([listFuelEntries(session.identity),listVehicles(session.identity)]);}catch{return <Unavailable/>;}
 return <section className="space-y-5">
  <Link href="/saas/fleet" prefetch={false} className="underline">Retour à la flotte</Link>
  <h1 className="text-2xl font-bold">Gestion du carburant</h1>
  <FuelCreateForm vehicles={vehicles.map(v=>({id:v.id,registration:v.registration}))}/>
  <h2 className="text-lg font-semibold">Dépenses enregistrées</h2>
  <p className="text-sm">Les 100 dernières dépenses. Aucun cumul entre devises différentes.</p>
  {entries.length===0?<p>Aucune dépense enregistrée.</p>:<div className="overflow-x-auto rounded-xl border"><table className="w-full text-left text-sm"><thead><tr>{['Véhicule','Volume (L)','Montant','Kilométrage','Date UTC'].map(x=><th key={x} scope="col" className="p-3">{x}</th>)}</tr></thead><tbody>{entries.map(e=><tr key={e.id} className="border-t"><td className="p-3">{e.vehicle.registration}</td><td className="p-3">{(e.volumeMl/1000).toFixed(3)}</td><td className="p-3">{(e.currency==='USD'||e.currency==='EUR'?(e.amountMinor/100).toFixed(2):String(e.amountMinor))+' '+e.currency}</td><td className="p-3">{e.odometerKm} km</td><td className="p-3">{e.recordedAt.toISOString()}</td></tr>)}</tbody></table></div>}
 </section>;
}
