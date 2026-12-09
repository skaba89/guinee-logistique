\set ON_ERROR_STOP on
BEGIN;
INSERT INTO "Organization" ("id","name","slug") VALUES ('a','Entreprise A','a'),('b','Entreprise B','b');
INSERT INTO "Account" ("id","email","displayName") VALUES ('u','test@example.invalid','Test');
INSERT INTO "Membership" ("organizationId","accountId","role") VALUES ('a','u','admin'),('b','u','viewer');
INSERT INTO "Agency" ("id","organizationId","name","code") VALUES ('aa','a','Agence A','HQ'),('bb','b','Agence B','HQ');
SET LOCAL ROLE gl_tenant;
DO $$
BEGIN
  IF (SELECT count(*) FROM "Agency") <> 0 THEN RAISE EXCEPTION 'Missing context leaked data'; END IF;
  IF (SELECT count(*) FROM "Organization") <> 0 THEN RAISE EXCEPTION 'Missing context leaked organization'; END IF;
  IF (SELECT count(*) FROM "Membership") <> 0 THEN RAISE EXCEPTION 'Missing context leaked memberships'; END IF;
END $$;
SELECT set_config('gl.organization_id','a',true);
DO $$
BEGIN
  IF (SELECT count(*) FROM "Agency") <> 1 OR NOT EXISTS (SELECT FROM "Agency" WHERE id='aa') THEN
    RAISE EXCEPTION 'Agency isolation failed';
  END IF;
  IF (SELECT count(*) FROM "Organization") <> 1 OR (SELECT count(*) FROM "Membership") <> 1 THEN
    RAISE EXCEPTION 'Organization or membership isolation failed';
  END IF;
  BEGIN
    INSERT INTO "Agency" ("id","organizationId","name","code") VALUES ('bad','b','Forbidden','BAD');
    RAISE EXCEPTION 'Cross-tenant insert allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    UPDATE "Agency" SET "organizationId"='b' WHERE id='aa';
    RAISE EXCEPTION 'Cross-tenant reassignment allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  IF EXISTS (SELECT FROM "Agency" WHERE id='bb') THEN RAISE EXCEPTION 'Cross-tenant read allowed'; END IF;
  UPDATE "Agency" SET name='Allowed' WHERE id='aa';
  IF NOT FOUND THEN RAISE EXCEPTION 'Own tenant write failed'; END IF;
  DELETE FROM "Agency" WHERE id='bb';
  IF FOUND THEN RAISE EXCEPTION 'Cross-tenant delete allowed'; END IF;
  IF has_table_privilege(current_user, '"Account"', 'SELECT') THEN RAISE EXCEPTION 'Account registry exposed'; END IF;
END $$;
SELECT set_config('gl.organization_id','b',true);
DO $$
BEGIN
  IF (SELECT count(*) FROM "Agency") <> 1 OR NOT EXISTS (SELECT FROM "Agency" WHERE id='bb') THEN
    RAISE EXCEPTION 'Second tenant isolation failed';
  END IF;
END $$;
RESET ROLE;
DO $mfa_check$
BEGIN
  IF has_table_privilege('gl_tenant', '"MfaCredential"', 'SELECT,INSERT,UPDATE,DELETE')
     OR has_table_privilege('gl_auth', '"MfaCredential"', 'SELECT,INSERT,UPDATE,DELETE') THEN
    RAISE EXCEPTION 'Dormant MFA credentials exposed to runtime';
  END IF;
  IF NOT EXISTS (SELECT FROM pg_class WHERE oid = '"MfaCredential"'::regclass AND relrowsecurity AND relforcerowsecurity) THEN
    RAISE EXCEPTION 'MFA credential RLS missing';
  END IF;
