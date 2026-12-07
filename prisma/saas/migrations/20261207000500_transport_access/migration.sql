CREATE POLICY transport_read ON "TransportOrder" FOR SELECT TO gl_tenant USING (
 "organizationId"=NULLIF(current_setting('gl.organization_id',true),'')
 AND NULLIF(current_setting('gl.portal_account_id',true),'') IS NULL
 AND NULLIF(current_setting('gl.collector_id',true),'') IS NULL
 AND EXISTS (SELECT 1 FROM "Membership" m WHERE m."organizationId"="TransportOrder"."organizationId" AND m."accountId"=NULLIF(current_setting('gl.transport_actor',true),'') AND m.active AND m.role IN ('admin','manager'))
);
CREATE POLICY transport_create ON "TransportOrder" FOR INSERT TO gl_tenant WITH CHECK (
 "organizationId"=NULLIF(current_setting('gl.organization_id',true),'')
 AND NULLIF(current_setting('gl.portal_account_id',true),'') IS NULL
 AND NULLIF(current_setting('gl.collector_id',true),'') IS NULL
 AND status='draft' AND version=0
 AND EXISTS (SELECT 1 FROM "Membership" m WHERE m."organizationId"="TransportOrder"."organizationId" AND m."accountId"=NULLIF(current_setting('gl.transport_actor',true),'') AND m.active AND m.role IN ('admin','manager'))
);
GRANT SELECT, INSERT ON "TransportOrder" TO gl_tenant;
