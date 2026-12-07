'use client';
import {useRef,useState,type FormEvent} from 'react';
import {useRouter} from 'next/navigation';

export default function TransportOrderForm({customers}:{customers:{id:string;name:string}[]}){
 const router=useRouter(),busy=useRef(false),retry=useRef<string|null>(null);
 const [pending,setPending]=useState(false),[locked,setLocked]=useState(false),[message,setMessage]=useState(''),[failed,setFailed]=useState(false);
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(busy.current)return;
  const form=event.currentTarget;
  busy.current=true;setPending(true);setFailed(false);setMessage('');
  try{
   if(!retry.current){
    const data=new FormData(form);
    const dates=['pickupFrom','pickupUntil','deliveryUntil'].map(key=>new Date(String(data.get(key))+'Z'));
    const [start,end,delivery]=dates.map(d=>d.getTime());
    const raw=String(data.get('weightKg')??''),weightKg=raw===''?undefined:Number(raw);
    if(!dates.every(d=>Number.isFinite(d.getTime()))||start>end||end>delivery||delivery-start>90*86400000||(weightKg!==undefined&&(!Number.isInteger(weightKg)||weightKg<1||weightKg>2147483647))){
     setFailed(true);setMessage('Vérifiez les dates et le poids.');return;
    }
    retry.current=JSON.stringify({customerId:data.get('customerId'),eventId:crypto.randomUUID(),origin:String(data.get('origin')).trim(),destination:String(data.get('destination')).trim(),pickupFrom:dates[0].toISOString(),pickupUntil:dates[1].toISOString(),deliveryUntil:dates[2].toISOString(),weightKg});
   }
   setLocked(true);
   const response=await fetch('/api/saas/transport-orders',{method:'POST',headers:{'Content-Type':'application/json'},body:retry.current});
   if(response.status===201||response.status===200){retry.current=null;setLocked(false);form.reset();setMessage('Ordre enregistré.');router.refresh();}
   else if(response.status===400||response.status===404){retry.current=null;setLocked(false);setFailed(true);setMessage('Vérifiez les données et le client.');}
   else{setFailed(true);setMessage(response.status===409?'Conflit : vérifiez le registre.':'Résultat non confirmé. Réessayez la même demande.');}
  }catch{setFailed(true);setMessage('Résultat non confirmé. Vérifiez le registre puis réessayez sans quitter cette page.');}
  finally{busy.current=false;setPending(false);}
 }
 if(!customers.length)return <p>Enregistrez un client avant de créer un ordre.</p>;
 return <form method="post" onSubmit={submit} className="space-y-4 rounded-2xl border p-5" aria-busy={pending}>
  <h2 className="text-lg font-semibold">Nouvel ordre de transport</h2>
  <fieldset disabled={pending||locked} className="grid gap-3 sm:grid-cols-2">
   <label className="flex min-w-0 flex-col gap-1 text-sm">Client<select name="customerId" required defaultValue="" className="min-w-0 rounded-lg border bg-transparent p-3"><option value="" disabled>Sélectionner</option>{customers.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
   {['origin','destination'].map((key,i)=><label key={key} className="flex min-w-0 flex-col gap-1 text-sm">{i===0?'Origine':'Destination'}<input name={key} required maxLength={200} className="min-w-0 rounded-lg border bg-transparent p-3"/></label>)}
   {['pickupFrom','pickupUntil','deliveryUntil'].map((key,i)=><label key={key} className="flex min-w-0 flex-col gap-1 text-sm">{['Collecte début (UTC)','Collecte fin (UTC)','Livraison limite (UTC)'][i]}<input name={key} type="datetime-local" required className="min-w-0 rounded-lg border bg-transparent p-3"/></label>)}
   <label className="flex min-w-0 flex-col gap-1 text-sm">Poids (kg, facultatif)<input name="weightKg" type="number" min={1} max={2147483647} step={1} className="min-w-0 rounded-lg border bg-transparent p-3"/></label>
  </fieldset>
  <p className="text-xs">Horaires UTC. En cas de réponse incertaine, la demande identique est conservée tant que cette page reste ouverte.</p>
  <button type="submit" disabled={pending} className="rounded-lg bg-teal-700 px-5 py-3 text-white disabled:opacity-50">{locked?'Réessayer la même demande':'Créer l’ordre'}</button>
  {message&&<p role={failed?'alert':'status'}>{message}</p>}
 </form>;
}
