'use client';
import { useState, useRef, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';

type Status = 'available' | 'maintenance' | 'inactive';
export default function VehicleStatusForm({id,registration,status,version}:{id:string;registration:string;status:Status;version:number}) {
  const router=useRouter();
  const busy=useRef(false);
  const [pending,setPending]=useState(false);
  const [stale,setStale]=useState(false);
  const [next,setNext]=useState<Status>(status);
  const [message,setMessage]=useState('');
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(busy.current || stale || next===status) return;
    if(next==='inactive' && !window.confirm('Désactiver ce véhicule sans supprimer son historique ?')) return;
    busy.current=true;setPending(true);setMessage('');
    try {
      const response=await fetch('/api/saas/vehicles/'+encodeURIComponent(id),{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({version,status:next})});
      if(response.ok){setStale(true);setMessage('Statut enregistré.');router.refresh();}
      else if(response.status===409){setStale(true);setMessage('Version modifiée. Actualisez la liste avant de réessayer.');}
      else setMessage(response.status===403||response.status===401?'Accès refusé ou session expirée.':'Modification indisponible.');
    } catch {setMessage('Erreur réseau. Actualisez avant de réessayer.');setStale(true);}
    finally {busy.current=false;setPending(false);}
  }
  return <form onSubmit={submit} aria-busy={pending} className="space-y-2">
    <label className="sr-only" htmlFor={'status-'+id}>Statut de {registration}</label>
    <select id={'status-'+id} value={next} disabled={pending||stale} onChange={e=>setNext(e.target.value as Status)} className="rounded-lg border p-2 text-sm dark:bg-slate-900">
      <option value="available">Disponible</option><option value="maintenance">Maintenance</option><option value="inactive">Inactif</option>
    </select>
    <button type="submit" disabled={pending||stale||next===status} className="ml-1 rounded-lg bg-teal-700 px-3 py-2 text-xs text-white disabled:opacity-50">{pending?'En cours…':'Appliquer'}</button>
    {message && <p role="status" className="text-xs">{message}</p>}
    {stale && <button type="button" onClick={()=>window.location.reload()} className="text-xs underline">Actualiser</button>}
  </form>;
}