END $mfa_check$;
DO $vehicle_check$
BEGIN
  IF NOT has_table_privilege('gl_tenant', '"Vehicle"', 'SELECT')
     OR NOT has_table_privilege('gl_tenant', '"Vehicle"', 'INSERT')
     OR has_table_privilege('gl_tenant', '"Vehicle"', 'UPDATE,DELETE')
     OR NOT has_column_privilege('gl_tenant', '"Vehicle"', 'status', 'UPDATE')
     OR has_column_privilege('gl_tenant', '"Vehicle"', 'organizationId', 'UPDATE')
     OR has_table_privilege('gl_auth', '"Vehicle"', 'SELECT,INSERT,UPDATE,DELETE') THEN
    RAISE EXCEPTION 'Unexpected vehicle privileges';
  END IF;
  IF NOT EXISTS (SELECT FROM pg_class WHERE oid = '"Vehicle"'::regclass AND relrowsecurity AND relforcerowsecurity) THEN
    RAISE EXCEPTION 'Vehicle RLS missing';
  END IF;
  INSERT INTO "Vehicle" ("id","organizationId","registrationCountry","registration","normalizedRegistration","category","updatedAt")
  VALUES ('vehicle-a','a','GN','RC 1234-AB','RC1234AB','truck',CURRENT_TIMESTAMP),
         ('vehicle-b','b','GN','RC1234AB','RC1234AB','truck',CURRENT_TIMESTAMP);
  BEGIN
    INSERT INTO "Vehicle" ("id","organizationId","registrationCountry","registration","normalizedRegistration","category","updatedAt")
    VALUES ('vehicle-duplicate','a','GN','RC1234AB','RC1234AB','truck',CURRENT_TIMESTAMP);
    RAISE EXCEPTION 'Duplicate normalized plate accepted';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO "Vehicle" ("id","organizationId","registrationCountry","registration","normalizedRegistration","category","updatedAt")
    VALUES ('vehicle-invalid','a','GN','RC1234AB','FORGED','truck',CURRENT_TIMESTAMP);
    RAISE EXCEPTION 'Forged normalized plate accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
END $vehicle_check$;
SET LOCAL ROLE gl_tenant;
SELECT set_config('gl.organization_id','',true);
DO $vehicle_no_context$
BEGIN
 IF (SELECT count(*) FROM "Vehicle") <> 0 THEN RAISE EXCEPTION 'Vehicle context missing'; END IF;
END $vehicle_no_context$;
SELECT set_config('gl.organization_id','a',true);
DO $vehicle_tenant$
BEGIN
 IF (SELECT count(*) FROM "Vehicle") <> 1 OR NOT EXISTS (SELECT FROM "Vehicle" WHERE id='vehicle-a') THEN RAISE EXCEPTION 'Vehicle tenant isolation failed'; END IF;
END $vehicle_tenant$;
SELECT set_config('gl.portal_account_id','u',true);
DO $vehicle_portal$
BEGIN
 IF (SELECT count(*) FROM "Vehicle") <> 0 THEN RAISE EXCEPTION 'Vehicle portal leak'; END IF;
END $vehicle_portal$;
SELECT set_config('gl.portal_account_id','',true);
SELECT set_config('gl.collector_id','u',true);
DO $vehicle_collector$
BEGIN
 IF (SELECT count(*) FROM "Vehicle") <> 0 THEN RAISE EXCEPTION 'Vehicle collector leak'; END IF;
END $vehicle_collector$;
RESET ROLE;
DO $challenge_check$
BEGIN
 IF has_table_privilege('gl_tenant', '"MfaChallenge"', 'SELECT,INSERT,UPDATE,DELETE')
 OR has_table_privilege('gl_auth', '"MfaChallenge"', 'SELECT,INSERT,UPDATE,DELETE') THEN
 RAISE EXCEPTION 'Dormant challenge exposed';
 END IF;
 IF NOT EXISTS (SELECT FROM pg_class WHERE oid = '"MfaChallenge"'::regclass AND relrowsecurity AND relforcerowsecurity) THEN
 RAISE EXCEPTION 'Challenge RLS missing';
 END IF;
 INSERT INTO "MfaChallenge" ("tokenHash","organizationId","accountId","createdAt","expiresAt")
 VALUES (repeat('a',64),'a','u',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP + INTERVAL '5 minutes');
 BEGIN
 INSERT INTO "MfaChallenge" ("tokenHash","organizationId","accountId","createdAt","expiresAt")
 VALUES (repeat('b',64),'a','u',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP + INTERVAL '6 minutes');
 RAISE EXCEPTION 'Excessive challenge duration accepted';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 BEGIN
 UPDATE "MfaChallenge" SET attempts=6 WHERE "tokenHash"=repeat('a',64);
 RAISE EXCEPTION 'Excessive challenge attempts accepted';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
