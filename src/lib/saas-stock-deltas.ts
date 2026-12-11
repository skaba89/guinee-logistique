import {stockMovementInput} from './saas-stock-movement-input';
export const MAX_STOCK=BigInt('9223372036854775807');
export function planStockDeltas(input:unknown,balances:ReadonlyMap<string,bigint>){
 const parsed=stockMovementInput.safeParse(input);
 if(!parsed.success)return {status:'invalid'} as const;
 const movement=parsed.data,q=BigInt(movement.quantity);
 const deltas:Array<{locationId:string;delta:bigint}>=[]; 
 if(movement.kind!=='receipt')deltas.push({locationId:movement.sourceId,delta:-q});
 if(movement.kind!=='issue')deltas.push({locationId:movement.destinationId,delta:q});
 const changes:Array<{locationId:string;delta:bigint;before:bigint;after:bigint}>=[];
 for(const item of deltas){
  const before=balances.get(item.locationId)??BigInt('0');
  if(typeof before!=='bigint'||before<BigInt('0')||before>MAX_STOCK)return {status:'invalid_balance'} as const;
  const after=before+item.delta;
  if(after<BigInt('0'))return {status:'insufficient_stock'} as const;
  if(after>MAX_STOCK)return {status:'overflow'} as const;
  changes.push({...item,before,after});
 }
 return {status:'accepted',changes} as const;
}
// Caller must load balances for the same tenant and SKU under locks and commit all deltas with the journal.

// Exact quantities for JSON transport; never cast PostgreSQL bigint to Number.
export function serializeStockBalance(row:{locationId:string;sku:string;quantity:bigint}){
 if(typeof row.quantity!=='bigint'||row.quantity<BigInt(0)||row.quantity>MAX_STOCK)throw new Error('Invalid stock balance');
 return {locationId:row.locationId,sku:row.sku,quantity:row.quantity.toString()};
}
