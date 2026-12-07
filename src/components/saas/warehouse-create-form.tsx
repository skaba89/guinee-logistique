'use client';
import {useRef,useState,type FormEvent} from 'react';
import {useRouter} from 'next/navigation';

export default function WarehouseCreateForm({warehouseId}:{warehouseId?:string}){
 const router=useRouter(),busy=useRef(false);
 const [pending,setPending]=useState(false),[message,setMessage]=useState(''),[failed,setFailed]=useState(false);
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(busy.current)return;
  const form=event.currentTarget,data=new FormData(form);
  const common={code:String(data.get('code')).trim(),name:String(data.get('name')).trim()};
  const address=String(data.get('address')??'').trim();
  const body=warehouseId?{...common,kind:data.get('kind')}:{...common,country:String(data.get('country')).trim(),...(address?{address}:{})};
  busy.current=true;setPending(true);setMessage('');setFailed(false);
  try{
   const response=await fetch(warehouseId?'/api/saas/warehouses/'+encodeURIComponent(warehouseId)+'/locations':'/api/saas/warehouses',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
   if(response.status===201){form.reset();setMessage('Enregistrement effectué.');router.refresh();}
   else{setFailed(true);setMessage(response.status===409?'Code déjà utilisé. Vérifiez le registre.':response.status===400?'Vérifiez les données.':response.status===401||response.status===403?'Accès refusé ou session expirée.':'Résultat non confirmé. Vérifiez le registre avant de réessayer.');}
  }catch{setFailed(true);setMessage('Résultat non confirmé. Vérifiez le registre avant de réessayer.');}
  finally{busy.current=false;setPending(false);}
 }
 return <form method="post" onSubmit={submit} className="space-y-4 rounded-2xl border p-5" aria-busy={pending}>
  <h2 className="text-lg font-semibold">{warehouseId?'Nouvel emplacement':'Nouvel entrepôt'}</h2>
  <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-2">
   <label className="flex min-w-0 flex-col gap-1 text-sm">Code<input name="code" required maxLength={32} pattern="[A-Za-z0-9][A-Za-z0-9_-]*" className="min-w-0 rounded-lg border bg-transparent p-3"/></label>
   <label className="flex min-w-0 flex-col gap-1 text-sm">Nom<input name="name" required maxLength={150} className="min-w-0 rounded-lg border bg-transparent p-3"/></label>
   {warehouseId?<label className="flex min-w-0 flex-col gap-1 text-sm">Type<select name="kind" className="min-w-0 rounded-lg border bg-transparent p-3"><option value="receiving">Réception</option><option value="storage">Stockage</option><option value="picking">Préparation</option><option value="dispatch">Expédition</option><option value="quarantine">Quarantaine</option></select></label>:<>
    <label className="flex min-w-0 flex-col gap-1 text-sm">Pays (code à deux lettres)<input name="country" required maxLength={2} pattern="[A-Za-z]{2}" defaultValue="GN" className="min-w-0 rounded-lg border bg-transparent p-3"/></label>
    <label className="flex min-w-0 flex-col gap-1 text-sm">Adresse (facultative)<input name="address" maxLength={250} className="min-w-0 rounded-lg border bg-transparent p-3"/></label>
   </>}
  </fieldset>
  <button type="submit" disabled={pending} className="rounded-lg bg-teal-700 px-5 py-3 text-white disabled:opacity-50">Enregistrer</button>
  {message&&<p role={failed?'alert':'status'}>{message}</p>}
 </form>;
}
