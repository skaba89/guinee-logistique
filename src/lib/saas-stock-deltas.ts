import {stockMovementInput} from './saas-stock-movement-input';
export const MAX_STOCK=9223372036854775807n;
export function planStockDeltas(input:unknown,balances:ReadonlyMap<string,bigint>){
 const parsed=stockMovementInput.safeParse(input);
 if(!parsed.success)return {status:'invalid'} as const;
 const movement=parsed.data,q=BigInt(movement.quantity);
 const deltas:Array<{locationId:string;delta:bigint}>=[]; 
 if(movement.kind!=='receipt')deltas.push({locationId:movement.sourceId,delta:-q});
 if(movement.kind!=='issue')deltas.push({locationId:movement.destinationId,delta:q});
 const changes=[];
 for(const item of deltas){
  const before=balances.get(item.locationId)??0n;
  if(before<0n||before>MAX_STOCK)return {status:'invalid_balance'} as const;
  const after=before+item.delta;
  if(after<0n)return {status:'insufficient_stock'} as const;
  if(after>MAX_STOCK)return {status:'overflow'} as const;
  changes.push({...item,before,after});
 }
 return {status:'accepted',changes} as const;
}
// Caller must load balances for the same tenant and SKU under locks and commit all deltas with the journal.
