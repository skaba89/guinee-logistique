import Link from 'next/link';
import {redirect,notFound} from 'next/navigation';
import {pageSession} from '@/lib/saas-page';
import {listWarehouseLocations,LogisticsError} from '@/lib/saas-logistics';
import WarehouseCreateForm from '@/components/saas/warehouse-create-form';
import StockMovementForm from '@/components/saas/stock-movement-form';
import Unavailable from '@/components/saas/unavailable';

const labels:Record<string,string>={receiving:'Réception',storage:'Stockage',picking:'Préparation',dispatch:'Expédition',quarantine:'Quarantaine'};
export default async function Locations({params}:{params:Promise<{id:string}>}){
 const session=await pageSession();
 if(session.status==='anonymous')redirect('/saas/login');
 if(session.status==='unavailable')return <Unavailable/>;
 if(!['admin','manager'].includes(session.identity.role))return <h1>Accès refusé</h1>;
 const {id}=await params;
 let entries;
 try{entries=await listWarehouseLocations(session.identity,id);}catch(error){
  if(error instanceof LogisticsError&&error.status===404)notFound();
  if(error instanceof LogisticsError&&error.status===403)return <h1>Accès refusé</h1>;
  return <Unavailable/>;
 }
 return <section className="space-y-5">
 <Link href="/saas/warehouses" prefetch={false} className="underline">Retour aux entrepôts</Link>
 <h1 className="text-2xl font-bold">Emplacements de l’entrepôt</h1>
 <WarehouseCreateForm warehouseId={id}/>
 {process.env.SAAS_STOCK_WRITES_ENABLED==='true'&&entries.length>0&&<StockMovementForm locations={entries.map(e=>({id:e.id,code:e.code,name:e.name}))}/> }
 <h2 className="text-lg font-semibold">Référentiel des emplacements</h2>
 <p className="text-sm">Les 100 premiers emplacements par code. Aucune quantité de stock n’est affichée.</p>
 {entries.length===0?<p>Aucun emplacement enregistré.</p>:<div className="grid gap-3 sm:grid-cols-2">{entries.map(e=><article key={e.id} className="min-w-0 rounded-xl border p-4"><h3 className="font-semibold break-words">{e.code} · {e.name}</h3><p className="text-sm">{labels[e.kind]??'Inconnu'}</p></article>)}</div>}
 </section>;
}
