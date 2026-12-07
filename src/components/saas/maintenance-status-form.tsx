'use client';
import {useRef,useState,type FormEvent} from 'react';
import {useRouter} from 'next/navigation';

export default function MaintenanceStatusForm({id,status,version}:{id:string;status:string;version:number}){
 const router=useRouter(),busy=useRef(false);
 const [pending,setPending]=useState(false),[stale,setStale]=useState(false),[next,setNext]=useState(''),[message,setMessage]=useState(''),[failed,setFailed]=useState(false);
 const options=status==='planned'?[{value:'in_progress',label:'Démarrer'},{value:'cancelled',label:'Annuler'}]:status==='in_progress'?[{value:'completed',label:'Terminer'},{value:'cancelled',label:'Annuler'}]:[];
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(busy.current||stale||!options.some(option=>option.value===next))return;
  if((next==='completed'||next==='cancelled')&&!window.confirm('Confirmer cette transition définitive ?'))return;
  busy.current=true;setPending(true);setFailed(false);setMessage('');
  try{
   const response=await fetch('/api/saas/maintenance/'+encodeURIComponent(id),{method:'PATCH',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({status:next,version})});
   if(response.status===200){setStale(true);setMessage('Statut enregistré.');router.refresh();}
   else if(response.status===409){setStale(true);setFailed(true);setMessage('Intervention modifiée. Actualisez avant de réessayer.');}
   else{setFailed(true);setStale(true);setMessage(response.status===401||response.status===403?'Accès refusé ou session expirée.':'Résultat non confirmé. Actualisez avant de réessayer.');}
  }catch{setStale(true);setFailed(true);setMessage('Erreur réseau. Actualisez avant de réessayer.');}
  finally{busy.current=false;setPending(false);}
 }
 if(!options.length)return <span className="text-xs">État final</span>;
 return <form method="post" onSubmit={submit} className="space-y-2" aria-busy={pending}>
  <label className="sr-only" htmlFor={'maintenance-status-'+id}>Nouveau statut de l’intervention</label>
  <select id={'maintenance-status-'+id} value={next} onChange={event=>setNext(event.target.value)} disabled={pending||stale} className="max-w-full rounded-lg border bg-transparent p-2 text-sm"><option value="">Choisir</option>{options.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select>
  <button type="submit" disabled={!next||pending||stale} className="rounded-lg border px-3 py-2 text-sm disabled:opacity-50">Appliquer</button>
  {message&&<p role={failed?'alert':'status'} className="text-xs">{message}</p>}
  {stale&&<button type="button" onClick={()=>window.location.reload()} className="text-xs underline">Actualiser</button>}
 </form>;
}
