'use client';

import { useRef, useState, type FormEvent } from 'react';

const fieldClass = 'w-full min-w-0 rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 dark:border-slate-600 dark:bg-slate-950 dark:text-white';

export default function LoginForm() {
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    busy.current = true;
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError('');
    try {
      const response = await fetch('/api/saas/auth/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: String(form.get('email')).trim(), password: form.get('password'), organizationId: String(form.get('organizationId')).trim() }),
      });
      if (response.ok) { window.location.replace('/saas'); return; }
      setError(response.status === 429 ? 'Trop de tentatives. Réessayez dans 15 minutes.' : response.status === 401 ? 'Identifiants ou organisation incorrects.' : [400,413,415].includes(response.status) ? 'Vérifiez les informations saisies.' : 'Connexion indisponible. Réessayez plus tard.');
    } catch {
      setError('Connexion indisponible. Vérifiez votre réseau.');
    } finally { busy.current = false; setPending(false); }
  }

  return <section aria-labelledby="login-title" className="grid overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900 md:grid-cols-2">
    <div className="relative flex min-w-0 flex-col justify-between overflow-hidden bg-slate-950 p-7 text-white sm:p-10">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-linear-to-br from-teal-900/70 via-transparent to-indigo-900/50" />
      <div className="relative">
        <p className="text-xs font-semibold tracking-widest text-teal-200">DSIG CONSULTING</p>
        <p className="mt-4 text-2xl font-bold tracking-tight">LogistiQ 360 Africa</p>
        <p className="mt-8 text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">Vos opérations logistiques, une seule plateforme.</p>
        <p className="mt-4 text-sm leading-relaxed text-slate-300">Pilotez vos expéditions, vos missions et vos relations clients dans un espace professionnel.</p>
      </div>
      <svg aria-hidden="true" viewBox="0 0 320 112" className="relative my-6 hidden w-full text-teal-300 md:block" fill="none">
        <path d="M12 86H308M12 56H308M12 26H308" stroke="currentColor" opacity=".14" />
        <path d="M24 86L92 36L160 65L238 22L296 47" stroke="currentColor" strokeWidth="2" strokeDasharray="6 5" />
        {[ [24,86], [92,36], [160,65], [238,22], [296,47] ].map(([x,y]) => <circle key={x} cx={x} cy={y} r="5" fill="#5eead4" stroke="#0f172a" strokeWidth="2" />)}
      </svg>
      <div className="relative mt-6 border-t border-white/20 pt-4 text-xs leading-relaxed text-slate-300">Guinée Logistique · Une solution DSIG Consulting</div>
    </div>
    <div className="min-w-0 p-6 sm:p-10">
      <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-teal-700 dark:text-teal-300">Espace professionnel</p>
      <h1 id="login-title" className="mb-2 text-3xl font-bold tracking-tight">Connexion</h1>
      <p className="mb-7 text-sm leading-relaxed text-slate-600 dark:text-slate-300">Utilisez les identifiants transmis par votre organisation.</p>
      <form onSubmit={submit} className="space-y-5" method="post" action="/api/saas/auth/login" aria-busy={pending}>
        <label className="block space-y-2 text-sm font-medium"><span>Identifiant de l’organisation</span><input className={fieldClass} name="organizationId" required maxLength={128} autoCapitalize="none" spellCheck={false} /></label>
        <label className="block space-y-2 text-sm font-medium"><span>Adresse e-mail</span><input className={fieldClass} name="email" type="email" autoComplete="username" required maxLength={254} autoCapitalize="none" /></label>
        <div className="space-y-2">
          <label htmlFor="login-password" className="block text-sm font-medium">Mot de passe</label>
          <div className="relative">
            <input id="login-password" className={fieldClass + ' pr-24'} name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required maxLength={128} />
            <button type="button" aria-controls="login-password" aria-pressed={showPassword} className="absolute inset-y-0 right-2 rounded-lg px-2 text-sm font-medium text-teal-800 focus-visible:outline-2 dark:text-teal-300" onClick={() => setShowPassword(value => !value)}>{showPassword ? 'Masquer' : 'Afficher'}</button>
          </div>
        </div>
        {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">{error}</p>}
        <button type="submit" disabled={pending} className="min-h-12 w-full rounded-xl bg-teal-700 px-4 py-3 font-semibold text-white hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-not-allowed disabled:opacity-60">{pending ? 'Connexion…' : 'Se connecter'}</button>
        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">Besoin d’aide ? Contactez l’administrateur de votre organisation.</p>
      </form>
    </div>
  </section>;
}
