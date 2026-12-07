-- Restricted interface: token digest is supplied by the server, never a tenant identifier.
-- The migration owner must be a trusted database administrator with BYPASSRLS.
CREATE OR REPLACE FUNCTION public.gl_ingest_gps(
 p_digest text, p_id text, p_event text, p_lat double precision, p_lon double precision,
 p_observed timestamp(3), p_received timestamp(3), p_accuracy double precision,
 p_speed double precision, p_heading double precision
) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
AS $gps$
DECLARE
 d record;
 n integer;
 received_utc timestamp(3) := statement_timestamp() AT TIME ZONE 'UTC';
BEGIN
 IF p_digest IS NULL OR p_digest !~ '^[0-9a-f]{64}$' THEN RETURN 'unauthorized'; END IF;
 IF p_observed IS NULL OR NOT isfinite(p_observed) OR p_observed < received_utc - INTERVAL '7 days' OR p_observed > received_utc + INTERVAL '5 minutes' THEN RETURN 'invalid'; END IF;
 SELECT g."organizationId",g."vehicleId",g."revokedAt",g."expiresAt"
 INTO d FROM public."GpsDevice" g WHERE g."tokenHash"=p_digest FOR UPDATE;
 IF NOT FOUND OR d."revokedAt" IS NOT NULL OR d."expiresAt"<=statement_timestamp() THEN RETURN 'unauthorized'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public."Vehicle" v WHERE v."organizationId"=d."organizationId" AND v.id=d."vehicleId" AND v.status<>'inactive') THEN RETURN 'unauthorized'; END IF;
 INSERT INTO public."GpsObservation" ("id","organizationId","vehicleId","eventId","latitude","longitude","observedAt","receivedAt","accuracyMeters","speedKmh","heading")
 VALUES (p_id,d."organizationId",d."vehicleId",p_event,p_lat,p_lon,p_observed,received_utc,p_accuracy,p_speed,p_heading)
 ON CONFLICT ("organizationId","vehicleId","eventId") DO NOTHING;
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n=1 THEN RETURN 'accepted'; END IF;
 IF EXISTS (SELECT 1 FROM public."GpsObservation" o WHERE o."organizationId"=d."organizationId" AND o."vehicleId"=d."vehicleId" AND o."eventId"=p_event AND o."latitude"=p_lat AND o."longitude"=p_lon AND o."observedAt"=p_observed AND o."accuracyMeters" IS NOT DISTINCT FROM p_accuracy AND o."speedKmh" IS NOT DISTINCT FROM p_speed AND o."heading" IS NOT DISTINCT FROM p_heading) THEN RETURN 'duplicate'; END IF;
 RETURN 'conflict';
END
$gps$;
REVOKE ALL ON FUNCTION public.gl_ingest_gps(text,text,text,double precision,double precision,timestamp,timestamp,double precision,double precision,double precision) FROM PUBLIC, gl_auth, gl_tenant;
GRANT EXECUTE ON FUNCTION public.gl_ingest_gps(text,text,text,double precision,double precision,timestamp,timestamp,double precision,double precision,double precision) TO gl_tenant;
