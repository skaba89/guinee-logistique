'use client';

import { useState } from 'react';

// Public geographic overview only: no tenant identifiers, shipment data or vehicle
// coordinates are sent to the map provider. Explicit opt-in before external loading.
const regions = [
  {id:'gn',label:'Guinée entière',bbox:'-15.3,7.0,-7.3,12.8',view:'7/10.0/-11.0'},
  {id:'ck',label:'Conakry et littoral',bbox:'-14.0,9.3,-12.7,10.1',view:'10/9.6/-13.5'},
  {id:'bk',label:'Boké et Kamsar',bbox:'-14.9,10.2,-13.7,11.3',view:'10/10.7/-14.3'},
  {id:'fg',label:'Fouta-Djalon',bbox:'-13.2,9.8,-11.2,12.0',view:'8/10.9/-12.2'},
  {id:'hg',label:'Haute Guinée',bbox:'-11.0,9.5,-8.0,12.1',view:'8/10.8/-9.5'},
  {id:'gf',label:'Guinée forestière',bbox:'-10.7,7.1,-7.6,9.3',view:'8/8.2/-9.2'},
] as const;

export default function ControlTowerMap() {
  const [enabled, setEnabled] = useState(false);
  const [regionId,setRegionId] = useState<string>('gn');
  const region = regions.find(r=>r.id===regionId) ?? regions[0];
  const mapUrl = 'https://www.openstreetmap.org/export/embed.html?bbox='+encodeURIComponent(region.bbox)+'&layer=mapnik';
  const externalUrl = 'https://www.openstreetmap.org/#map='+region.view;
  return <section aria-labelledby="geography-title" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
    <div className="flex flex-wrap items-center justify-between gap-3 p-5">
      <div><h2 id="geography-title" className="text-xl font-semibold">Carte opérationnelle</h2>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Guinée · Fond géographique interactif · Suivi GPS non connecté</p></div>
      <span className="rounded-full border border-teal-200 px-3 py-1 text-xs font-medium text-teal-800 dark:border-teal-800 dark:text-teal-200">Vue géographique</span>
    </div>
    <div className="flex flex-wrap items-center gap-3 border-t px-5 py-3 dark:border-slate-700">
      <label className="flex flex-wrap items-center gap-2 text-sm">Zone géographique
        <select value={regionId} onChange={event=>setRegionId(event.target.value)} className="rounded-lg border border-slate-300 bg-transparent p-2 dark:border-slate-600">
          {regions.map(r=><option key={r.id} value={r.id}>{r.label}</option>)}
        </select>
      </label>
      <span className="text-xs text-slate-500">Préréglages géographiques publics, sans données GPS.</span>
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
