import Link from 'next/link';
import { redirect } from 'next/navigation';
import { pageSession } from '@/lib/saas-page';
import { hasRole } from '@/lib/saas-auth';
import { canReadLogistics, canManageFinance, operationalOverview, fleetOverview } from '@/lib/saas-logistics';
import LogoutButton from '@/components/saas/logout-button';
import Unavailable from '@/components/saas/unavailable';
import ControlTowerMap from '@/components/saas/control-tower-map';

export default async function SaaSHome() {
  const session = await pageSession();
  if (session.status === 'anonymous') redirect('/saas/login');
  if (session.status === 'unavailable') return <Unavailable />;
  const { identity } = session;
  let overview: Awaited<ReturnType<typeof operationalOverview>> | null = null;
  let fleet: Awaited<ReturnType<typeof fleetOverview>> | null = null;
  if (canReadLogistics(identity)) {
    try {
      overview = await operationalOverview(identity);
    } catch { /* Do not substitute invented metrics when the tenant database is unavailable. */ }
    try { fleet = await fleetOverview(identity); } catch { /* Explicit unavailable state below. */ }
  }
  return <section className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <h1 className="text-2xl font-bold">Bienvenue, {identity.displayName}</h1><LogoutButton />
    </div>
    {canReadLogistics(identity) && <section aria-labelledby="overview-title" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <h2 id="overview-title" className="text-xl font-semibold">Control Tower</h2>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Totaux des expéditions et missions enregistrées dans votre organisation, tous historiques confondus.</p>
      {overview ? <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          {label:'Expéditions enregistrées', value:overview.shipments},
          {label:'En transit', value:overview.inTransit},
          {label:'Livrées', value:overview.delivered},
          {label:'Missions affectées', value:overview.assigned},
        ].map(metric => <div key={metric.label} className="min-w-0 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <dt className="text-sm text-slate-600 dark:text-slate-300">{metric.label}</dt>
          <dd className="mt-2 text-3xl font-semibold tabular-nums text-teal-700 dark:text-teal-300">{metric.value}</dd>
        </div>)}
      </dl> : <p role="status" className="mt-4 rounded-lg border p-3 text-sm">Indicateurs temporairement indisponibles. Les autres espaces restent accessibles selon vos droits.</p>}
    </section>}
    {canReadLogistics(identity) && <section aria-labelledby="fleet-kpis-title" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 id="fleet-kpis-title" className="text-xl font-semibold">Disponibilité de la flotte</h2><Link href="/saas/fleet" prefetch={false} className="text-sm text-teal-700 underline dark:text-teal-300">Ouvrir la flotte</Link></div>
      {fleet ? <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[{label:'Véhicules enregistrés',value:fleet.total},{label:'Disponibles',value:fleet.available},{label:'Maintenance',value:fleet.maintenance},{label:'Inactifs',value:fleet.inactive}].map(m=><div key={m.label} className="min-w-0 rounded-xl bg-slate-50 p-4 dark:bg-slate-800"><dt className="text-sm">{m.label}</dt><dd className="mt-2 text-2xl font-semibold tabular-nums">{m.value}</dd></div>)}
      </dl> : <p role="status" className="mt-3 text-sm">Indicateurs flotte temporairement indisponibles.</p>}
      <p className="mt-3 text-xs text-slate-500">Statuts enregistrés, sans mesure GPS de disponibilité réelle.</p>
    </section>}
    {canReadLogistics(identity) && <ControlTowerMap />}
    <dl className="rounded-xl border p-5 space-y-2">
      <dt className="text-sm text-slate-500">Organisation</dt><dd>{identity.organizationId}</dd>
      <dt className="text-sm text-slate-500">Rôle</dt><dd>{identity.role}</dd>
    </dl>
    {hasRole(identity, ['admin']) && <Link prefetch={false} className="inline-block text-teal-600 underline" href="/saas/members">Membres de l’organisation</Link>}
    {canReadLogistics(identity) && <p><Link prefetch={false} className="text-teal-600 underline" href="/saas/logistics">Clients et expéditions</Link></p>}
    {canReadLogistics(identity) && <p><Link prefetch={false} className="text-teal-600 underline" href="/saas/fleet">Gestion de flotte</Link></p>}
    {identity.role==='client' && <p><Link prefetch={false} className="text-teal-600 underline" href="/saas/portal">Mes expéditions</Link></p>}
    {identity.role==='ramasseur' && <p><Link prefetch={false} className="text-teal-600 underline" href="/saas/missions">Mes missions</Link></p>}
    <p><Link prefetch={false} className="text-teal-600 underline" href="/saas/activity">Activité opérationnelle</Link></p>
    {canManageFinance(identity)&&<p><Link prefetch={false} className="text-teal-600 underline" href="/saas/billing">Gestion commerciale</Link></p>}
    {canManageFinance(identity)&&<p><Link prefetch={false} className="text-teal-600 underline" href="/saas/commercial">Paramètres commerciaux</Link></p>}
    <p className="text-sm text-slate-500">Les autres modules seront disponibles après leur migration vers les données réelles.</p>
  </section>;
}
