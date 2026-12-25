-- Invalidate any administrator snapshot fetched before JU Mechanical Engineering was imported.
UPDATE covered.settings
SET value=to_jsonb((value #>> '{}')::integer+1)
WHERE key='catalog_revision'
AND NOT EXISTS (SELECT 1 FROM covered.settings WHERE key='ju_mechanical_2025_import_v1');
-- statement
INSERT INTO covered.settings(key,value) VALUES ('ju_mechanical_2025_import_v1','true') ON CONFLICT(key) DO NOTHING;
