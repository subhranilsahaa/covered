-- JSON key accounts are separate from managed Google identity; only SHA-256 hashes persist.
BEGIN;
CREATE TABLE covered.key_accounts (
  user_id text PRIMARY KEY REFERENCES covered.profiles(user_id) ON DELETE CASCADE CHECK (user_id ~ '^key_[0-9a-f-]{36}$'),
  key_hash text NOT NULL UNIQUE CHECK (key_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE covered.key_sessions (
  token_hash text PRIMARY KEY CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  user_id text NOT NULL REFERENCES covered.key_accounts(user_id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX key_session_user_idx ON covered.key_sessions(user_id);
CREATE INDEX key_session_expiry_idx ON covered.key_sessions(expires_at);
-- Rate-limit public account creation and login by a keyed, time-windowed source hash.
CREATE TABLE covered.key_auth_limits (
  source_hash text PRIMARY KEY CHECK (source_hash ~ '^[0-9a-f]{64}$'),
  bucket bigint NOT NULL,
  count integer NOT NULL CHECK (count > 0)
);
CREATE INDEX key_auth_limit_bucket_idx ON covered.key_auth_limits(bucket);
REVOKE ALL ON covered.key_accounts,covered.key_sessions,covered.key_auth_limits FROM PUBLIC;
COMMIT;
