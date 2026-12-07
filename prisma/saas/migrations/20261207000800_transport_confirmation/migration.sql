-- Only confirmation and cancellation before dispatch are enabled in this increment.
ALTER TABLE "TransportOrder" ADD CONSTRAINT "TransportOrder_org_id_key" UNIQUE ("organizationId","id");
CREATE TABLE "TransportTransitionEvent" (
 "organizationId" TEXT NOT NULL, "orderId" TEXT NOT NULL,
 "version" INTEGER NOT NULL CHECK ("version">0),
 "actorId" TEXT NOT NULL, "previousStatus" TEXT NOT NULL, "newStatus" TEXT NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT (statement_timestamp() AT TIME ZONE 'UTC'),
 PRIMARY KEY ("organizationId","orderId","version"),
 FOREIGN KEY ("organizationId","orderId") REFERENCES "TransportOrder"("organizationId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CHECK (("previousStatus"='draft' AND "newStatus" IN ('confirmed','cancelled')) OR ("previousStatus"='confirmed' AND "newStatus"='cancelled'))
);
REVOKE ALL ON "TransportTransitionEvent" FROM PUBLIC,gl_auth,gl_tenant;
ALTER TABLE "TransportTransitionEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TransportTransitionEvent" FORCE ROW LEVEL SECURITY;
CREATE POLICY transport_update ON "TransportOrder" FOR UPDATE TO gl_tenant USING (
 "organizationId"=NULLIF(current_setting('gl.organization_id',true),'')
 AND NULLIF(current_setting('gl.portal_account_id',true),'') IS NULL
 AND NULLIF(current_setting('gl.collector_id',true),'') IS NULL
 AND EXISTS (SELECT 1 FROM "Membership" m WHERE m."organizationId"="TransportOrder"."organizationId" AND m."accountId"=NULLIF(current_setting('gl.transport_actor',true),'') AND m.active AND m.role IN ('admin','manager'))
) WITH CHECK (
 "organizationId"=NULLIF(current_setting('gl.organization_id',true),'')
 AND NULLIF(current_setting('gl.portal_account_id',true),'') IS NULL
 AND NULLIF(current_setting('gl.collector_id',true),'') IS NULL
 AND EXISTS (SELECT 1 FROM "Membership" m WHERE m."organizationId"="TransportOrder"."organizationId" AND m."accountId"=NULLIF(current_setting('gl.transport_actor',true),'') AND m.active AND m.role IN ('admin','manager'))
);
GRANT UPDATE ("status","version") ON "TransportOrder" TO gl_tenant;
CREATE FUNCTION public.gl_record_transport_transition() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $audit$
DECLARE actor text := NULLIF(current_setting('gl.transport_actor',true),'');
BEGIN
 IF NEW.version::bigint<>OLD.version::bigint+1 OR NOT ((OLD.status='draft' AND NEW.status IN ('confirmed','cancelled')) OR (OLD.status='confirmed' AND NEW.status='cancelled')) THEN
  RAISE EXCEPTION 'Invalid or unavailable transport transition' USING ERRCODE='23514';
 END IF;
 IF actor IS NULL OR NOT EXISTS (SELECT 1 FROM public."Membership" m WHERE m."organizationId"=NEW."organizationId" AND m."accountId"=actor AND m.active AND m.role IN ('admin','manager')) THEN
  RAISE EXCEPTION 'Transport audit actor required' USING ERRCODE='42501';
 END IF;
 INSERT INTO public."TransportTransitionEvent" ("organizationId","orderId","version","actorId","previousStatus","newStatus") VALUES (NEW."organizationId",NEW.id,NEW.version,actor,OLD.status,NEW.status);
 RETURN NEW;
END $audit$;
REVOKE ALL ON FUNCTION public.gl_record_transport_transition() FROM PUBLIC,gl_auth,gl_tenant;
CREATE TRIGGER transport_transition_audit AFTER UPDATE OF status,version ON "TransportOrder" FOR EACH ROW EXECUTE FUNCTION public.gl_record_transport_transition();
