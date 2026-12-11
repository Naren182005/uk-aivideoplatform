CREATE TABLE IF NOT EXISTS schema_migrations (
  id         TEXT PRIMARY KEY,
  applied_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id                TEXT PRIMARY KEY,
  role              TEXT NOT NULL CHECK (role IN ('creator', 'viewer')),
  email             TEXT NOT NULL UNIQUE,
  password_hash     TEXT NOT NULL,
  full_name         TEXT NOT NULL,
  country           TEXT NOT NULL,
  date_of_birth     TEXT NOT NULL,
  status            TEXT NOT NULL DEFAULT 'pending_verification' CHECK (status IN ('pending_verification', 'active', 'suspended')),
  failed_attempts   INTEGER NOT NULL DEFAULT 0,
  locked_until      INTEGER,
  created_at        INTEGER NOT NULL,
  email_verified_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_users_status_created ON users (status, created_at);

CREATE TABLE IF NOT EXISTS viewer_profiles (
  user_id   TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  interests TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS creator_profiles (
  user_id           TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  creator_name      TEXT NOT NULL,
  creator_name_norm TEXT NOT NULL UNIQUE,
  category          TEXT NOT NULL,
  bio               TEXT NOT NULL,
  social_link       TEXT
);

CREATE TABLE IF NOT EXISTS email_codes (
  id         TEXT PRIMARY KEY,
  email      TEXT NOT NULL,
  purpose    TEXT NOT NULL CHECK (purpose IN ('signup', 'reset')),
  code_hash  TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts   INTEGER NOT NULL DEFAULT 0,
  used_at    INTEGER,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_email_codes_lookup ON email_codes (email, purpose, used_at);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  revoked_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user ON refresh_tokens (user_id, revoked_at);

CREATE TABLE IF NOT EXISTS email_send_log (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  sent_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_email_send_log_sent_at ON email_send_log (sent_at);
