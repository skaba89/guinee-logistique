-- Audit future transitions without fabricating historical events.
ALTER TABLE "MaintenanceRequest" ADD CONSTRAINT "MaintenanceRequest_org_id_key" UNIQUE ("organizationId","id");
CREATE TABLE "MaintenanceTransitionEvent" (
 "organizationId" TEXT NOT NULL,
 "requestId" TEXT NOT NULL,
 "version" INTEGER NOT NULL CHECK ("version">0),
 "actorId" TEXT NOT NULL,
 "previousStatus" TEXT NOT NULL,
 "newStatus" TEXT NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT (statement_timestamp() AT TIME ZONE 'UTC'),
 PRIMARY KEY ("organizationId","requestId","version"),
 FOREIGN KEY ("organizationId","requestId") REFERENCES "MaintenanceRequest"("organizationId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CHECK (("previousStatus"='planned' AND "newStatus" IN ('in_progress','cancelled')) OR ("previousStatus"='in_progress' AND "newStatus" IN ('completed','cancelled')))
);
REVOKE ALL ON "MaintenanceTransitionEvent" FROM PUBLIC, gl_auth, gl_tenant;
ALTER TABLE "MaintenanceTransitionEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MaintenanceTransitionEvent" FORCE ROW LEVEL SECURITY;
-- The migration owner must be trusted and capable of writing through forced RLS.
CREATE FUNCTION public.gl_record_maintenance_transition() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $audit$
DECLARE actor text := NULLIF(current_setting('gl.maintenance_actor',true),'');
BEGIN
 IF actor IS NULL OR NOT EXISTS (SELECT 1 FROM public."Membership" m WHERE m."organizationId"=NEW."organizationId" AND m."accountId"=actor AND m.active AND m.role IN ('admin','manager')) THEN
  RAISE EXCEPTION 'Maintenance audit actor required' USING ERRCODE='42501';
 END IF;
 INSERT INTO public."MaintenanceTransitionEvent" ("organizationId","requestId","version","actorId","previousStatus","newStatus") VALUES (NEW."organizationId",NEW.id,NEW.version,actor,OLD.status,NEW.status);
 RETURN NEW;
END $audit$;
REVOKE ALL ON FUNCTION public.gl_record_maintenance_transition() FROM PUBLIC, gl_auth, gl_tenant;
CREATE TRIGGER maintenance_transition_audit AFTER UPDATE ON "MaintenanceRequest" FOR EACH ROW EXECUTE FUNCTION public.gl_record_maintenance_transition();
