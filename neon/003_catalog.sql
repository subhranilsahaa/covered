BEGIN;
-- Optimistic catalog revision; all catalog changes run in a single transaction.
CREATE FUNCTION covered.claim_catalog_revision(expected integer) RETURNS integer
LANGUAGE plpgsql SET search_path=pg_catalog,covered AS $$
DECLARE next_revision integer;
BEGIN
  UPDATE covered.settings SET value=to_jsonb(expected+1)
  WHERE key='catalog_revision' AND value=to_jsonb(expected)
  RETURNING (value #>> '{}')::integer INTO next_revision;
  IF next_revision IS NULL THEN
    RAISE EXCEPTION 'Catalog revision conflict' USING ERRCODE='40001';
  END IF;
  RETURN next_revision;
END $$;
REVOKE ALL ON FUNCTION covered.claim_catalog_revision(integer) FROM PUBLIC;
COMMIT;
