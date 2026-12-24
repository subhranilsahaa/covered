-- Add original topic-based discussion features without changing existing identities or progress.
BEGIN;
ALTER TABLE covered.posts ADD COLUMN title text NOT NULL DEFAULT 'Discussion' CHECK(length(btrim(title)) BETWEEN 1 AND 120);
ALTER TABLE covered.posts ADD COLUMN category text NOT NULL DEFAULT 'general' CHECK(category IN ('general','study-help','resources','exams','campus','career','milestones'));
UPDATE covered.posts SET title=CASE WHEN milestone_topic_id IS NOT NULL THEN 'Study milestone' ELSE left(btrim(regexp_replace(body,'[[:space:]]+',' ','g')),120) END,
  category=CASE WHEN milestone_topic_id IS NOT NULL THEN 'milestones' ELSE 'general' END
  WHERE length(btrim(body))>0;
CREATE INDEX posts_category_feed_idx ON covered.posts(category,status,created_at DESC);
ALTER TABLE covered.reactions ADD COLUMN vote smallint NOT NULL DEFAULT 1 CHECK(vote IN (-1,1));
ALTER TABLE covered.comments ADD COLUMN parent_id uuid;
ALTER TABLE covered.comments ADD COLUMN depth smallint NOT NULL DEFAULT 0 CHECK(depth BETWEEN 0 AND 4);
ALTER TABLE covered.comments ADD CONSTRAINT comments_thread_parent FOREIGN KEY(parent_id,post_id) REFERENCES covered.comments(id,post_id) ON DELETE CASCADE;
ALTER TABLE covered.comments ADD CONSTRAINT comments_thread_depth CHECK((parent_id IS NULL AND depth=0) OR (parent_id IS NOT NULL AND depth BETWEEN 1 AND 4));
CREATE INDEX comments_thread_idx ON covered.comments(post_id,parent_id,created_at);
COMMIT;
