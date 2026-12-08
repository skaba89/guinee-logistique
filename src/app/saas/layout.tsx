import Link from 'next/link';
import { notFound } from 'next/navigation';
import { saasRequested } from '@/lib/saas-auth-http';
import { pageSession } from '@/lib/saas-page';
import { hasRole } from '@/lib/saas-auth';
import { canReadLogistics, canManageFinance } from '@/lib/saas-logistics';

export const dynamic = 'force-dynamic';

export default async function SaaSLayout({ children }: { children: React.ReactNode }) {
  if (!saasRequested()) notFound();
  const session = await pageSession();
  const identity = session.status === 'authenticated' ? session.identity : null;
  const links = identity ? [
    { href: '/saas', label: 'Accueil' },
    ...(canReadLogistics(identity) ? [{ href: '/saas/logistics', label: 'Expéditions' }, { href: '/saas/fleet', label: 'Flotte' }] : []),
    ...(canManageFinance(identity) ? [{ href: '/saas/transport-orders', label: 'Ordres de transport' }, { href: '/saas/warehouses', label: 'Entrepôts' }] : []),
    ...(identity.role === 'client' ? [{ href: '/saas/portal', label: 'Mes expéditions' }] : []),
    ...(identity.role === 'ramasseur' ? [{ href: '/saas/missions', label: 'Mes missions' }] : []),
    { href: '/saas/activity', label: 'Activité' },
    ...(canManageFinance(identity) ? [{ href: '/saas/billing', label: 'Facturation' }, { href: '/saas/commercial', label: 'Paramètres commerciaux' }] : []),
    ...(hasRole(identity, ['admin']) ? [{ href: '/saas/members', label: 'Membres' }] : []),
  ] : [];
  return <main className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-white">
    <div className={identity ? 'mx-auto grid min-h-screen max-w-[1800px] lg:grid-cols-[248px_minmax(0,1fr)]' : 'mx-auto max-w-4xl p-4 sm:p-10'}>
      <header className={identity ? 'bg-slate-950 p-4 text-white lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto lg:p-5' : 'mb-8 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900'}>
        <p className={identity ? 'text-xl font-bold tracking-tight text-teal-300' : 'text-xl font-bold tracking-tight text-teal-700 dark:text-teal-300'}>LogistiQ 360 Africa</p>
        <p className={identity ? 'mt-1 text-xs text-slate-400' : 'mt-1 text-sm text-slate-600 dark:text-slate-300'}>Guinée Logistique · DSIG Consulting</p>
        {identity && <nav aria-label="Navigation professionnelle" className="mt-4 flex flex-wrap gap-2 border-t border-slate-700 pt-4 lg:flex-col">
          {links.map(link => <Link key={link.href} href={link.href} prefetch={false} className="rounded-lg border border-slate-700 px-3 py-2.5 text-sm font-medium text-slate-100 hover:border-teal-500 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300">{link.label}</Link>)}
        </nav>}
      </header>
      <div className={identity ? 'min-w-0 p-4 sm:p-6 lg:p-8' : 'min-w-0'}>
        {identity && <div className="mb-6 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4 dark:border-slate-800">
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">Espace opérationnel</p>
          <p className="text-sm text-slate-600 dark:text-slate-300">{identity.displayName}</p>
        </div>}
        {children}
      </div>
    </div>
  </main>;
}
