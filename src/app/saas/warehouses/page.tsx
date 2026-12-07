import Link from 'next/link';
import {redirect} from 'next/navigation';
import {pageSession} from '@/lib/saas-page';
import {listWarehouses} from '@/lib/saas-logistics';
import WarehouseCreateForm from '@/components/saas/warehouse-create-form';
import Unavailable from '@/components/saas/unavailable';

export default async function Warehouses(){
 const session=await pageSession();
 if(session.status==='anonymous')redirect('/saas/login');
 if(session.status==='unavailable')return <Unavailable/>;
 if(!['admin','manager'].includes(session.identity.role))return <h1>Accès refusé</h1>;
 let entries;
 try{entries=await listWarehouses(session.identity);}catch{return <Unavailable/>;}
 return <section className="space-y-5">
 <Link href="/saas" prefetch={false} className="underline">Retour au tableau de bord</Link>
 <h1 className="text-2xl font-bold">Gestion des entrepôts</h1>
 <WarehouseCreateForm/>
 <h2 className="text-lg font-semibold">Référentiel des entrepôts</h2>
 <p className="text-sm">Les 100 premiers entrepôts par code. Le stock n’est pas encore géré.</p>
 {entries.length===0?<p>Aucun entrepôt enregistré.</p>:<div className="grid gap-3 sm:grid-cols-2">{entries.map(e=><article key={e.id} className="min-w-0 rounded-xl border p-4 space-y-2"><h3 className="font-semibold break-words">{e.code} · {e.name}</h3><p className="text-sm break-words">{e.country} · {e.address??'Adresse non renseignée'}</p><Link href={'/saas/warehouses/'+encodeURIComponent(e.id)+'/locations'} prefetch={false} className="text-sm underline">Gérer les emplacements</Link></article>)}</div>}
 </section>;
}
