'use client';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';

export default function VehicleCreateForm() {
  const router = useRouter();
  const [pending,setPending] = useState(false);
  const [message,setMessage] = useState('');
  const [failed,setFailed] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const value = (key:string) => String(data.get(key) ?? '').trim();
    setPending(true); setMessage(''); setFailed(false);
    try {
      const response = await fetch('/api/saas/vehicles', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({
        registrationCountry:value('registrationCountry'), registration:value('registration'), category:value('category'),
        ...(value('make') ? {make:value('make')} : {}), ...(value('model') ? {model:value('model')} : {}),
        ...(value('payloadKg') ? {payloadKg:Number(value('payloadKg'))} : {}),
      })});
      if (response.status !== 201) {
        setFailed(true);
        setMessage(response.status===409?'Immatriculation déjà enregistrée.':response.status===400?'Vérifiez les données saisies.':response.status===401||response.status===403?'Accès refusé ou session expirée.':'Création indisponible. Réessayez.');
        return;
      }
      form.reset(); setMessage('Véhicule enregistré.'); router.refresh();
    } catch { setFailed(true); setMessage('Connexion indisponible. Vérifiez le réseau.'); }
    finally { setPending(false); }
  }
  const inputClass='w-full rounded-lg border border-slate-300 bg-transparent p-2.5 text-sm dark:border-slate-600';
  return <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
    <h2 className="text-lg font-semibold">Enregistrer un véhicule</h2>
    <p className="mt-1 text-sm text-slate-500">Création dans votre organisation avec journal d’audit.</p>
    <form method="post" action="/api/saas/vehicles" onSubmit={submit} className="mt-4 space-y-4" aria-busy={pending}>
      <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm">Immatriculation<input name="registration" required maxLength={32} placeholder="RC 1234 AB" className={inputClass}/></label>
        <label className="space-y-1 text-sm">Pays (code à deux lettres)<input name="registrationCountry" required minLength={2} maxLength={2} pattern="[A-Za-z]{2}" defaultValue="GN" className={inputClass}/></label>
        <label className="space-y-1 text-sm">Catégorie<select name="category" required className={inputClass}><option value="truck">Camion</option><option value="van">Utilitaire</option><option value="trailer">Remorque</option><option value="other">Autre</option></select></label>
        <label className="space-y-1 text-sm">Capacité utile (kg)<input name="payloadKg" type="number" min={1} max={2147483647} step={1} className={inputClass}/></label>
        <label className="space-y-1 text-sm">Marque<input name="make" maxLength={80} className={inputClass}/></label>
        <label className="space-y-1 text-sm">Modèle<input name="model" maxLength={80} className={inputClass}/></label>
      </fieldset>
      <button disabled={pending} type="submit" className="rounded-lg bg-teal-700 px-5 py-3 text-sm font-medium text-white disabled:opacity-50">{pending?'Enregistrement…':'Enregistrer le véhicule'}</button>
      {message && <p role={failed?'alert':'status'} className="text-sm">{message}</p>}
    </form>
  </section>;
}
