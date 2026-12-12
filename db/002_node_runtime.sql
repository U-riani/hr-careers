CREATE TABLE node_credentials (
  admin_id TEXT PRIMARY KEY REFERENCES admin_users(id) ON DELETE CASCADE,
  salt BLOB NOT NULL,
  password_hash BLOB NOT NULL
);

CREATE TABLE node_sessions (
  token_hash TEXT PRIMARY KEY,
  admin_id TEXT NOT NULL REFERENCES node_credentials(admin_id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX node_sessions_admin ON node_sessions(admin_id);
CREATE INDEX node_sessions_expiry ON node_sessions(expires_at);

CREATE TABLE node_cv_files (
  storage_key TEXT PRIMARY KEY REFERENCES candidate_files(storage_key) ON DELETE CASCADE,
  content BLOB NOT NULL
);
