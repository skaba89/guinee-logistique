ALTER TABLE "VehicleEvent" DROP CONSTRAINT "VehicleEvent_action_check";
ALTER TABLE "VehicleEvent" ADD CONSTRAINT "VehicleEvent_action_check" CHECK ("action" IN ('created','status_changed'));
ALTER TABLE "VehicleEvent" ADD COLUMN "previousStatus" "VehicleStatus", ADD COLUMN "newStatus" "VehicleStatus";
ALTER TABLE "VehicleEvent" ADD CONSTRAINT "VehicleEvent_status_check" CHECK (
 ("action"='created' AND "previousStatus" IS NULL AND "newStatus" IS NULL) OR
 ("action"='status_changed' AND "previousStatus" IS NOT NULL AND "newStatus" IS NOT NULL AND "previousStatus"<>"newStatus")
);
CREATE POLICY vehicle_status_update ON "Vehicle" FOR UPDATE TO gl_tenant
 USING ("organizationId"=NULLIF(current_setting('gl.organization_id',true),'')
 AND NULLIF(current_setting('gl.portal_account_id',true),'') IS NULL
 AND NULLIF(current_setting('gl.collector_id',true),'') IS NULL
 AND EXISTS (SELECT 1 FROM "Membership" m WHERE m."organizationId"="Vehicle"."organizationId" AND m."accountId"=NULLIF(current_setting('gl.vehicle_actor',true),'') AND m.active AND m.role IN ('admin','manager')))
 WITH CHECK ("organizationId"=NULLIF(current_setting('gl.organization_id',true),'')
 AND NULLIF(current_setting('gl.portal_account_id',true),'') IS NULL
 AND NULLIF(current_setting('gl.collector_id',true),'') IS NULL
 AND EXISTS (SELECT 1 FROM "Membership" m WHERE m."organizationId"="Vehicle"."organizationId" AND m."accountId"=NULLIF(current_setting('gl.vehicle_actor',true),'') AND m.active AND m.role IN ('admin','manager')));
GRANT UPDATE ("status","version","updatedAt") ON "Vehicle" TO gl_tenant;
