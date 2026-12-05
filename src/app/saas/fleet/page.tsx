import Link from 'next/link';
import { redirect } from 'next/navigation';
import { pageSession } from '@/lib/saas-page';
import { canReadLogistics, listVehicles } from '@/lib/saas-logistics';
import Unavailable from '@/components/saas/unavailable';

export default async function Fleet() {
  const session = await pageSession();
  if (session.status === 'anonymous') redirect('/saas/login');
  if (session.status === 'unavailable') return <Unavailable />;
  if (!canReadLogistics(session.identity)) return <section role="alert"><h1>Accès refusé</h1><Link href="/saas" prefetch={false}>Retour à mon espace</Link></section>;
  let vehicles;
  try { vehicles = await listVehicles(session.identity); } catch { return <Unavailable />; }
  return <section className="space-y-5">
    <Link href="/saas" prefetch={false} className="text-teal-700 underline dark:text-teal-300">Retour à mon espace</Link>
    <h1 className="text-2xl font-bold">Gestion de flotte</h1>
    <p className="text-sm text-slate-600 dark:text-slate-300">Les 100 derniers véhicules enregistrés de votre organisation. Consultation uniquement.</p>
    {vehicles.length === 0 ? <p className="rounded-xl border p-5">Aucun véhicule enregistré.</p> :
      <div className="overflow-x-auto rounded-xl border"><table className="w-full text-left text-sm">
        <thead><tr className="border-b">{['Immatriculation','Pays','Catégorie','Capacité utile','Statut'].map(label => <th key={label} scope="col" className="p-3">{label}</th>)}</tr></thead>
        <tbody>{vehicles.map(v => <tr key={v.id} className="border-b last:border-0"><td className="p-3">{v.registration}</td><td className="p-3">{v.registrationCountry}</td><td className="p-3">{v.category}</td><td className="p-3">{v.payloadKg === null ? '—' : v.payloadKg + ' kg'}</td><td className="p-3">{v.status === 'available' ? 'Disponible' : v.status === 'maintenance' ? 'Maintenance' : 'Inactif'}</td></tr>)}</tbody>
      </table></div>}
  </section>;
}
