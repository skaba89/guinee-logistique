import Link from 'next/link';
import { redirect } from 'next/navigation';
import { pageSession } from '@/lib/saas-page';
import { canReadLogistics, listVehicles } from '@/lib/saas-logistics';
import Unavailable from '@/components/saas/unavailable';
import VehicleCreateForm from '@/components/saas/vehicle-create-form';
import VehicleStatusForm from '@/components/saas/vehicle-status-form';

export default async function Fleet({ searchParams }: { searchParams: Promise<{ q?: string | string[]; status?: string | string[] }> }) {
  const session = await pageSession();
  if (session.status === 'anonymous') redirect('/saas/login');
  if (session.status === 'unavailable') return <Unavailable />;
  if (!canReadLogistics(session.identity)) return <section role="alert"><h1>Accès refusé</h1><Link href="/saas" prefetch={false}>Retour à mon espace</Link></section>;
  const canManage = session.identity.role === 'admin' || session.identity.role === 'manager';
  const params = await searchParams;
  const q = typeof params.q === 'string' ? params.q.trim().slice(0, 80) : '';
  const status = params.status === 'available' || params.status === 'maintenance' || params.status === 'inactive' ? params.status : undefined;
  let vehicles;
  try { vehicles = await listVehicles(session.identity, {q, status}); } catch { return <Unavailable />; }
  return <section className="space-y-5">
    <Link href="/saas" prefetch={false} className="text-teal-700 underline dark:text-teal-300">Retour à mon espace</Link>
    <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold">Gestion de flotte</h1><Link href="/saas/drivers" prefetch={false} className="rounded-lg border px-4 py-2">Gérer les chauffeurs</Link><Link href="/saas/assignments" prefetch={false} className="rounded-lg border px-4 py-2">Planifier les affectations</Link>{canManage&&<Link href="/saas/fuel" prefetch={false} className="rounded-lg border px-4 py-2">Carburant</Link>}{canManage&&<Link href="/saas/maintenance" prefetch={false} className="rounded-lg border px-4 py-2">Maintenance</Link>}</div>
    <p className="text-sm text-slate-600 dark:text-slate-300">Les 100 premiers résultats correspondant aux filtres de votre organisation. </p>
    {canManage && <VehicleCreateForm />}
    <form method="get" action="/saas/fleet" className="flex flex-wrap items-end gap-3 rounded-xl border p-4">
      <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm">Immatriculation, marque ou modèle
        <input name="q" maxLength={80} defaultValue={q} className="min-w-0 rounded-lg border p-2" />
      </label>
      <label className="flex flex-col gap-1 text-sm">Statut
        <select name="status" defaultValue={status ?? ''} className="rounded-lg border p-2">
          <option value="">Tous</option><option value="available">Disponible</option><option value="maintenance">Maintenance</option><option value="inactive">Inactif</option>
        </select>
      </label>
      <button type="submit" className="rounded-lg bg-teal-700 px-4 py-2 text-white">Filtrer</button>
      <Link href="/saas/fleet" prefetch={false} className="px-2 py-2 text-sm underline">Réinitialiser</Link>
    </form>
    {vehicles.length === 0 ? <p className="rounded-xl border p-5">Aucun véhicule correspondant aux critères.</p> :
      <div className="overflow-x-auto rounded-xl border"><table className="w-full text-left text-sm">
        <thead><tr className="border-b">{['Immatriculation','Pays','Catégorie','Capacité utile','Statut',...(canManage?['Actions']:[])].map(label => <th key={label} scope="col" className="p-3">{label}</th>)}</tr></thead>
        <tbody>{vehicles.map(v => <tr key={v.id} className="border-b last:border-0"><td className="p-3">{v.registration}</td><td className="p-3">{v.registrationCountry}</td><td className="p-3">{v.category}</td><td className="p-3">{v.payloadKg === null ? '—' : v.payloadKg + ' kg'}</td><td className="p-3">{v.status === 'available' ? 'Disponible' : v.status === 'maintenance' ? 'Maintenance' : 'Inactif'}</td>{canManage && <td className="p-3"><VehicleStatusForm key={v.id+':'+v.version} id={v.id} registration={v.registration} status={v.status} version={v.version}/><Link href={'/saas/fleet/'+encodeURIComponent(v.id)+'/history'} prefetch={false} className="mt-2 inline-block text-xs underline">Historique</Link><Link href={'/saas/fleet/'+encodeURIComponent(v.id)+'/devices'} prefetch={false} className="ml-3 text-xs underline">Équipements GPS</Link><Link href={'/saas/fleet/'+encodeURIComponent(v.id)+'/position'} prefetch={false} className="ml-3 text-xs underline">Position GPS</Link></td>}</tr>)}</tbody>
      </table></div>}
  </section>;
}
