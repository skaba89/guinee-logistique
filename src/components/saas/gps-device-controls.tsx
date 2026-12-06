'use client';
import {useRef,useState,type FormEvent} from 'react';
import {useRouter} from 'next/navigation';

export default function GpsDeviceControls({vehicleId,devices}:{vehicleId:string;devices:{id:string;label:string;expiresAt:string;revokedAt:string|null}[]}){
 const router=useRouter(),busy=useRef(false);
 const [pending,setPending]=useState(false),[message,setMessage]=useState(''),[token,setToken]=useState('');
 const endpoint='/api/saas/vehicles/'+encodeURIComponent(vehicleId)+'/devices';
 async function perform(path:string,body:object,created:boolean){
  if(busy.current)return;
  busy.current=true;setPending(true);setMessage('');
  try{
   const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});
   if(response.status!==(created?201:200)){setMessage('Opération refusée ou indisponible. Actualisez la liste.');return;}
   if(created){
    const result=await response.json();
    if(typeof result.data?.token!=='string'){setMessage('Identifiant indisponible. Révoquez cet équipement avant de réessayer.');router.refresh();return;}
    setToken(result.data.token);
    setMessage('Équipement enregistré. Conservez le jeton dans un coffre sécurisé.');
   }else setMessage('Équipement révoqué.');
   router.refresh();
  }catch{setMessage('Erreur réseau. Vérifiez la liste avant de réessayer.');}
  finally{busy.current=false;setPending(false);}
 }
 function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(token||busy.current)return;
  const data=new FormData(event.currentTarget);
  void perform(endpoint,{label:String(data.get('label')??'')},true);
 }
 return <div className="space-y-4">
  <form method="post" onSubmit={submit} className="space-y-3 rounded-xl border p-4">
   <h2 className="font-semibold">Enregistrer un équipement</h2>
   <label className="block text-sm">Libellé<input name="label" required maxLength={100} disabled={pending||!!token} className="mt-1 block w-full rounded-lg border bg-transparent p-2"/></label>
   <button type="submit" disabled={pending||!!token} className="rounded-lg bg-teal-700 px-4 py-2 text-white disabled:opacity-50">Générer le jeton</button>
  </form>
  {message&&<p role="status">{message}</p>}
  {token&&<section className="space-y-2 rounded-xl border p-4"><h2 className="font-semibold">Jeton affiché une seule fois</h2><p className="text-sm">Ne le communiquez pas par e-mail ou messagerie. Il ne sera pas récupérable après fermeture.</p><input aria-label="Jeton équipement" readOnly value={token} className="w-full rounded-lg border bg-transparent p-2 font-mono"/><button type="button" className="underline" onClick={()=>setToken('')}>Masquer définitivement</button></section>}
  <h2 className="font-semibold">Équipements enregistrés</h2>
  {devices.length===0?<p>Aucun équipement enregistré.</p>:<ul className="space-y-3">{devices.map(device=><li key={device.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"><div><p className="font-medium">{device.label}</p><p className="text-sm">{device.revokedAt?'Révoqué':Date.parse(device.expiresAt)<=Date.now()?'Expiré':'Non révoqué'} · expiration UTC : {device.expiresAt}</p></div>{!device.revokedAt&&<button type="button" disabled={pending||!!token} onClick={()=>{if(window.confirm('Révoquer définitivement cet équipement ?'))void perform(endpoint+'/'+encodeURIComponent(device.id)+'/revoke',{},false);}} className="rounded-lg border px-3 py-2 text-sm disabled:opacity-50">Révoquer</button>}</li>)}</ul>}
 </div>;
}
