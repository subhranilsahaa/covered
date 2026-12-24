-- A Master Admin is bootstrapped explicitly by the DB owner; never auto-promote.
-- Delegated admins cannot grant roles, alter master access, or suspend other staff.
BEGIN;
ALTER TABLE covered.admins ADD COLUMN role text NOT NULL DEFAULT 'admin' CHECK (role IN ('master','admin'));
CREATE UNIQUE INDEX covered_one_master ON covered.admins(role) WHERE role='master';
CREATE TABLE covered.bans (
  user_id text PRIMARY KEY REFERENCES covered.profiles(user_id) ON DELETE CASCADE,
  banned_by text NOT NULL REFERENCES covered.profiles(user_id) ON DELETE RESTRICT,
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 1 AND 500),
  banned_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE covered.moderation_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id text NOT NULL REFERENCES covered.profiles(user_id) ON DELETE RESTRICT,
  target text NOT NULL,
  action text NOT NULL CHECK(action IN ('promote','demote','ban','unban','hide_post','restore_post','hide_comment','restore_comment','dismiss_report')),
  reason text NOT NULL CHECK(length(reason)<=500),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX mod_actions_date ON covered.moderation_actions(created_at DESC);
REVOKE ALL ON covered.bans,covered.moderation_actions FROM PUBLIC;

CREATE FUNCTION covered.staff_role(actor text) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,covered AS $$
SELECT COALESCE((SELECT a.role FROM covered.admins a WHERE a.user_id=actor AND left(actor,4)<>'key_' AND NOT EXISTS(SELECT 1 FROM covered.bans b WHERE b.user_id=actor)),'student');
$$;