END $challenge_check$;
RESET ROLE;
DO $gps_check$
BEGIN
 IF has_table_privilege('gl_tenant', '"GpsObservation"', 'SELECT,INSERT,UPDATE,DELETE')
 OR NOT has_column_privilege('gl_tenant', '"GpsObservation"', 'latitude', 'SELECT')
 OR has_column_privilege('gl_tenant', '"GpsObservation"', 'eventId', 'SELECT')
 OR has_table_privilege('gl_auth', '"GpsObservation"', 'SELECT,INSERT,UPDATE,DELETE') THEN
 RAISE EXCEPTION 'Dormant GPS observations exposed';
 END IF;
 IF NOT EXISTS (SELECT FROM pg_class WHERE oid = '"GpsObservation"'::regclass AND relrowsecurity AND relforcerowsecurity) THEN
 RAISE EXCEPTION 'GPS RLS missing';
 END IF;
 INSERT INTO "GpsObservation" ("id","organizationId","vehicleId","eventId","latitude","longitude","observedAt")
 VALUES ('gps-a','a','vehicle-a','fixture-1',9.64,-13.58,CURRENT_TIMESTAMP);
 BEGIN
 INSERT INTO "GpsObservation" ("id","organizationId","vehicleId","eventId","latitude","longitude","observedAt")
 VALUES ('gps-duplicate','a','vehicle-a','fixture-1',9.64,-13.58,CURRENT_TIMESTAMP);
 RAISE EXCEPTION 'Duplicate GPS event accepted';
 EXCEPTION WHEN unique_violation THEN NULL;
 END;
 BEGIN
 INSERT INTO "GpsObservation" ("id","organizationId","vehicleId","eventId","latitude","longitude","observedAt")
 VALUES ('gps-cross','b','vehicle-a','fixture-2',9.64,-13.58,CURRENT_TIMESTAMP);
 RAISE EXCEPTION 'Cross-tenant GPS vehicle accepted';
 EXCEPTION WHEN foreign_key_violation THEN NULL;
 END;
 BEGIN
 UPDATE "GpsObservation" SET latitude=91 WHERE id='gps-a';
 RAISE EXCEPTION 'Invalid latitude accepted';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 BEGIN
 UPDATE "GpsObservation" SET "observedAt"="receivedAt"+INTERVAL '6 minutes' WHERE id='gps-a';
 RAISE EXCEPTION 'Future GPS observation accepted';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
END $gps_check$;
RESET ROLE;
DO $device_check$
BEGIN
 IF NOT has_table_privilege('gl_tenant', '"GpsDevice"', 'INSERT')
 OR has_table_privilege('gl_tenant', '"GpsDevice"', 'SELECT,UPDATE,DELETE')
 OR NOT has_column_privilege('gl_tenant', '"GpsDevice"', 'revokedAt', 'UPDATE')
 OR NOT has_column_privilege('gl_tenant', '"GpsDevice"', 'label', 'SELECT')
 OR has_column_privilege('gl_tenant', '"GpsDevice"', 'tokenHash', 'SELECT,UPDATE')
 OR has_table_privilege('gl_auth', '"GpsDevice"', 'SELECT,INSERT,UPDATE,DELETE') THEN
 RAISE EXCEPTION 'Dormant GPS credentials exposed';
 END IF;
 IF NOT EXISTS (SELECT FROM pg_class WHERE oid = '"GpsDevice"'::regclass AND relrowsecurity AND relforcerowsecurity) THEN
 RAISE EXCEPTION 'GPS device RLS missing';
 END IF;
 INSERT INTO "GpsDevice" ("id","organizationId","vehicleId","label","tokenHash","expiresAt")
 VALUES ('device-a','a','vehicle-a','Fixture',repeat('c',64),CURRENT_TIMESTAMP+INTERVAL '30 days');
 BEGIN
 INSERT INTO "GpsDevice" ("id","organizationId","vehicleId","label","tokenHash","expiresAt")
 VALUES ('device-duplicate','a','vehicle-a','Fixture',repeat('c',64),CURRENT_TIMESTAMP+INTERVAL '30 days');
 RAISE EXCEPTION 'Duplicate device digest accepted';
 EXCEPTION WHEN unique_violation THEN NULL;
 END;
 BEGIN
 INSERT INTO "GpsDevice" ("id","organizationId","vehicleId","label","tokenHash","expiresAt")
 VALUES ('device-cross','b','vehicle-a','Fixture',repeat('d',64),CURRENT_TIMESTAMP+INTERVAL '30 days');
 RAISE EXCEPTION 'Cross-tenant device accepted';
 EXCEPTION WHEN foreign_key_violation THEN NULL;
 END;
 BEGIN
 UPDATE "GpsDevice" SET "expiresAt"="createdAt" WHERE id='device-a';
 RAISE EXCEPTION 'Invalid device expiry accepted';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 BEGIN
 UPDATE "GpsDevice" SET "tokenHash"='plaintext' WHERE id='device-a';
 RAISE EXCEPTION 'Plaintext device token accepted';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
