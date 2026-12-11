import Link from 'next/link';
import {redirect} from 'next/navigation';
import {pageSession} from '@/lib/saas-page';
import {operationalFeed} from '@/lib/saas-logistics';
import Unavailable from '@/components/saas/unavailable';
export default async function Activity({searchParams}:{searchParams:Promise<{q?:string|string[]}>}){
  const session=await pageSession();
  if(session.status==='anonymous')redirect('/saas/login');
  if(session.status==='unavailable')return <Unavailable/>;
  let events;
  try{events=await operationalFeed(session.identity);}catch{return <Unavailable/>;}
  const raw=(await searchParams).q;
  const q=typeof raw==='string'?raw.trim().slice(0,100):'';
  const filtered=events.filter(e=>!q||e.reference.toLowerCase().includes(q.toLowerCase())||e.message.toLowerCase().includes(q.toLowerCase()));
  return <section className="space-y-4">
    <Link href="/saas" prefetch={false} className="underline">Retour à mon espace</Link>
    <h1 className="text-2xl font-bold">Activité opérationnelle</h1>
    <div className="rounded-xl border p-4"><p className="text-sm">Événements affichés (50 maximum)</p><p className="text-2xl font-semibold tabular-nums">{events.length}</p></div>
    <p className="text-sm">Derniers événements enregistrés. Actualisez la page pour consulter les nouvelles activités.</p>
    <form method="get" className="flex flex-wrap gap-2"><label>Rechercher dans les événements <input name="q" defaultValue={q} maxLength={100} className="rounded border p-2"/></label><button type="submit" className="rounded border px-3">Filtrer</button></form>
    {filtered.length===0&&<p>Aucun événement correspondant.</p>}
    {filtered.map(event=><article key={event.id} className="rounded border p-3"><h2 className="font-semibold">{event.message}</h2><p className="break-all">{event.reference}</p><p className="text-sm"><time dateTime={event.date.toISOString()}>{event.date.toISOString()}</time></p></article>)}
  </section>;
}
