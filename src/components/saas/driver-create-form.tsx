'use client';
import {useRef,useState,type FormEvent} from 'react';
import {useRouter} from 'next/navigation';

export default function DriverCreateForm(){
 const router=useRouter();
 const busy=useRef(false);
 const [pending,setPending]=useState(false);
 const [message,setMessage]=useState('');
 const [failed,setFailed]=useState(false);
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(busy.current)return;
  const form=event.currentTarget,data=new FormData(form);
  busy.current=true;setPending(true);setFailed(false);setMessage('');
  try{
   const response=await fetch('/api/saas/drivers',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({employeeCode:String(data.get('employeeCode')??''),displayName:String(data.get('displayName')??'')})});
   if(response.status===201){form.reset();setMessage('Chauffeur enregistré.');router.refresh();}
   else{setFailed(true);setMessage(response.status===409?'Matricule déjà enregistré.':response.status===400?'Vérifiez les données.':response.status===401||response.status===403?'Accès refusé ou session expirée.':'Création indisponible.');}
  }catch{setFailed(true);setMessage('Erreur réseau. Vérifiez la liste avant de réessayer.');}
  finally{busy.current=false;setPending(false);}
 }
 return <form method="post" action="/api/saas/drivers" onSubmit={submit} aria-busy={pending} className="space-y-4 rounded-2xl border bg-white p-5 dark:bg-slate-900">
  <h2 className="text-lg font-semibold">Enregistrer un chauffeur</h2>
  <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-2">
   <label className="flex flex-col gap-1 text-sm">Matricule<input name="employeeCode" required maxLength={32} pattern="[A-Za-z0-9][A-Za-z0-9_\\-]*" className="rounded-lg border bg-transparent p-3"/></label>
   <label className="flex flex-col gap-1 text-sm">Nom complet<input name="displayName" required maxLength={150} className="rounded-lg border bg-transparent p-3"/></label>
  </fieldset>
  <button type="submit" disabled={pending} className="rounded-lg bg-teal-700 px-5 py-3 text-white disabled:opacity-50">{pending?'Enregistrement…':'Enregistrer le chauffeur'}</button>
  {message&&<p role={failed?'alert':'status'}>{message}</p>}
 </form>;
}
