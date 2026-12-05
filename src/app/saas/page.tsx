import Link from 'next/link';
import { redirect } from 'next/navigation';
import { pageSession } from '@/lib/saas-page';
import { hasRole } from '@/lib/saas-auth';
import { canReadLogistics, canManageFinance, listShipments, listMissions } from '@/lib/saas-logistics';
import LogoutButton from '@/components/saas/logout-button';
import Unavailable from '@/components/saas/unavailable';

export default async function SaaSHome() {
  const session = await pageSession();
  if (session.status === 'anonymous') redirect('/saas/login');
  if (session.status === 'unavailable') return <Unavailable />;
  const { identity } = session;
  let overview: { shipments: number; inTransit: number; delivered: number; assigned: number } | null = null;
  if (canReadLogistics(identity)) {
    try {
      const [shipments, missions] = await Promise.all([listShipments(identity), listMissions(identity)]);
      overview = { shipments: shipments.length, inTransit: shipments.filter(s => s.status === 'in_transit').length, delivered: shipments.filter(s => s.status === 'delivered').length, assigned: missions.filter(m => m.status === 'assigned').length };
    } catch { /* Do not substitute invented metrics when the tenant database is unavailable. */ }
  }
  return <section className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <h1 className="text-2xl font-bold">Bienvenue, {identity.displayName}</h1><LogoutButton />
    </div>
    {canReadLogistics(identity) && <section aria-labelledby="overview-title" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <h2 id="overview-title" className="text-xl font-semibold">Control Tower</h2>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Aperçu des 100 dernières expéditions et des 100 dernières missions de votre organisation. Ces compteurs ne sont pas des totaux historiques.</p>
      {overview ? <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          {label:'Expéditions récentes', value:overview.shipments},
          {label:'En transit', value:overview.inTransit},
          {label:'Livrées', value:overview.delivered},
          {label:'Missions affectées', value:overview.assigned},
        ].map(metric => <div key={metric.label} className="min-w-0 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <dt className="text-sm text-slate-600 dark:text-slate-300">{metric.label}</dt>
          <dd className="mt-2 text-3xl font-semibold tabular-nums text-teal-700 dark:text-teal-300">{metric.value}</dd>
        </div>)}
      </dl> : <p role="status" className="mt-4 rounded-lg border p-3 text-sm">Indicateurs temporairement indisponibles. Les autres espaces restent accessibles selon vos droits.</p>}
    </section>}
    <dl className="rounded-xl border p-5 space-y-2">
      <dt className="text-sm text-slate-500">Organisation</dt><dd>{identity.organizationId}</dd>
      <dt className="text-sm text-slate-500">Rôle</dt><dd>{identity.role}</dd>
    </dl>
    {hasRole(identity, ['admin']) && <Link prefetch={false} className="inline-block text-teal-600 underline" href="/saas/members">Membres de l’organisation</Link>}
    {canReadLogistics(identity) && <p><Link prefetch={false} className="text-teal-600 underline" href="/saas/logistics">Clients et expéditions</Link></p>}
    {identity.role==='client' && <p><Link prefetch={false} className="text-teal-600 underline" href="/saas/portal">Mes expéditions</Link></p>}
    {identity.role==='ramasseur' && <p><Link prefetch={false} className="text-teal-600 underline" href="/saas/missions">Mes missions</Link></p>}
    <p><Link prefetch={false} className="text-teal-600 underline" href="/saas/activity">Activité opérationnelle</Link></p>
    {canManageFinance(identity)&&<p><Link prefetch={false} className="text-teal-600 underline" href="/saas/billing">Gestion commerciale</Link></p>}
    {canManageFinance(identity)&&<p><Link prefetch={false} className="text-teal-600 underline" href="/saas/commercial">Paramètres commerciaux</Link></p>}
    <p className="text-sm text-slate-500">Les autres modules seront disponibles après leur migration vers les données réelles.</p>
  </section>;
}