END $device_check$;
RESET ROLE;
DO $assignment_check$
BEGIN
 IF NOT has_table_privilege('gl_tenant', '"FleetAssignment"', 'SELECT')
 OR NOT has_table_privilege('gl_tenant', '"FleetAssignment"', 'INSERT')
 OR has_table_privilege('gl_tenant', '"FleetAssignment"', 'UPDATE,DELETE')
 OR has_table_privilege('gl_auth', '"FleetAssignment"', 'SELECT,INSERT,UPDATE,DELETE') THEN
 RAISE EXCEPTION 'Dormant fleet assignment exposed';
 END IF;
 IF NOT EXISTS (SELECT FROM pg_class WHERE oid='"FleetAssignment"'::regclass AND relrowsecurity AND relforcerowsecurity) THEN RAISE EXCEPTION 'Assignment RLS missing'; END IF;
 INSERT INTO "Driver" ("id","organizationId","employeeCode","displayName") VALUES ('assignment-driver-a','a','ASSIGN-A','Fixture A'),('assignment-driver-b','a','ASSIGN-B','Fixture B');
 INSERT INTO "FleetAssignment" ("id","organizationId","vehicleId","driverId","startsAt","endsAt") VALUES ('assignment-a','a','vehicle-a','assignment-driver-a','2026-12-06 08:00','2026-12-06 10:00');
 BEGIN
 INSERT INTO "FleetAssignment" ("id","organizationId","vehicleId","driverId","startsAt","endsAt") VALUES ('assignment-overlap','a','vehicle-a','assignment-driver-b','2026-12-06 09:00','2026-12-06 11:00');
 RAISE EXCEPTION 'Overlapping vehicle reservation accepted';
 EXCEPTION WHEN exclusion_violation THEN NULL;
 END;
 INSERT INTO "Vehicle" ("id","organizationId","registrationCountry","registration","normalizedRegistration","category","updatedAt") VALUES ('assignment-vehicle-a','a','GN','ASSIGN 001','ASSIGN001','truck',CURRENT_TIMESTAMP);
 BEGIN
 INSERT INTO "FleetAssignment" ("id","organizationId","vehicleId","driverId","startsAt","endsAt") VALUES ('assignment-driver-overlap','a','assignment-vehicle-a','assignment-driver-a','2026-12-06 09:00','2026-12-06 11:00');
 RAISE EXCEPTION 'Overlapping driver reservation accepted';
 EXCEPTION WHEN exclusion_violation THEN NULL;
 END;
 INSERT INTO "FleetAssignment" ("id","organizationId","vehicleId","driverId","startsAt","endsAt") VALUES ('assignment-adjacent','a','vehicle-a','assignment-driver-a','2026-12-06 10:00','2026-12-06 11:00');
 BEGIN
 INSERT INTO "FleetAssignment" ("id","organizationId","vehicleId","driverId","startsAt","endsAt") VALUES ('assignment-cross','b','vehicle-a','assignment-driver-a','2026-12-06 12:00','2026-12-06 13:00');
 RAISE EXCEPTION 'Cross-tenant reservation accepted';
 EXCEPTION WHEN foreign_key_violation THEN NULL;
 END;
