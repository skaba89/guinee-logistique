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
    ...(identity.role === 'client' ? [{ href: '/saas/portal', label: 'Mes expéditions' }] : []),
    ...(identity.role === 'ramasseur' ? [{ href: '/saas/missions', label: 'Mes missions' }] : []),
    { href: '/saas/activity', label: 'Activité' },
    ...(canManageFinance(identity) ? [{ href: '/saas/billing', label: 'Facturation' }, { href: '/saas/commercial', label: 'Paramètres commerciaux' }] : []),
    ...(hasRole(identity, ['admin']) ? [{ href: '/saas/members', label: 'Membres' }] : []),
  ] : [];
  return <main className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-white p-6 sm:p-10">
    <div className="mx-auto max-w-4xl">
      <header className="mb-8 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <p className="text-xl font-bold tracking-tight text-teal-700 dark:text-teal-300">LogistiQ 360 Africa</p>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Guinée Logistique · DSIG Consulting</p>
        {identity && <nav aria-label="Navigation professionnelle" className="mt-4 flex flex-wrap gap-2 border-t border-slate-200 pt-4 dark:border-slate-700">
          {links.map(link => <Link key={link.href} href={link.href} prefetch={false} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 dark:border-slate-700 dark:hover:bg-slate-800">{link.label}</Link>)}
        </nav>}
      </header>
      {children}
    </div>
  </main>;
}
