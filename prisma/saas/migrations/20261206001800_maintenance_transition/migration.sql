CREATE POLICY maintenance_update ON "MaintenanceRequest" FOR UPDATE TO gl_tenant
 USING ("organizationId"=NULLIF(current_setting('gl.organization_id',true),'')
 AND NULLIF(current_setting('gl.portal_account_id',true),'') IS NULL
 AND NULLIF(current_setting('gl.collector_id',true),'') IS NULL
 AND EXISTS (SELECT 1 FROM "Membership" m WHERE m."organizationId"="MaintenanceRequest"."organizationId" AND m."accountId"=NULLIF(current_setting('gl.maintenance_actor',true),'') AND m.active AND m.role IN ('admin','manager')))
 WITH CHECK ("organizationId"=NULLIF(current_setting('gl.organization_id',true),'')
 AND NULLIF(current_setting('gl.portal_account_id',true),'') IS NULL
 AND NULLIF(current_setting('gl.collector_id',true),'') IS NULL
 AND EXISTS (SELECT 1 FROM "Membership" m WHERE m."organizationId"="MaintenanceRequest"."organizationId" AND m."accountId"=NULLIF(current_setting('gl.maintenance_actor',true),'') AND m.active AND m.role IN ('admin','manager')));
GRANT UPDATE ("status","version") ON "MaintenanceRequest" TO gl_tenant;
CREATE FUNCTION public.gl_maintenance_transition_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $guard$
BEGIN
 IF NEW.version::bigint<>OLD.version::bigint+1 OR NOT (
 (OLD.status='planned' AND NEW.status IN ('in_progress','cancelled')) OR
 (OLD.status='in_progress' AND NEW.status IN ('completed','cancelled'))
 ) THEN RAISE EXCEPTION 'Invalid maintenance transition' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $guard$;
CREATE TRIGGER maintenance_transition_guard BEFORE UPDATE ON "MaintenanceRequest" FOR EACH ROW EXECUTE FUNCTION public.gl_maintenance_transition_guard();
