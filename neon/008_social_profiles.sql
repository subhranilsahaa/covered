-- Stable public student IDs; existing generated handles are retained as IDs.
ALTER TABLE covered.profiles ADD COLUMN student_id text;
-- statement
UPDATE covered.profiles SET student_id=CASE WHEN username ~ '^student_[0-9a-f]{16}$' THEN username ELSE 'student_'||left(replace(gen_random_uuid()::text,'-',''),16) END;
-- statement
ALTER TABLE covered.profiles ALTER COLUMN student_id SET NOT NULL, ALTER COLUMN student_id SET DEFAULT ('student_'||left(replace(gen_random_uuid()::text,'-',''),16)), ADD CONSTRAINT profile_student_id_unique UNIQUE(student_id), ADD COLUMN private_account boolean NOT NULL DEFAULT false, ADD COLUMN share_activity boolean NOT NULL DEFAULT false, ADD COLUMN allow_messages boolean NOT NULL DEFAULT true;
-- statement
ALTER TABLE covered.follows ADD COLUMN status text NOT NULL DEFAULT 'accepted' CHECK(status IN ('accepted','pending')), ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
-- statement
CREATE TABLE covered.messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 sender_id text NOT NULL REFERENCES covered.profiles(user_id) ON DELETE CASCADE,
 recipient_id text NOT NULL REFERENCES covered.profiles(user_id) ON DELETE CASCADE,
 body text NOT NULL CHECK(length(btrim(body)) BETWEEN 1 AND 2000),
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT (now()+interval '168 hours'),
 CHECK(sender_id<>recipient_id), CHECK(expires_at=created_at+interval '168 hours')
);
-- statement
CREATE INDEX messages_sender_idx ON covered.messages(sender_id,recipient_id,created_at DESC,id DESC);
-- statement
CREATE INDEX messages_recipient_idx ON covered.messages(recipient_id,sender_id,created_at DESC,id DESC);
-- statement
CREATE INDEX messages_expiry_idx ON covered.messages(expires_at);
-- statement
CREATE FUNCTION covered.immutable_student_id() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,covered AS $$
BEGIN
 IF NEW.student_id<>OLD.student_id THEN RAISE EXCEPTION 'Student ID is permanent' USING ERRCODE='42501'; END IF;
 RETURN NEW;
END; $$;
-- statement
CREATE TRIGGER immutable_student_id BEFORE UPDATE OF student_id ON covered.profiles FOR EACH ROW EXECUTE FUNCTION covered.immutable_student_id();
-- statement
CREATE FUNCTION covered.social_available(viewer text,target text) RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog,covered AS $$
 SELECT EXISTS(SELECT 1 FROM covered.profiles p WHERE p.user_id=target AND p.onboarding_complete AND left(p.user_id,4)<>'key_')
 AND NOT EXISTS(SELECT 1 FROM covered.bans b WHERE b.user_id=target OR b.user_id=viewer)
 AND NOT EXISTS(SELECT 1 FROM covered.blocks b WHERE (b.blocker_id=viewer AND b.blocked_id=target) OR (b.blocker_id=target AND b.blocked_id=viewer));
$$;
-- statement
CREATE FUNCTION covered.social_visible(viewer text,target text) RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog,covered AS $$
 SELECT covered.social_available(viewer,target) AND (viewer=target OR EXISTS(SELECT 1 FROM covered.profiles p WHERE p.user_id=target AND NOT p.private_account) OR EXISTS(SELECT 1 FROM covered.follows f WHERE f.follower_id=viewer AND f.followed_id=target AND f.status='accepted'));
