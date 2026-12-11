export default function Unavailable() {
  return <section role="alert" aria-labelledby="unavailable-title" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-900">
    <h1 id="unavailable-title" className="text-xl font-semibold tracking-tight">Service temporairement indisponible</h1>
    <p className="mt-2">Veuillez réessayer ultérieurement ou contacter votre administrateur.</p>
  </section>;
}
