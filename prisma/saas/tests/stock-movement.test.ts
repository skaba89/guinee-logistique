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