$$;
-- statement
CREATE FUNCTION covered.dm_allowed(viewer text,target text) RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog,covered AS $$
 SELECT viewer<>target AND covered.social_available(viewer,target) AND covered.social_available(target,viewer)
 AND EXISTS(SELECT 1 FROM covered.profiles p WHERE p.user_id=viewer AND p.allow_messages)
 AND EXISTS(SELECT 1 FROM covered.profiles p WHERE p.user_id=target AND p.allow_messages)
 AND EXISTS(SELECT 1 FROM covered.follows f WHERE f.follower_id=viewer AND f.followed_id=target AND f.status='accepted')
 AND EXISTS(SELECT 1 FROM covered.follows f WHERE f.follower_id=target AND f.followed_id=viewer AND f.status='accepted');
$$;
-- statement
CREATE FUNCTION covered.social_relationship(actor text,target text,operation text) RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog,covered AS $$
BEGIN
 IF actor=target OR NOT EXISTS(SELECT 1 FROM covered.profiles WHERE user_id=target AND left(user_id,4)<>'key_') THEN RAISE EXCEPTION 'Student not found' USING ERRCODE='P0002'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(least(actor,target)||':'||greatest(actor,target),0));
 IF operation='block' THEN
  INSERT INTO covered.blocks(blocker_id,blocked_id) VALUES(actor,target) ON CONFLICT DO NOTHING;
  DELETE FROM covered.follows WHERE (follower_id=actor AND followed_id=target) OR (follower_id=target AND followed_id=actor);
 ELSIF operation='unblock' THEN
  DELETE FROM covered.blocks WHERE blocker_id=actor AND blocked_id=target;
 ELSIF operation='unfollow' THEN
  DELETE FROM covered.follows WHERE follower_id=actor AND followed_id=target;
 ELSIF operation='remove-follower' OR operation='decline' THEN
  DELETE FROM covered.follows WHERE follower_id=target AND followed_id=actor AND (operation='remove-follower' OR status='pending');
 ELSE
  IF NOT covered.social_available(actor,target) THEN RAISE EXCEPTION 'Student unavailable' USING ERRCODE='P0002'; END IF;
  IF operation='follow' THEN
   INSERT INTO covered.follows(follower_id,followed_id,status) SELECT actor,target,CASE WHEN private_account THEN 'pending' ELSE 'accepted' END FROM covered.profiles WHERE user_id=target ON CONFLICT DO NOTHING;
  ELSIF operation='accept' THEN
   UPDATE covered.follows SET status='accepted' WHERE follower_id=target AND followed_id=actor AND status='pending';
  ELSE RAISE EXCEPTION 'Invalid relationship operation' USING ERRCODE='22023';
  END IF;
 END IF;
END; $$;
-- statement
CREATE FUNCTION covered.send_message(actor text,target text,content text) RETURNS uuid LANGUAGE plpgsql SET search_path=pg_catalog,covered AS $$
DECLARE message_id uuid;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(least(actor,target)||':'||greatest(actor,target),0));
 IF NOT covered.dm_allowed(actor,target) THEN RAISE EXCEPTION 'Messages require mutual following and enabled DMs' USING ERRCODE='42501'; END IF;
 INSERT INTO covered.messages(sender_id,recipient_id,body) VALUES(actor,target,content) RETURNING id INTO message_id;
 RETURN message_id;
END; $$;
-- statement
CREATE FUNCTION covered.purge_expired_messages() RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,covered AS $$
DECLARE removed bigint;
BEGIN
 DELETE FROM covered.messages WHERE expires_at<=now();
 GET DIAGNOSTICS removed=ROW_COUNT;
 RETURN removed;
END; $$;
-- statement
REVOKE ALL ON FUNCTION covered.purge_expired_messages() FROM PUBLIC;
-- statement
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='covered_app') THEN
  GRANT SELECT ON covered.messages TO covered_app;
  GRANT INSERT(sender_id,recipient_id,body) ON covered.messages TO covered_app;
  GRANT UPDATE(status) ON covered.follows TO covered_app;
  GRANT EXECUTE ON FUNCTION covered.social_available(text,text),covered.social_visible(text,text),covered.dm_allowed(text,text),covered.social_relationship(text,text,text),covered.send_message(text,text,text),covered.purge_expired_messages() TO covered_app;
 END IF;
END $$;
