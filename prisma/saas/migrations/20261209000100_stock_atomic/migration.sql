-- Apply movement and journal as one atomic statement. No runtime table writes.
CREATE FUNCTION public.gl_apply_stock(p_event text,p_sku text,p_kind text,p_qty integer,p_source text,p_destination text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $stock$
DECLARE org text:=NULLIF(current_setting('gl.organization_id',true),'');
 actor text:=NULLIF(current_setting('gl.warehouse_actor',true),'');
 old_row public."StockMovement"%ROWTYPE;
 loc text;
BEGIN
 IF org IS NULL OR actor IS NULL OR NULLIF(current_setting('gl.portal_account_id',true),'') IS NOT NULL OR NULLIF(current_setting('gl.collector_id',true),'') IS NOT NULL OR NOT EXISTS (SELECT 1 FROM public."Membership" m WHERE m."organizationId"=org AND m."accountId"=actor AND m.active AND m.role IN ('admin','manager')) THEN
  RETURN 'forbidden';
 END IF;
 IF p_event IS NULL OR p_event !~ '^[A-Za-z0-9._:-]{1,128}$' OR p_sku IS NULL OR p_sku !~ '^[A-Za-z0-9_-]{1,128}$' OR p_qty IS NULL OR p_qty<=0 OR p_kind IS NULL OR NOT (
 (p_kind='receipt' AND p_source IS NULL AND p_destination IS NOT NULL) OR
 (p_kind='issue' AND p_source IS NOT NULL AND p_destination IS NULL) OR
 (p_kind='transfer' AND p_source IS NOT NULL AND p_destination IS NOT NULL AND p_source<>p_destination)) THEN RETURN 'invalid'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(jsonb_build_array('stock-event',org,p_event)::text,0));
 SELECT * INTO old_row FROM public."StockMovement" WHERE "organizationId"=org AND "eventId"=p_event;
 IF FOUND THEN
  IF old_row."sku"=p_sku AND old_row.kind=p_kind AND old_row.quantity=p_qty AND old_row."sourceId" IS NOT DISTINCT FROM p_source AND old_row."destinationId" IS NOT DISTINCT FROM p_destination THEN RETURN 'duplicate'; END IF;
  RETURN 'conflict';
 END IF;
 FOR loc IN SELECT DISTINCT x FROM unnest(ARRAY[p_source,p_destination]) AS t(x) WHERE x IS NOT NULL ORDER BY x LOOP
  IF NOT EXISTS (SELECT 1 FROM public."WarehouseLocation" WHERE "organizationId"=org AND id=loc) THEN RETURN 'not_found'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(jsonb_build_array('stock-balance',org,loc,p_sku)::text,0));
 END LOOP;
 IF p_source IS NOT NULL AND COALESCE((SELECT quantity FROM public."StockBalance" WHERE "organizationId"=org AND "locationId"=p_source AND sku=p_sku),0)<p_qty THEN RETURN 'insufficient_stock'; END IF;
 IF p_destination IS NOT NULL AND COALESCE((SELECT quantity FROM public."StockBalance" WHERE "organizationId"=org AND "locationId"=p_destination AND sku=p_sku),0)>9223372036854775807::bigint-p_qty THEN RETURN 'overflow'; END IF;
 IF p_source IS NOT NULL THEN UPDATE public."StockBalance" SET quantity=quantity-p_qty WHERE "organizationId"=org AND "locationId"=p_source AND sku=p_sku; END IF;
 IF p_destination IS NOT NULL THEN INSERT INTO public."StockBalance" ("organizationId","locationId",sku,quantity) VALUES (org,p_destination,p_sku,p_qty) ON CONFLICT ("organizationId","locationId",sku) DO UPDATE SET quantity=public."StockBalance".quantity+EXCLUDED.quantity; END IF;
 INSERT INTO public."StockMovement" ("organizationId","eventId",sku,kind,quantity,"sourceId","destinationId","actorId") VALUES (org,p_event,p_sku,p_kind,p_qty,p_source,p_destination,actor);
 RETURN 'accepted';
END $stock$;
REVOKE ALL ON FUNCTION public.gl_apply_stock(text,text,text,integer,text,text) FROM PUBLIC,gl_auth,gl_tenant;
-- Keep dormant until runtime access and concurrency qualification are added.
