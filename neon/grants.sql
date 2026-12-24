-- Run as migration owner after 001_core.sql and 002_application.sql.
-- Create a NON-owner, NOINHERIT application login in Neon first, named covered_app.
-- Do not use the project owner or grant membership in neon_superuser.
GRANT USAGE ON SCHEMA covered TO covered_app;
GRANT SELECT ON ALL TABLES IN SCHEMA covered TO covered_app;
GRANT INSERT,UPDATE ON covered.profiles,covered.private_workspace,covered.rate_limits TO covered_app;
GRANT INSERT,DELETE ON covered.progress,covered.follows,covered.reactions,covered.blocks TO covered_app;
GRANT INSERT,UPDATE,DELETE ON covered.resource_progress TO covered_app;
GRANT INSERT,UPDATE ON covered.posts,covered.comments,covered.reports TO covered_app;
GRANT INSERT,UPDATE ON covered.colleges,covered.curricula,covered.subjects,covered.modules,covered.topics,covered.resources TO covered_app;
GRANT INSERT,DELETE ON covered.resource_topics TO covered_app;
GRANT UPDATE(value) ON covered.settings TO covered_app;
-- No direct mutation of admins or xp_events, no schema ownership, no DDL.
GRANT EXECUTE ON FUNCTION covered.claim_catalog_revision(integer) TO covered_app;
GRANT EXECUTE ON FUNCTION covered.validate_progress() TO covered_app;
GRANT INSERT ON covered.settings TO covered_app;
-- JSON key hashes and short-lived sessions, no access to Neon Auth's schema.
GRANT INSERT ON covered.key_accounts TO covered_app;
GRANT INSERT,DELETE ON covered.key_sessions TO covered_app;
GRANT INSERT,UPDATE,DELETE ON covered.key_auth_limits TO covered_app;
-- Role changes, bans, and moderation only through protected, audited functions.
GRANT EXECUTE ON FUNCTION covered.staff_role(text),covered.change_admin_role(text,text,boolean),covered.change_ban(text,text,boolean,text),covered.moderate_content(text,text,uuid,boolean,text),covered.resolve_report(text,uuid,boolean) TO covered_app;
-- Each student has one up/down vote per post; only the direction can be changed.
GRANT UPDATE(vote) ON covered.reactions TO covered_app;
