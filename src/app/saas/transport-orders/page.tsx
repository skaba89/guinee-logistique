import Link from 'next/link';
import {redirect} from 'next/navigation';
import {pageSession} from '@/lib/saas-page';
import {listTransportOrders,listCustomers} from '@/lib/saas-logistics';
import TransportOrderForm from '@/components/saas/transport-order-form';
import TransportActions from '@/components/saas/transport-actions';
import Unavailable from '@/components/saas/unavailable';

const labels:Record<string,string>={draft:'Brouillon',confirmed:'Confirmé',planned:'Planifié',in_progress:'En cours',delivered:'Livré',cancelled:'Annulé'};
export default async function TransportOrders(){
 const session=await pageSession();
 if(session.status==='anonymous')redirect('/saas/login');
 if(session.status==='unavailable')return <Unavailable/>;
 if(!['admin','manager'].includes(session.identity.role))return <h1>Accès refusé</h1>;
 let orders,customers;
 try{[orders,customers]=await Promise.all([listTransportOrders(session.identity),listCustomers(session.identity)]);}catch{return <Unavailable/>;}
 return <section className="space-y-5">
 <Link href="/saas" prefetch={false} className="underline">Retour au tableau de bord</Link>
 <h1 className="text-2xl font-bold">Ordres de transport</h1>
 <TransportOrderForm customers={customers.map(c=>({id:c.id,name:c.name}))}/>
 <h2 className="text-lg font-semibold">Registre des ordres</h2>
 <p className="text-sm">Les 100 premiers ordres par début de collecte. Confirmation et annulation disponibles. Le dispatch reste à qualifier.</p>
 {orders.length===0?<p>Aucun ordre enregistré.</p>:<div className="overflow-x-auto rounded-xl border"><table className="w-full text-left text-sm"><thead><tr>{['Client','Origine','Destination','Collecte UTC','Livraison limite UTC','Poids','Statut','Actions'].map(h=><th key={h} scope="col" className="p-3">{h}</th>)}</tr></thead><tbody>{orders.map(o=><tr key={o.id} className="border-t"><td className="p-3">{o.customer.name}</td><td className="p-3">{o.origin}</td><td className="p-3">{o.destination}</td><td className="p-3">{o.pickupFrom.toISOString()}</td><td className="p-3">{o.deliveryUntil.toISOString()}</td><td className="p-3">{o.weightKg===null?'—':o.weightKg+' kg'}</td><td className="p-3">{labels[o.status]??'Inconnu'}</td><td className="p-3"><TransportActions id={o.id} version={o.version} status={o.status}/></td></tr>)}</tbody></table></div>}
 </section>;
}