CREATE FUNCTION covered.change_admin_role(actor text,target_user text,promote boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,covered AS $$
DECLARE target_role text;
BEGIN
  IF covered.staff_role(actor)<>'master' THEN RAISE EXCEPTION 'Master Admin required' USING ERRCODE='42501'; END IF;
  IF target_user=actor OR left(target_user,4)='key_' THEN RAISE EXCEPTION 'Cannot change this account role' USING ERRCODE='42501'; END IF;
  IF NOT EXISTS(SELECT 1 FROM covered.profiles p WHERE user_id=target_user AND onboarding_complete) THEN RAISE EXCEPTION 'Account not found or not set up' USING ERRCODE='P0002'; END IF;
  SELECT role INTO target_role FROM covered.admins WHERE user_id=target_user FOR UPDATE;
  IF target_role='master' THEN RAISE EXCEPTION 'Master is protected' USING ERRCODE='42501'; END IF;
  IF promote THEN
    IF EXISTS(SELECT 1 FROM covered.bans WHERE user_id=target_user) THEN RAISE EXCEPTION 'Banned account' USING ERRCODE='22023'; END IF;
    INSERT INTO covered.admins(user_id,role) VALUES(target_user,'admin') ON CONFLICT(user_id) DO NOTHING;
  ELSE
    DELETE FROM covered.admins WHERE user_id=target_user AND role='admin';
  END IF;
  INSERT INTO covered.moderation_actions(actor_id,target,action,reason)
  VALUES(actor,target_user,CASE WHEN promote THEN 'promote' ELSE 'demote' END,'');
END $$;

CREATE FUNCTION covered.change_ban(actor text,target_user text,ban boolean,why text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,covered AS $$
DECLARE actor_role text; target_role text;
BEGIN
  actor_role:=covered.staff_role(actor);
  IF actor_role='student' OR actor=target_user THEN RAISE EXCEPTION 'Not allowed' USING ERRCODE='42501'; END IF;
  IF NOT EXISTS(SELECT 1 FROM covered.profiles WHERE user_id=target_user) THEN RAISE EXCEPTION 'Account not found' USING ERRCODE='P0002'; END IF;
  SELECT role INTO target_role FROM covered.admins WHERE user_id=target_user FOR UPDATE;
  IF target_role='master' OR (target_role='admin' AND actor_role<>'master') THEN RAISE EXCEPTION 'Staff account is protected' USING ERRCODE='42501'; END IF;
  IF ban THEN
    IF length(btrim(why)) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Ban reason required' USING ERRCODE='22023'; END IF;
    INSERT INTO covered.bans(user_id,banned_by,reason) VALUES(target_user,actor,why)
    ON CONFLICT(user_id) DO UPDATE SET banned_by=EXCLUDED.banned_by,reason=EXCLUDED.reason,banned_at=now();
  ELSE
    DELETE FROM covered.bans WHERE user_id=target_user;
  END IF;
  INSERT INTO covered.moderation_actions(actor_id,target,action,reason)
  VALUES(actor,target_user,CASE WHEN ban THEN 'ban' ELSE 'unban' END,why);
END $$;

CREATE FUNCTION covered.moderate_content(actor text,kind text,content_id uuid,hide boolean,why text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,covered AS $$
DECLARE actor_role text; author text; author_role text; current_status text;
BEGIN
  actor_role:=covered.staff_role(actor);
  IF actor_role='student' THEN RAISE EXCEPTION 'Administrator required' USING ERRCODE='42501'; END IF;
  IF length(btrim(why)) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Moderation reason required' USING ERRCODE='22023'; END IF;
  IF kind='post' THEN
    SELECT author_id,status INTO author,current_status FROM covered.posts WHERE id=content_id FOR UPDATE;
  ELSIF kind='comment' THEN
    SELECT author_id,status INTO author,current_status FROM covered.comments WHERE id=content_id FOR UPDATE;
  ELSE RAISE EXCEPTION 'Invalid content type' USING ERRCODE='22023'; END IF;
  IF author IS NULL OR current_status='archived' THEN RAISE EXCEPTION 'Content not found or archived by its author' USING ERRCODE='P0002'; END IF;
  SELECT role INTO author_role FROM covered.admins WHERE user_id=author;
  IF actor_role<>'master' AND author_role IS NOT NULL AND author<>actor THEN RAISE EXCEPTION 'Staff content is protected' USING ERRCODE='42501'; END IF;
  IF kind='post' THEN
    UPDATE covered.posts SET status=CASE WHEN hide THEN 'hidden' ELSE 'published' END WHERE id=content_id;
  ELSE
    UPDATE covered.comments SET status=CASE WHEN hide THEN 'hidden' ELSE 'published' END WHERE id=content_id;
  END IF;
  INSERT INTO covered.moderation_actions(actor_id,target,action,reason)
  VALUES(actor,content_id::text,(CASE WHEN hide THEN 'hide_' ELSE 'restore_' END)||kind,why);
END $$;

CREATE FUNCTION covered.resolve_report(actor text,report_id uuid,hide boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,covered AS $$
DECLARE report covered.reports%ROWTYPE;
BEGIN
  IF covered.staff_role(actor)='student' THEN RAISE EXCEPTION 'Administrator required' USING ERRCODE='42501'; END IF;
  SELECT * INTO report FROM covered.reports WHERE id=report_id AND status='open' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Report not found' USING ERRCODE='P0002'; END IF;
  IF hide THEN
    PERFORM covered.moderate_content(actor,CASE WHEN report.comment_id IS NULL THEN 'post' ELSE 'comment' END,COALESCE(report.comment_id,report.post_id),true,report.reason);
  ELSE
    INSERT INTO covered.moderation_actions(actor_id,target,action,reason) VALUES(actor,report_id::text,'dismiss_report',report.reason);
  END IF;
  UPDATE covered.reports SET status=CASE WHEN hide THEN 'resolved' ELSE 'dismissed' END WHERE id=report_id;
END $$;

REVOKE ALL ON FUNCTION covered.staff_role(text),covered.change_admin_role(text,text,boolean),covered.change_ban(text,text,boolean,text),covered.moderate_content(text,text,uuid,boolean,text),covered.resolve_report(text,uuid,boolean) FROM PUBLIC;
COMMIT;
