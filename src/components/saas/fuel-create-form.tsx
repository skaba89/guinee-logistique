'use client';
import {useRef,useState,type FormEvent} from 'react';
import {useRouter} from 'next/navigation';

export default function FuelCreateForm({vehicles}:{vehicles:{id:string;registration:string}[]}){
 const router=useRouter(),busy=useRef(false),eventId=useRef('');
 const [pending,setPending]=useState(false),[message,setMessage]=useState(''),[failed,setFailed]=useState(false);
 const [currency,setCurrency]=useState('GNF');
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(busy.current)return;
  const form=event.currentTarget,data=new FormData(form);
  const recordedAt=new Date(String(data.get('recordedAt'))+'Z');
  const volumeMl=Number(data.get('volumeMl')),amountMinor=Number(data.get('amountMinor')),odometerKm=Number(data.get('odometerKm'));
  if(!Number.isFinite(recordedAt.getTime())||!Number.isInteger(volumeMl)||volumeMl<1||volumeMl>2000000||!Number.isInteger(amountMinor)||amountMinor<1||amountMinor>2147483647||!Number.isInteger(odometerKm)||odometerKm<0||odometerKm>10000000){setFailed(true);setMessage('Vérifiez les valeurs saisies.');return;}
  eventId.current ||= crypto.randomUUID();
  busy.current=true;setPending(true);setMessage('');setFailed(false);
  try{
   const response=await fetch('/api/saas/fuel',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({vehicleId:data.get('vehicleId'),eventId:eventId.current,volumeMl,amountMinor,currency,odometerKm,recordedAt:recordedAt.toISOString()})});
   if(response.status===201||response.status===200){eventId.current='';form.reset();setCurrency('GNF');setMessage('Dépense enregistrée.');router.refresh();}
   else{setFailed(true);setMessage(response.status===409?'Cet événement existe avec des valeurs différentes. Vérifiez le registre.':response.status===400?'Données invalides.':response.status===403||response.status===401?'Accès refusé ou session expirée.':'Service indisponible. Réessayez sans modifier la saisie.');}
  }catch{setFailed(true);setMessage('Erreur réseau. Réessayez sans modifier la saisie pour éviter un doublon.');}
  finally{busy.current=false;setPending(false);}
 }
 if(!vehicles.length)return <p className="rounded-xl border p-4">Enregistrez un véhicule avant de saisir une dépense.</p>;
 return <form method="post" onSubmit={submit} className="space-y-4 rounded-2xl border p-5" aria-busy={pending}>
  <h2 className="text-lg font-semibold">Nouvelle dépense carburant</h2>
  <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-2">
   <label className="flex flex-col gap-1 text-sm">Véhicule<select name="vehicleId" required defaultValue="" className="rounded-lg border bg-transparent p-2"><option value="" disabled>Sélectionner</option>{vehicles.map(v=><option key={v.id} value={v.id}>{v.registration}</option>)}</select></label>
   <label className="flex flex-col gap-1 text-sm">Volume (millilitres)<input name="volumeMl" type="number" min={1} max={2000000} step={1} required className="rounded-lg border bg-transparent p-2"/></label>
   <label className="flex flex-col gap-1 text-sm">Devise<select name="currency" value={currency} onChange={e=>setCurrency(e.target.value)} className="rounded-lg border bg-transparent p-2">{['GNF','XOF','USD','EUR'].map(c=><option key={c}>{c}</option>)}</select></label>
   <label className="flex flex-col gap-1 text-sm">Montant ({currency==='USD'||currency==='EUR'?'centimes':'unités'})<input name="amountMinor" type="number" min={1} max={2147483647} step={1} required className="rounded-lg border bg-transparent p-2"/></label>
   <label className="flex flex-col gap-1 text-sm">Kilométrage (km)<input name="odometerKm" type="number" min={0} max={10000000} step={1} required className="rounded-lg border bg-transparent p-2"/></label>
   <label className="flex flex-col gap-1 text-sm">Date et heure UTC<input name="recordedAt" type="datetime-local" required className="rounded-lg border bg-transparent p-2"/></label>
  </fieldset>
  <p className="text-xs">1 litre = 1 000 ml. Pour USD/EUR, saisissez les centimes. Le même identifiant de saisie est conservé lors des tentatives dans cette page.</p>
  <button type="submit" disabled={pending} className="rounded-lg bg-teal-700 px-5 py-3 text-white disabled:opacity-50">Enregistrer</button>
  {message&&<p role={failed?'alert':'status'}>{message}</p>}
 </form>;
}
