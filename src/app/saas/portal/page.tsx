import Link from 'next/link';
import { redirect } from 'next/navigation';
import { pageSession } from '@/lib/saas-page';
import { portalShipments } from '@/lib/saas-logistics';
import PrintSummary from '@/components/saas/print-summary';
import Unavailable from '@/components/saas/unavailable';

const labels:Record<string,string>={draft:'Brouillon',confirmed:'Confirmée',in_transit:'En transit',delivered:'Livrée',cancelled:'Annulée'};
export default async function Portal(){
  const session=await pageSession();
  if(session.status==='anonymous')redirect('/saas/login');
  if(session.status==='unavailable')return <Unavailable/>;
  if(session.identity.role!=='client')return <p role="alert">Accès refusé</p>;
  let shipments;
  try{shipments=await portalShipments(session.identity);}catch{return <Unavailable/>;}
  return <section className="space-y-5">
    <Link href="/saas" prefetch={false} className="underline text-teal-600">Retour à mon espace</Link>
    <h1 className="text-2xl font-bold">Mes expéditions</h1><PrintSummary/>
    <p>{shipments.length} expédition(s) affichée(s), maximum 100. Derniers statuts enregistrés. Actualisez la page pour consulter les mises à jour.</p>
    {shipments.length===0 && <p>Aucune expédition accessible.</p>}
    {shipments.map(shipment=><article key={shipment.trackingNumber} className="rounded border p-4 space-y-3">
      <h2 className="font-semibold break-all">{shipment.trackingNumber}</h2><p className="text-sm">Création : <time dateTime={shipment.createdAt.toISOString()}>{shipment.createdAt.toISOString()}</time></p>
      <p>{shipment.origin} → {shipment.destination} · {labels[shipment.status]??'Statut inconnu'}</p>
      <h3 className="font-semibold">Colis</h3>
      {shipment.parcels.length===0&&<p>Aucun colis enregistré.</p>}
      <ul>{shipment.parcels.map(parcel=><li key={parcel.barcode}>{parcel.barcode} · {parcel.description} · {parcel.weightGrams} g</li>)}</ul>
      <h3 className="font-semibold">Historique</h3>
      {shipment.status==='delivered'&&<p className="rounded border p-3 text-sm">Livraison enregistrée dans le système. Cet historique ne constitue pas un justificatif signé.</p>}
      <ol>{shipment.events.map((event,index)=><li key={index}>{labels[event.status]??'Statut inconnu'} · <time dateTime={event.createdAt.toISOString()}>{event.createdAt.toISOString()}</time></li>)}</ol>
    </article>)}
  </section>;
}
