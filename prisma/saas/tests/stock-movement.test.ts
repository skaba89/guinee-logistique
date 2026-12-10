/// <reference types="bun-types" />
import {test,expect} from 'bun:test';
import {stockMovementInput} from '../../../src/lib/saas-stock-movement-input';
test('stock movement contract rejects ambiguous and invalid movements',()=>{
 const base={eventId:'evt-1',sku:'SKU-1',quantity:2};
 const receipt={...base,kind:'receipt',destinationId:'loc-a'};
 expect(stockMovementInput.safeParse(receipt).success).toBe(true);
 expect(stockMovementInput.safeParse({...base,kind:'issue',sourceId:'loc-a'}).success).toBe(true);
 expect(stockMovementInput.safeParse({...base,kind:'transfer',sourceId:'loc-a',destinationId:'loc-b'}).success).toBe(true);
 for(const invalid of [{...receipt,quantity:0},{...receipt,quantity:1.5},{...receipt,organizationId:'other'},{...receipt,sourceId:'loc-b'},{...base,kind:'transfer',sourceId:'loc-a',destinationId:'loc-a'}])expect(stockMovementInput.safeParse(invalid).success).toBe(false);
});

test('stock transfer conserves quantity and rejects insufficient stock or overflow',async()=>{
 const {planStockDeltas,MAX_STOCK}=await import('../../../src/lib/saas-stock-deltas');
 const move={kind:'transfer',eventId:'evt-2',sku:'SKU-1',quantity:3,sourceId:'a',destinationId:'b'};
 const result=planStockDeltas(move,new Map([['a',BigInt('5')],['b',BigInt('2')]]));
 expect(result.status).toBe('accepted');
 if(result.status==='accepted')expect(result.changes.map(x=>x.after)).toEqual([BigInt('2'),BigInt('5')]);
 expect(planStockDeltas(move,new Map([['a',BigInt('2')]])).status).toBe('insufficient_stock');
 expect(planStockDeltas(move,new Map([['a',BigInt('5')],['b',MAX_STOCK]])).status).toBe('overflow');
});


test('receipt and issue enforce exact stock boundaries without mutating input',async()=>{
 const {planStockDeltas,MAX_STOCK}=await import('../../../src/lib/saas-stock-deltas');
 const balances=new Map([['a',BigInt(1)]]);
 const base={eventId:'boundary-1',sku:'SKU-1',quantity:1};
 const result=planStockDeltas({...base,kind:'issue',sourceId:'a'},balances);
 expect(result.status).toBe('accepted');
 if(result.status==='accepted')expect(result.changes[0].after).toBe(BigInt(0));
 expect(balances.get('a')).toBe(BigInt(1));
 expect(planStockDeltas({...base,kind:'receipt',destinationId:'a'},new Map([['a',MAX_STOCK]])).status).toBe('overflow');
 expect(planStockDeltas({...base,kind:'issue',sourceId:'a'},new Map([['a',BigInt(-1)]])).status).toBe('invalid_balance');
});

test('stock planner rejects malformed persisted balance types',async()=>{const {planStockDeltas}=await import('../../../src/lib/saas-stock-deltas');const balances=new Map([['a',1]]) as unknown as ReadonlyMap<string,bigint>;expect(planStockDeltas({kind:'receipt',eventId:'type-guard',sku:'SKU-1',quantity:1,destinationId:'a'},balances).status).toBe('invalid_balance');});
