'use client';

import { useState } from 'react';

// Public geographic overview only: no tenant identifiers, shipment data or vehicle
// coordinates are sent to the map provider. Explicit opt-in before external loading.
const mapUrl = 'https://www.openstreetmap.org/export/embed.html?bbox=-15.3%2C7.0%2C-7.3%2C12.8&layer=mapnik';
const externalUrl = 'https://www.openstreetmap.org/#map=7/10.0/-11.0';

export default function ControlTowerMap() {
  const [enabled, setEnabled] = useState(false);
  return <section aria-labelledby="geography-title" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
    <div className="flex flex-wrap items-center justify-between gap-3 p-5">
      <div><h2 id="geography-title" className="text-xl font-semibold">Carte opérationnelle</h2>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Guinée · Fond géographique interactif · Suivi GPS non connecté</p></div>
      <span className="rounded-full border border-teal-200 px-3 py-1 text-xs font-medium text-teal-800 dark:border-teal-800 dark:text-teal-200">Vue géographique</span>
    </div>
    {enabled ? <iframe title="Carte interactive OpenStreetMap de la Guinée" src={mapUrl} referrerPolicy="no-referrer" loading="lazy" className="h-[400px] w-full border-0 sm:h-[480px]" /> :
      <div className="flex min-h-64 flex-col items-center justify-center gap-3 bg-slate-100 p-6 text-center dark:bg-slate-800">
        <p className="max-w-md text-sm">Chargez la carte publique pour explorer le réseau routier. Le fournisseur reçoit les informations réseau habituelles de votre navigateur, mais aucune donnée métier de votre organisation.</p>
        <button type="button" onClick={()=>setEnabled(true)} className="rounded-lg bg-teal-700 px-5 py-3 font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2">Afficher la carte interactive</button>
      </div>}
    <div className="flex flex-wrap items-center justify-between gap-2 border-t p-3 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300">
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>
      {enabled && <button type="button" onClick={()=>setEnabled(false)} className="underline">Masquer la carte</button>}
      <a href={externalUrl} target="_blank" rel="noopener noreferrer" className="underline">Ouvrir en plein écran</a>
    </div>
  </section>;
}
