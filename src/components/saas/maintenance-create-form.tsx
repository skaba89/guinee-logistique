'use client';
import {useRef,useState,type FormEvent} from 'react';
import {useRouter} from 'next/navigation';

export default function MaintenanceCreateForm({vehicles}:{vehicles:{id:string;registration:string}[]}){
 const router=useRouter(),busy=useRef(false),eventId=useRef('');
 const [pending,setPending]=useState(false),[message,setMessage]=useState(''),[failed,setFailed]=useState(false);
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(busy.current)return;
  const form=event.currentTarget,data=new FormData(form);
  const scheduledAt=new Date(String(data.get('scheduledAt'))+'Z');
  const rawMileage=String(data.get('dueOdometerKm')??'');
  const mileage=rawMileage===''?undefined:Number(rawMileage);
  if(!Number.isFinite(scheduledAt.getTime())||scheduledAt.getTime()>Date.now()+366*86400000||(mileage!==undefined&&(!Number.isInteger(mileage)||mileage<0||mileage>10000000))){setFailed(true);setMessage('Vérifiez la date et le kilométrage.');return;}
  busy.current=true;setPending(true);setMessage('');setFailed(false);
  try{
   eventId.current ||= crypto.randomUUID();
   const response=await fetch('/api/saas/maintenance',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({vehicleId:data.get('vehicleId'),eventId:eventId.current,category:data.get('category'),summary:data.get('summary'),scheduledAt:scheduledAt.toISOString(),dueOdometerKm:mileage})});
   if(response.status===201||response.status===200){eventId.current='';form.reset();setMessage('Intervention planifiée.');router.refresh();}
   else{setFailed(true);setMessage(response.status===409?'Événement déjà utilisé avec des données différentes. Vérifiez le registre.':response.status===400?'Vérifiez les données.':response.status===401||response.status===403?'Accès refusé ou session expirée.':'Service indisponible. Réessayez sans modifier la saisie.');}
  }catch{setFailed(true);setMessage('Erreur. Vérifiez le registre avant de réessayer avec la même saisie.');}
  finally{busy.current=false;setPending(false);}
 }
 if(!vehicles.length)return <p className="rounded-xl border p-4">Enregistrez un véhicule avant de planifier un entretien.</p>;
 return <form method="post" onSubmit={submit} className="space-y-4 rounded-2xl border p-5" aria-busy={pending}>
  <h2 className="text-lg font-semibold">Nouvelle intervention</h2>
  <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-2">
   <label className="flex min-w-0 flex-col gap-1 text-sm">Véhicule<select name="vehicleId" required defaultValue="" className="min-w-0 rounded-lg border bg-transparent p-3"><option value="" disabled>Sélectionner</option>{vehicles.map(v=><option key={v.id} value={v.id}>{v.registration}</option>)}</select></label>
   <label className="flex min-w-0 flex-col gap-1 text-sm">Catégorie<select name="category" className="min-w-0 rounded-lg border bg-transparent p-3"><option value="preventive">Préventive</option><option value="corrective">Corrective</option><option value="inspection">Inspection</option></select></label>
   <label className="flex min-w-0 flex-col gap-1 text-sm sm:col-span-2">Description<input name="summary" required maxLength={200} className="min-w-0 rounded-lg border bg-transparent p-3"/></label>
   <label className="flex min-w-0 flex-col gap-1 text-sm">Date planifiée (UTC)<input name="scheduledAt" type="datetime-local" required className="min-w-0 rounded-lg border bg-transparent p-3"/></label>
   <label className="flex min-w-0 flex-col gap-1 text-sm">Kilométrage cible (facultatif)<input name="dueOdometerKm" type="number" min={0} max={10000000} step={1} className="min-w-0 rounded-lg border bg-transparent p-3"/></label>
  </fieldset>
  <p className="text-xs">Horaires UTC (heure de Guinée). La clé de rejeu est conservée pendant les tentatives dans cette page.</p>
  <button type="submit" disabled={pending} className="rounded-lg bg-teal-700 px-5 py-3 text-white disabled:opacity-50">Planifier</button>
  {message&&<p role={failed?'alert':'status'}>{message}</p>}
 </form>;
}
