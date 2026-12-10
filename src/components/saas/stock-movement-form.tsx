'use client';
import {useRef,useState,type FormEvent} from 'react';
export default function StockMovementForm({locations}:{locations:{id:string;code:string;name:string}[]}){
 const [kind,setKind]=useState('receipt'),[pending,setPending]=useState(false),[locked,setLocked]=useState(false),[message,setMessage]=useState('');
 const retry=useRef<string|null>(null),busy=useRef(false);
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(busy.current)return;
  const form=event.currentTarget;busy.current=true;setPending(true);setMessage('');
  try{
   if(!retry.current){
    const data=new FormData(form),quantity=Number(data.get('quantity')),sku=String(data.get('sku')).trim();
    const sourceId=String(data.get('sourceId')??''),destinationId=String(data.get('destinationId')??'');
    if(!Number.isInteger(quantity)||quantity<1||quantity>2147483647||!/^[A-Za-z0-9_-]{1,128}$/.test(sku)||(kind==='transfer'&&sourceId===destinationId)){setMessage('Vérifiez les données du mouvement.');return;}
    retry.current=JSON.stringify({eventId:crypto.randomUUID(),sku,kind,quantity,...(kind==='receipt'?{}:{sourceId}),...(kind==='issue'?{}:{destinationId})});
   }
   setLocked(true);
   const response=await fetch('/api/saas/stock/movements',{method:'POST',headers:{'Content-Type':'application/json'},body:retry.current});
   if(response.ok){retry.current=null;setLocked(false);form.reset();setKind('receipt');setMessage('Mouvement enregistré.');}
   else if([400,404,409].includes(response.status)){retry.current=null;setLocked(false);setMessage('Mouvement refusé : vérifiez le stock et les emplacements.');}
   else setMessage('Résultat non confirmé. Réessayez la même demande.');
  }catch{setMessage('Résultat non confirmé. Réessayez sans quitter cette page.');}
  finally{busy.current=false;setPending(false);}
 }
 const options=locations.map(l=><option key={l.id} value={l.id}>{l.code} · {l.name}</option>);
 return <form method="post" onSubmit={submit} className="space-y-3 rounded-xl border p-4" aria-busy={pending}><h2 className="text-lg font-semibold">Mouvement de stock</h2><p className="text-sm">Emplacements de cet entrepôt uniquement. En cas de réponse incertaine, conservez cette page pour réessayer la même opération.</p><fieldset disabled={pending||locked} className="grid gap-3 sm:grid-cols-2"><label>Type<select className="block w-full rounded border p-2" value={kind} onChange={e=>setKind(e.target.value)}><option value="receipt">Réception</option><option value="issue">Sortie</option><option value="transfer" disabled={locations.length<2}>Transfert</option></select></label><label>SKU<input className="block w-full rounded border p-2" name="sku" required maxLength={128}/></label><label>Quantité<input className="block w-full rounded border p-2" name="quantity" type="number" min={1} max={2147483647} step={1} required/></label>{kind!=='receipt'&&<label>Source<select className="block w-full rounded border p-2" name="sourceId" required>{options}</select></label>}{kind!=='issue'&&<label>Destination<select className="block w-full rounded border p-2" name="destinationId" required>{options}</select></label>}</fieldset><button type="submit" disabled={pending} className="rounded bg-teal-700 px-4 py-2 text-white">{locked?'Réessayer la même demande':'Enregistrer le mouvement'}</button>{message&&<p role="status">{message}</p>}</form>;
}
