'use client';
import {useState,useRef} from 'react';
import {useRouter} from 'next/navigation';
export default function TransportActions({id,version,status}:{id:string;version:number;status:string}){
 const router=useRouter(),busy=useRef(false);
 const [pending,setPending]=useState(false),[message,setMessage]=useState('');
 async function change(next:string){
  if(busy.current)return;
  busy.current=true;setPending(true);setMessage('');
  try{
   const response=await fetch('/api/saas/transport-orders/'+encodeURIComponent(id),{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({version,status:next})});
   if(response.ok){setMessage('Ordre mis à jour.');router.refresh();}
   else {setMessage(response.status===409?'Conflit : actualisez le registre.':'Action refusée ou indisponible.');}
  }catch{setMessage('Résultat non confirmé : actualisez le registre.');}
  finally{busy.current=false;setPending(false);}
 }
 if(!['draft','confirmed'].includes(status))return null;
 return <div className="flex flex-wrap gap-2">{status==='draft'&&<button type="button" disabled={pending} className="rounded border px-3 py-2" onClick={()=>change('confirmed')}>Confirmer</button>}<button type="button" disabled={pending} className="rounded border px-3 py-2" onClick={()=>{if(window.confirm('Annuler cet ordre ?'))void change('cancelled');}}>Annuler</button>{message&&<p role="status">{message}</p>}</div>;
}
