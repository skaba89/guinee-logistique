'use client';
import {useRef,useState,type FormEvent} from 'react';
import {useRouter} from 'next/navigation';

export default function AssignmentCreateForm({vehicles,drivers}:{vehicles:{id:string;registration:string}[];drivers:{id:string;displayName:string;employeeCode:string}[]}){
 const router=useRouter(),busy=useRef(false);
 const [pending,setPending]=useState(false),[message,setMessage]=useState(''),[failed,setFailed]=useState(false);
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(busy.current)return;
  const form=event.currentTarget,data=new FormData(form);
  setMessage('');setFailed(false);
  // Guinea uses UTC year round. Explicit UTC labels prevent browser timezone shifts.
  const start=new Date(String(data.get('startsAt'))+'Z'),end=new Date(String(data.get('endsAt'))+'Z');
  if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||end<=start||end.getTime()-start.getTime()>30*86400000){setFailed(true);setMessage('Période invalide : durée positive, 30 jours maximum.');return;}
  busy.current=true;setPending(true);
  try{
   const response=await fetch('/api/saas/assignments',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({vehicleId:data.get('vehicleId'),driverId:data.get('driverId'),startsAt:start.toISOString(),endsAt:end.toISOString()})});
   if(response.status===201){form.reset();setMessage('Affectation enregistrée.');router.refresh();}
   else{setFailed(true);setMessage(response.status===409?'Ressource indisponible ou déjà réservée.':response.status===400?'Vérifiez les données.':response.status===401||response.status===403?'Accès refusé ou session expirée.':'Affectation indisponible. Actualisez la liste.');}
  }catch{setFailed(true);setMessage('Erreur réseau. Vérifiez la liste avant de réessayer.');}
  finally{busy.current=false;setPending(false);}
 }
 if(!vehicles.length||!drivers.length)return <p className="rounded-xl border p-4">Enregistrez au moins un véhicule et un chauffeur disponibles pour planifier une affectation.</p>;
 return <form method="post" onSubmit={submit} aria-busy={pending} className="space-y-4 rounded-2xl border bg-white p-5 dark:bg-slate-900">
  <h2 className="text-lg font-semibold">Nouvelle affectation</h2>
  <fieldset disabled={pending} className="grid gap-3 md:grid-cols-2">
   <label className="flex min-w-0 flex-col gap-1 text-sm">Véhicule<select name="vehicleId" required defaultValue="" className="min-w-0 rounded-lg border bg-transparent p-3"><option value="" disabled>Sélectionner</option>{vehicles.map(v=><option key={v.id} value={v.id}>{v.registration}</option>)}</select></label>
   <label className="flex min-w-0 flex-col gap-1 text-sm">Chauffeur<select name="driverId" required defaultValue="" className="min-w-0 rounded-lg border bg-transparent p-3"><option value="" disabled>Sélectionner</option>{drivers.map(d=><option key={d.id} value={d.id}>{d.employeeCode} · {d.displayName}</option>)}</select></label>
   <label className="flex min-w-0 flex-col gap-1 text-sm">Début (UTC)<input type="datetime-local" name="startsAt" required className="min-w-0 rounded-lg border bg-transparent p-3"/></label>
   <label className="flex min-w-0 flex-col gap-1 text-sm">Fin (UTC)<input type="datetime-local" name="endsAt" required className="min-w-0 rounded-lg border bg-transparent p-3"/></label>
  </fieldset>
  <p className="text-xs">Horaires UTC (heure de Guinée), 30 jours maximum. Le serveur vérifie la disponibilité et les chevauchements.</p>
  <button type="submit" disabled={pending} className="rounded-lg bg-teal-700 px-5 py-3 text-white disabled:opacity-50">{pending?'Enregistrement…':'Planifier'}</button>
  {message&&<p role={failed?'alert':'status'}>{message}</p>}
 </form>;
}