END $assignment_check$;
RESET ROLE;
DO $fuel_check$
BEGIN
 IF NOT has_table_privilege('gl_tenant','"FuelEntry"','SELECT') OR NOT has_table_privilege('gl_tenant','"FuelEntry"','INSERT') OR has_table_privilege('gl_tenant','"FuelEntry"','UPDATE,DELETE') OR has_table_privilege('gl_auth','"FuelEntry"','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'Dormant fuel entries exposed'; END IF;
 IF NOT EXISTS (SELECT FROM pg_class WHERE oid='"FuelEntry"'::regclass AND relrowsecurity AND relforcerowsecurity) THEN RAISE EXCEPTION 'Fuel RLS missing'; END IF;
 INSERT INTO "FuelEntry" ("id","organizationId","vehicleId","eventId","volumeMl","amountMinor","currency","odometerKm","recordedAt") VALUES ('fuel-a','a','vehicle-a','fuel-001',50000,600000,'GNF',125000,CURRENT_TIMESTAMP);
 BEGIN
 INSERT INTO "FuelEntry" ("id","organizationId","vehicleId","eventId","volumeMl","amountMinor","currency","odometerKm","recordedAt") VALUES ('fuel-duplicate','a','vehicle-a','fuel-001',50000,600000,'GNF',125000,CURRENT_TIMESTAMP);
 RAISE EXCEPTION 'Duplicate fuel event accepted';
 EXCEPTION WHEN unique_violation THEN NULL;
 END;
 BEGIN
 INSERT INTO "FuelEntry" ("id","organizationId","vehicleId","eventId","volumeMl","amountMinor","currency","odometerKm","recordedAt") VALUES ('fuel-cross','b','vehicle-a','fuel-002',50000,600000,'GNF',125000,CURRENT_TIMESTAMP);
 RAISE EXCEPTION 'Cross-tenant fuel entry accepted';
 EXCEPTION WHEN foreign_key_violation THEN NULL;
 END;
 BEGIN
 UPDATE "FuelEntry" SET "volumeMl"=0 WHERE id='fuel-a';
 RAISE EXCEPTION 'Zero fuel volume accepted';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 BEGIN
 UPDATE "FuelEntry" SET "currency"='XXX' WHERE id='fuel-a';
 RAISE EXCEPTION 'Invalid currency accepted';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 BEGIN
 UPDATE "FuelEntry" SET "amountMinor"=-1 WHERE id='fuel-a';
 RAISE EXCEPTION 'Negative cost accepted';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 BEGIN
 UPDATE "FuelEntry" SET "recordedAt"="createdAt"+INTERVAL '6 minutes' WHERE id='fuel-a';
 RAISE EXCEPTION 'Future fuel entry accepted';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
END $fuel_check$;
RESET ROLE;
DO $maintenance_check$
BEGIN
 IF NOT has_table_privilege('gl_tenant','"MaintenanceRequest"','SELECT') OR NOT has_table_privilege('gl_tenant','"MaintenanceRequest"','INSERT') OR has_table_privilege('gl_tenant','"MaintenanceRequest"','UPDATE,DELETE') OR NOT has_column_privilege('gl_tenant','"MaintenanceRequest"','status','UPDATE') OR has_column_privilege('gl_tenant','"MaintenanceRequest"','summary','UPDATE') OR has_table_privilege('gl_auth','"MaintenanceRequest"','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'Dormant maintenance exposed'; END IF;
 IF NOT EXISTS (SELECT FROM pg_class WHERE oid='"MaintenanceRequest"'::regclass AND relrowsecurity AND relforcerowsecurity) THEN RAISE EXCEPTION 'Maintenance RLS missing'; END IF;
 INSERT INTO "MaintenanceRequest" ("id","organizationId","vehicleId","eventId","category","summary","scheduledAt","dueOdometerKm") VALUES ('maint-a','a','vehicle-a','maint-001','preventive','Fixture',CURRENT_TIMESTAMP,130000);
 BEGIN
 INSERT INTO "MaintenanceRequest" ("id","organizationId","vehicleId","eventId","category","summary","scheduledAt") VALUES ('maint-duplicate','a','vehicle-a','maint-001','preventive','Fixture',CURRENT_TIMESTAMP);
 RAISE EXCEPTION 'Duplicate maintenance event accepted';
 EXCEPTION WHEN unique_violation THEN NULL;
 END;
 BEGIN
 INSERT INTO "MaintenanceRequest" ("id","organizationId","vehicleId","eventId","category","summary","scheduledAt") VALUES ('maint-cross','b','vehicle-a','maint-002','preventive','Fixture',CURRENT_TIMESTAMP);
 RAISE EXCEPTION 'Cross-tenant maintenance accepted';
 EXCEPTION WHEN foreign_key_violation THEN NULL;
 END;
 BEGIN
 UPDATE "MaintenanceRequest" SET "status"='unknown' WHERE id='maint-a';
 RAISE EXCEPTION 'Unknown maintenance status accepted';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 BEGIN
 UPDATE "MaintenanceRequest" SET "dueOdometerKm"=-1 WHERE id='maint-a';
 RAISE EXCEPTION 'Negative maintenance mileage accepted';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 BEGIN
 UPDATE "MaintenanceRequest" SET "scheduledAt"="createdAt"+INTERVAL '367 days' WHERE id='maint-a';
 RAISE EXCEPTION 'Excessive maintenance schedule accepted';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 BEGIN
 UPDATE "MaintenanceRequest" SET "status"='completed',"version"=1 WHERE id='maint-a';
 RAISE EXCEPTION 'Invalid direct maintenance transition accepted';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 PERFORM set_config('gl.maintenance_actor',(SELECT "accountId" FROM "Membership" WHERE "organizationId"='a' AND active AND role IN ('admin','manager') LIMIT 1),true);
 UPDATE "MaintenanceRequest" SET "status"='in_progress',"version"=1 WHERE id='maint-a';
 BEGIN
 UPDATE "MaintenanceRequest" SET "status"='completed' WHERE id='maint-a';
 RAISE EXCEPTION 'Unversioned maintenance transition accepted';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 UPDATE "MaintenanceRequest" SET "status"='completed',"version"=2 WHERE id='maint-a';
 IF (SELECT count(*) FROM "MaintenanceTransitionEvent" WHERE "organizationId"='a' AND "requestId"='maint-a')<>2 THEN RAISE EXCEPTION 'Missing maintenance audit'; END IF;
 IF NOT has_table_privilege('gl_tenant','"MaintenanceTransitionEvent"','SELECT') OR has_table_privilege('gl_tenant','"MaintenanceTransitionEvent"','INSERT,UPDATE,DELETE') OR has_table_privilege('gl_auth','"MaintenanceTransitionEvent"','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'Audit exposed'; END IF;
END $maintenance_check$;
RESET ROLE;
DO $transport_check$
BEGIN
 IF NOT has_table_privilege('gl_tenant','"TransportOrder"','SELECT') OR NOT has_table_privilege('gl_tenant','"TransportOrder"','INSERT') OR has_table_privilege('gl_tenant','"TransportOrder"','UPDATE,DELETE') OR has_table_privilege('gl_auth','"TransportOrder"','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'Dormant transport storage exposed'; END IF;
 IF NOT EXISTS (SELECT FROM pg_class WHERE oid='"TransportOrder"'::regclass AND relrowsecurity AND relforcerowsecurity) THEN RAISE EXCEPTION 'Transport RLS missing'; END IF;
 INSERT INTO "Customer" ("id","organizationId","name") VALUES ('transport-customer-a','a','Transport fixture');
 INSERT INTO "TransportOrder" ("id","organizationId","customerId","eventId","origin","destination","pickupFrom","pickupUntil","deliveryUntil") VALUES ('transport-a','a','transport-customer-a','event-1','Conakry','Kankan','2026-12-08 08:00','2026-12-08 10:00','2026-12-09 18:00');
 BEGIN
 INSERT INTO "TransportOrder" ("id","organizationId","customerId","eventId","origin","destination","pickupFrom","pickupUntil","deliveryUntil") SELECT 'transport-cross','b',"customerId",'event-2',"origin","destination","pickupFrom","pickupUntil","deliveryUntil" FROM "TransportOrder" WHERE id='transport-a';
 RAISE EXCEPTION 'Cross-tenant customer accepted';
 EXCEPTION WHEN foreign_key_violation THEN NULL;
 END;
 BEGIN
 INSERT INTO "TransportOrder" ("id","organizationId","customerId","eventId","origin","destination","pickupFrom","pickupUntil","deliveryUntil") SELECT 'transport-duplicate',"organizationId","customerId","eventId","origin","destination","pickupFrom","pickupUntil","deliveryUntil" FROM "TransportOrder" WHERE id='transport-a';
 RAISE EXCEPTION 'Duplicate transport event accepted';
 EXCEPTION WHEN unique_violation THEN NULL;
 END;
 BEGIN
 UPDATE "TransportOrder" SET "deliveryUntil"="pickupFrom"-INTERVAL '1 hour' WHERE id='transport-a';
 RAISE EXCEPTION 'Invalid transport window accepted';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 BEGIN
 UPDATE "TransportOrder" SET "weightKg"=0 WHERE id='transport-a';
 RAISE EXCEPTION 'Invalid transport weight accepted';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 IF NOT EXISTS (SELECT FROM "TransportOrder" WHERE id='transport-a' AND status='draft' AND version=0) THEN RAISE EXCEPTION 'Invalid transport initial state'; END IF;
 IF NOT has_column_privilege('gl_tenant','"TransportOrder"','status','UPDATE') OR has_column_privilege('gl_tenant','"TransportOrder"','weightKg','UPDATE') THEN RAISE EXCEPTION 'Transport update scope invalid'; END IF;
 IF has_table_privilege('gl_tenant','"TransportTransitionEvent"','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('gl_auth','"TransportTransitionEvent"','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'Transport audit exposed'; END IF;
 PERFORM set_config('gl.transport_actor','u',true);
 BEGIN
 UPDATE "TransportOrder" SET status='planned',version=1 WHERE id='transport-a';
 RAISE EXCEPTION 'Premature planning accepted';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 UPDATE "TransportOrder" SET status='confirmed',version=1 WHERE id='transport-a';
 BEGIN
 UPDATE "TransportOrder" SET status='cancelled' WHERE id='transport-a';
 RAISE EXCEPTION 'Unversioned transport transition accepted';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 UPDATE "TransportOrder" SET status='cancelled',version=2 WHERE id='transport-a';
 IF (SELECT count(*) FROM "TransportTransitionEvent" WHERE "organizationId"='a' AND "orderId"='transport-a')<>2 THEN RAISE EXCEPTION 'Transport audit missing'; END IF;

END $transport_check$;
RESET ROLE;
DO $warehouse_check$
BEGIN
 IF NOT has_table_privilege('gl_tenant','"Warehouse"','SELECT') OR NOT has_table_privilege('gl_tenant','"Warehouse"','INSERT') OR has_table_privilege('gl_tenant','"Warehouse"','UPDATE,DELETE') OR has_table_privilege('gl_auth','"Warehouse"','SELECT,INSERT,UPDATE,DELETE') OR NOT has_table_privilege('gl_tenant','"WarehouseLocation"','SELECT') OR NOT has_table_privilege('gl_tenant','"WarehouseLocation"','INSERT') OR has_table_privilege('gl_tenant','"WarehouseLocation"','UPDATE,DELETE') OR has_table_privilege('gl_auth','"WarehouseLocation"','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'Dormant warehouse storage exposed'; END IF;
 IF (SELECT count(*) FROM pg_class WHERE oid IN ('"Warehouse"'::regclass,'"WarehouseLocation"'::regclass) AND relrowsecurity AND relforcerowsecurity)<>2 THEN RAISE EXCEPTION 'Warehouse RLS missing'; END IF;
 INSERT INTO "Warehouse" ("id","organizationId","code","name","country") VALUES ('warehouse-a','a','CKY-01','Fixture A','GN'),('warehouse-b','b','CKY-01','Fixture B','GN');
 INSERT INTO "WarehouseLocation" ("id","organizationId","warehouseId","code","name","kind") VALUES ('location-a','a','warehouse-a','STK-01','Storage','storage');
 BEGIN
 INSERT INTO "WarehouseLocation" ("id","organizationId","warehouseId","code","name","kind") VALUES ('location-cross','b','warehouse-a','STK-02','Storage','storage');
 RAISE EXCEPTION 'Cross-tenant warehouse location accepted';
 EXCEPTION WHEN foreign_key_violation THEN NULL;
 END;
 BEGIN
 INSERT INTO "Warehouse" ("id","organizationId","code","name","country") VALUES ('warehouse-dup','a','CKY-01','Duplicate','GN');
 RAISE EXCEPTION 'Duplicate warehouse code accepted';
 EXCEPTION WHEN unique_violation THEN NULL;
 END;
 BEGIN
 INSERT INTO "WarehouseLocation" ("id","organizationId","warehouseId","code","name","kind") VALUES ('location-dup','a','warehouse-a','STK-01','Duplicate','storage');
 RAISE EXCEPTION 'Duplicate location accepted';
 EXCEPTION WHEN unique_violation THEN NULL;
 END;
 BEGIN
 UPDATE "WarehouseLocation" SET kind='unknown' WHERE id='location-a';
 RAISE EXCEPTION 'Unknown location type accepted';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 BEGIN
 UPDATE "Warehouse" SET code='lowercase' WHERE id='warehouse-a';
 RAISE EXCEPTION 'Non-normalized warehouse code accepted';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
END $warehouse_check$;
RESET ROLE;
DO $stock_balance$
BEGIN
 IF NOT EXISTS (SELECT FROM pg_class WHERE oid='"StockBalance"'::regclass AND relrowsecurity AND relforcerowsecurity) THEN RAISE EXCEPTION 'Stock RLS missing'; END IF;
 IF has_table_privilege('gl_tenant','"StockBalance"','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('gl_auth','"StockBalance"','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'Dormant stock exposed'; END IF;
 INSERT INTO "StockBalance" ("organizationId","locationId","sku","quantity") VALUES ('a','location-a','SKU-1',10);
 BEGIN
 INSERT INTO "StockBalance" ("organizationId","locationId","sku") VALUES ('b','location-a','SKU-1');
 RAISE EXCEPTION 'Cross tenant stock accepted';
 EXCEPTION WHEN foreign_key_violation THEN NULL;
 END;
 BEGIN
 UPDATE "StockBalance" SET quantity=-1 WHERE "organizationId"='a';
 RAISE EXCEPTION 'Negative stock accepted';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 BEGIN
 INSERT INTO "StockBalance" ("organizationId","locationId","sku") VALUES ('a','location-a','SKU-1');
 RAISE EXCEPTION 'Duplicate stock accepted';
 EXCEPTION WHEN unique_violation THEN NULL;
 END;
END $stock_balance$;
RESET ROLE;
DO $stock_movement$
BEGIN
 IF NOT EXISTS (SELECT FROM pg_class WHERE oid='"StockMovement"'::regclass AND relrowsecurity AND relforcerowsecurity) THEN RAISE EXCEPTION 'Movement RLS missing'; END IF;
 IF has_table_privilege('gl_tenant','"StockMovement"','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('gl_auth','"StockMovement"','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'Movement exposed'; END IF;
 INSERT INTO "StockMovement" ("organizationId","eventId","sku","kind","quantity","destinationId","actorId") VALUES ('a','receipt-1','SKU-1','receipt',10,'location-a','u');
 BEGIN
 INSERT INTO "StockMovement" ("organizationId","eventId","sku","kind","quantity","destinationId","actorId") VALUES ('b','receipt-1','SKU-1','receipt',10,'location-a','u');
 RAISE EXCEPTION 'Cross tenant movement accepted';
 EXCEPTION WHEN foreign_key_violation THEN NULL;
 END;
 BEGIN
 INSERT INTO "StockMovement" ("organizationId","eventId","sku","kind","quantity","destinationId","actorId") VALUES ('a','receipt-1','SKU-1','receipt',10,'location-a','u');
 RAISE EXCEPTION 'Duplicate movement accepted';
 EXCEPTION WHEN unique_violation THEN NULL;
 END;
 BEGIN
 UPDATE "StockMovement" SET quantity=0 WHERE "organizationId"='a';
 RAISE EXCEPTION 'Zero movement accepted';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 BEGIN
 UPDATE "StockMovement" SET kind='transfer',"sourceId"="destinationId" WHERE "organizationId"='a';
 RAISE EXCEPTION 'Same-location transfer accepted';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
END $stock_movement$;
RESET ROLE;
DO $stock_apply$
BEGIN
 PERFORM set_config('gl.organization_id','a',true);
 PERFORM set_config('gl.portal_account_id','',true);
 PERFORM set_config('gl.collector_id','',true);
 PERFORM set_config('gl.warehouse_actor','u',true);
 IF public.gl_apply_stock('atomic-1','SKU-1','receipt',5,NULL,'location-a')<>'accepted' THEN RAISE EXCEPTION 'Receipt failed'; END IF;
 IF public.gl_apply_stock('atomic-1','SKU-1','receipt',5,NULL,'location-a')<>'duplicate' THEN RAISE EXCEPTION 'Replay failed'; END IF;
 IF public.gl_apply_stock('atomic-1','SKU-1','receipt',6,NULL,'location-a')<>'conflict' THEN RAISE EXCEPTION 'Divergent replay accepted'; END IF;
 IF public.gl_apply_stock('atomic-2','SKU-1','issue',16,'location-a',NULL)<>'insufficient_stock' THEN RAISE EXCEPTION 'Oversell accepted'; END IF;
 IF public.gl_apply_stock('atomic-3','SKU-1','issue',3,'location-a',NULL)<>'accepted' THEN RAISE EXCEPTION 'Issue failed'; END IF;
 IF (SELECT quantity FROM "StockBalance" WHERE "organizationId"='a' AND "locationId"='location-a' AND sku='SKU-1')<>12 THEN RAISE EXCEPTION 'Wrong balance'; END IF;
 IF (SELECT count(*) FROM "StockMovement" WHERE "organizationId"='a' AND "eventId" LIKE 'atomic-%')<>2 THEN RAISE EXCEPTION 'Wrong journal'; END IF;
 IF NOT has_function_privilege('gl_tenant','public.gl_apply_stock(text,text,text,integer,text,text)','EXECUTE') OR has_function_privilege('gl_auth','public.gl_apply_stock(text,text,text,integer,text,text)','EXECUTE') THEN RAISE EXCEPTION 'Wrong stock function privileges'; END IF;
END $stock_apply$;
SET LOCAL ROLE gl_tenant;
DO $stock_runtime$
BEGIN
 PERFORM set_config('gl.organization_id','a',true);
 PERFORM set_config('gl.warehouse_actor','u',true);
 IF public.gl_apply_stock('runtime-1','SKU-1','receipt',2,NULL,'location-a')<>'accepted' THEN RAISE EXCEPTION 'Runtime receipt failed'; END IF;
 IF public.gl_apply_stock('runtime-1','SKU-1','receipt',2,NULL,'location-a')<>'duplicate' THEN RAISE EXCEPTION 'Runtime replay failed'; END IF;
 PERFORM set_config('gl.organization_id','b',true);
 IF public.gl_apply_stock('runtime-2','SKU-1','receipt',2,NULL,'location-a') NOT IN ('forbidden','not_found') THEN RAISE EXCEPTION 'Cross tenant stock write'; END IF;
 PERFORM set_config('gl.organization_id','a',true);
 PERFORM set_config('gl.warehouse_actor','',true);
 IF public.gl_apply_stock('runtime-3','SKU-1','receipt',2,NULL,'location-a')<>'forbidden' THEN RAISE EXCEPTION 'Missing actor accepted'; END IF;
END $stock_runtime$;
RESET ROLE;
ROLLBACK;
