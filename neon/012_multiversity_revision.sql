-- Invalidate pre-import administrator snapshots once.
UPDATE covered.settings
SET value=to_jsonb((value #>> '{}')::integer+1)
WHERE key='catalog_revision'
AND NOT EXISTS (SELECT 1 FROM covered.settings WHERE key='multiversity_import_v1');
INSERT INTO covered.settings(key,value) VALUES ('multiversity_import_v1','true') ON CONFLICT(key) DO NOTHING;
