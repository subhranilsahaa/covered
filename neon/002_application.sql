BEGIN;
-- The browser never connects to PostgreSQL; its identity comes from Neon Auth.
ALTER TABLE covered.profiles ADD COLUMN google_avatar_url text CHECK (google_avatar_url IS NULL OR (google_avatar_url ~ '^https://[a-z0-9.-]+\.googleusercontent\.com/' AND length(google_avatar_url)<=2048));
ALTER TABLE covered.profiles DROP CONSTRAINT profiles_avatar_key_check;
ALTER TABLE covered.profiles ADD CHECK(avatar_key IN ('orange','lime','blue','lavender','rose','slate','google'));
CREATE TABLE covered.private_workspace (
  user_id text PRIMARY KEY REFERENCES covered.profiles(user_id) ON DELETE CASCADE,
  revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0),
  preferences jsonb NOT NULL DEFAULT '{}',
  planner jsonb NOT NULL DEFAULT '{"exams":[],"tasks":[],"attempts":[]}'
);
CREATE TABLE covered.comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES covered.posts(id) ON DELETE CASCADE,
  author_id text NOT NULL REFERENCES covered.profiles(user_id) ON DELETE CASCADE,
  body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 1000),
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('published','hidden','archived')),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE covered.posts ADD COLUMN milestone_topic_id uuid REFERENCES covered.topics(id) ON DELETE RESTRICT;
CREATE UNIQUE INDEX one_milestone_per_topic ON covered.posts(author_id,milestone_topic_id) WHERE milestone_topic_id IS NOT NULL;
ALTER TABLE covered.reports ADD COLUMN comment_id uuid REFERENCES covered.comments(id) ON DELETE CASCADE;
CREATE UNIQUE INDEX report_post_once ON covered.reports(reporter_id,post_id) WHERE comment_id IS NULL;
CREATE UNIQUE INDEX report_comment_once ON covered.reports(reporter_id,comment_id) WHERE comment_id IS NOT NULL;
CREATE INDEX comment_post_idx ON covered.comments(post_id,created_at,id);
CREATE INDEX follow_target_idx ON covered.follows(followed_id);
CREATE INDEX block_target_idx ON covered.blocks(blocked_id);
CREATE TABLE covered.rate_limits (
  user_id text NOT NULL REFERENCES covered.profiles(user_id) ON DELETE CASCADE,
  action text NOT NULL,
  bucket bigint NOT NULL,
  count integer NOT NULL CHECK (count > 0),
  PRIMARY KEY(user_id,action)
);
INSERT INTO covered.settings(key,value) VALUES ('catalog_revision','0') ON CONFLICT DO NOTHING;

-- No one can complete hidden topics, even if a published child is below a draft parent.
CREATE VIEW covered.published_topics AS
SELECT t.id, t.name, t.module_id FROM covered.topics t
JOIN covered.modules m ON m.id=t.module_id
JOIN covered.subjects s ON s.id=m.subject_id
JOIN covered.curricula c ON c.id=s.curriculum_id
WHERE t.status='published' AND m.status='published' AND s.status='published' AND c.status='published';

CREATE FUNCTION covered.validate_progress() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,covered AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM covered.published_topics WHERE id=NEW.topic_id) THEN
    RAISE EXCEPTION 'Topic is not published' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER validate_progress BEFORE INSERT ON covered.progress FOR EACH ROW EXECUTE FUNCTION covered.validate_progress();
-- Only the migration owner may insert XP; the application can only read it.
ALTER FUNCTION covered.award_topic_xp() SECURITY DEFINER;
REVOKE ALL ON FUNCTION covered.award_topic_xp() FROM PUBLIC;
REVOKE ALL ON FUNCTION covered.validate_progress() FROM PUBLIC;

-- Reject report-to-comment mismatches at the database boundary.
ALTER TABLE covered.comments ADD UNIQUE(id,post_id);
ALTER TABLE covered.reports ADD CONSTRAINT comment_belongs_to_post
  FOREIGN KEY(comment_id,post_id) REFERENCES covered.comments(id,post_id) ON DELETE CASCADE;
REVOKE ALL ON ALL TABLES IN SCHEMA covered FROM PUBLIC;
COMMIT;
