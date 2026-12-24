-- Independent PostgreSQL foundation for Covered. Run as migration owner.
-- No browser gets a connection string or automatic grants to this schema.
BEGIN;
CREATE SCHEMA IF NOT EXISTS covered;
REVOKE ALL ON SCHEMA covered FROM PUBLIC;

CREATE TABLE covered.profiles (
  user_id text PRIMARY KEY,
  username text NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9_.-]{3,32}$'),
  display_name text NOT NULL CHECK (length(display_name) BETWEEN 1 AND 80),
  university text NOT NULL DEFAULT 'MAKAUT',
  college text,
  stream text NOT NULL DEFAULT 'IT',
  semester smallint NOT NULL DEFAULT 1 CHECK (semester BETWEEN 1 AND 8),
  bio text NOT NULL DEFAULT '' CHECK(length(bio)<=500),
  avatar_key text NOT NULL DEFAULT 'orange' CHECK (avatar_key IN ('orange','lime','blue','lavender','rose','slate')),
  leaderboard_opt_in boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE covered.admins (
  user_id text PRIMARY KEY REFERENCES covered.profiles(user_id) ON DELETE CASCADE
);
CREATE TABLE covered.colleges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  short_name text NOT NULL CHECK(length(short_name) BETWEEN 1 AND 32),
  full_name text NOT NULL,
  university text NOT NULL DEFAULT 'MAKAUT',
  status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','archived')),
  UNIQUE(university,short_name)
);
CREATE TABLE covered.curricula (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  university text NOT NULL DEFAULT 'MAKAUT',
  regulation text NOT NULL,
  stream text NOT NULL,
  semester smallint NOT NULL CHECK(semester BETWEEN 1 AND 8),
  status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','archived')),
  UNIQUE(university,regulation,stream,semester)
);
CREATE TABLE covered.subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  curriculum_id uuid NOT NULL REFERENCES covered.curricula(id) ON DELETE RESTRICT,
  name text NOT NULL,
  code text NOT NULL DEFAULT '',
  color text NOT NULL DEFAULT '#A5DCCA' CHECK(color ~ '^#[0-9A-Fa-f]{6}$'),
  position int NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','archived'))
);
CREATE TABLE covered.modules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id uuid NOT NULL REFERENCES covered.subjects(id) ON DELETE RESTRICT,
  name text NOT NULL,
  position int NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','archived'))
);
CREATE TABLE covered.topics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  module_id uuid NOT NULL REFERENCES covered.modules(id) ON DELETE RESTRICT,
  name text NOT NULL,
  position int NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','archived'))
);
CREATE TABLE covered.progress (
  user_id text NOT NULL REFERENCES covered.profiles(user_id) ON DELETE CASCADE,
  topic_id uuid NOT NULL REFERENCES covered.topics(id) ON DELETE RESTRICT,
  completed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id,topic_id)
);
CREATE TABLE covered.settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL
);
INSERT INTO covered.settings VALUES ('xp_topic','10'), ('site_name','"Covered"'), ('community_enabled','false');
CREATE TABLE covered.xp_events (
  user_id text NOT NULL REFERENCES covered.profiles(user_id) ON DELETE CASCADE,
  topic_id uuid NOT NULL REFERENCES covered.topics(id) ON DELETE RESTRICT,
  points int NOT NULL CHECK(points >= 0 AND points <= 1000),
  earned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id,topic_id)
);
CREATE FUNCTION covered.award_topic_xp() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, covered AS $$
DECLARE reward integer;
BEGIN
  SELECT (value #>> '{}')::integer INTO reward FROM covered.settings WHERE key = 'xp_topic';
  INSERT INTO covered.xp_events(user_id, topic_id, points)
  VALUES(NEW.user_id, NEW.topic_id, COALESCE(reward, 10)) ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;
CREATE TRIGGER award_topic_xp AFTER INSERT ON covered.progress FOR EACH ROW EXECUTE FUNCTION covered.award_topic_xp();

CREATE TABLE covered.resources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id text NOT NULL REFERENCES covered.profiles(user_id) ON DELETE RESTRICT,
  kind text NOT NULL CHECK(kind IN ('materials','lectures','questions','mocks')),
  title text NOT NULL CHECK(length(title) BETWEEN 1 AND 250),
  category text NOT NULL DEFAULT '',
  body text NOT NULL DEFAULT '' CHECK(length(body)<=200000),
  external_url text CHECK(external_url IS NULL OR (external_url ~ '^https://' AND length(external_url)<=2048)),
  duration_minutes int CHECK(duration_minutes >= 0),
  verified_exam_reference text,
  status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE covered.resource_topics (
  resource_id uuid NOT NULL REFERENCES covered.resources(id) ON DELETE CASCADE,
  topic_id uuid NOT NULL REFERENCES covered.topics(id) ON DELETE RESTRICT,
  PRIMARY KEY(resource_id,topic_id)
);
CREATE TABLE covered.resource_progress (
  user_id text NOT NULL REFERENCES covered.profiles(user_id) ON DELETE CASCADE,
  resource_id uuid NOT NULL REFERENCES covered.resources(id) ON DELETE CASCADE,
  bookmarked boolean NOT NULL DEFAULT false,
  finished boolean NOT NULL DEFAULT false,
  PRIMARY KEY(user_id,resource_id)
);
-- Community content is plain text and optional https link; no upload or binary columns.
CREATE TABLE covered.posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id text NOT NULL REFERENCES covered.profiles(user_id) ON DELETE CASCADE,
  body text NOT NULL CHECK(length(body) BETWEEN 1 AND 2000),
  external_url text CHECK(external_url IS NULL OR (external_url ~ '^https://' AND length(external_url)<=2048)),
  status text NOT NULL DEFAULT 'published' CHECK(status IN ('published','hidden','archived')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE covered.follows (
  follower_id text NOT NULL REFERENCES covered.profiles(user_id) ON DELETE CASCADE,
  followed_id text NOT NULL REFERENCES covered.profiles(user_id) ON DELETE CASCADE,
  PRIMARY KEY(follower_id,followed_id),
  CHECK(follower_id<>followed_id)
);
CREATE TABLE covered.reactions (
  post_id uuid NOT NULL REFERENCES covered.posts(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES covered.profiles(user_id) ON DELETE CASCADE,
  PRIMARY KEY(post_id,user_id)
);
CREATE TABLE covered.blocks (
  blocker_id text NOT NULL REFERENCES covered.profiles(user_id) ON DELETE CASCADE,
  blocked_id text NOT NULL REFERENCES covered.profiles(user_id) ON DELETE CASCADE,
  PRIMARY KEY(blocker_id,blocked_id),
  CHECK(blocker_id<>blocked_id)
);
CREATE TABLE covered.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id text NOT NULL REFERENCES covered.profiles(user_id) ON DELETE CASCADE,
  post_id uuid NOT NULL REFERENCES covered.posts(id) ON DELETE CASCADE,
  reason text NOT NULL CHECK(length(reason) BETWEEN 1 AND 500),
  status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','resolved','dismissed')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX subjects_curriculum_idx ON covered.subjects(curriculum_id,position);
CREATE INDEX modules_subject_idx ON covered.modules(subject_id,position);
CREATE INDEX topics_module_idx ON covered.topics(module_id,position);
CREATE INDEX resources_status_idx ON covered.resources(status,kind);
CREATE INDEX progress_topic_idx ON covered.progress(topic_id);
CREATE INDEX posts_feed_idx ON covered.posts(status,created_at DESC);
CREATE INDEX xp_user_date_idx ON covered.xp_events(user_id,earned_at);
REVOKE ALL ON ALL TABLES IN SCHEMA covered FROM PUBLIC;
COMMIT;
