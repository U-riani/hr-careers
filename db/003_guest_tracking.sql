CREATE TABLE guest_contact_challenges (
  id TEXT PRIMARY KEY,
  channel TEXT NOT NULL CHECK(channel IN ('sms','email')),
  destination TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  consumed INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX guest_challenge_expiry ON guest_contact_challenges(expires_at);
CREATE TABLE guest_application_access (
  application_id TEXT PRIMARY KEY REFERENCES applications(id) ON DELETE CASCADE,
  snapshot TEXT NOT NULL,
  sms_destination TEXT NOT NULL DEFAULT '',
  email_destination TEXT NOT NULL DEFAULT ''
);
CREATE TABLE guest_access_tokens (
  token_hash TEXT PRIMARY KEY,
  application_id TEXT NOT NULL REFERENCES guest_application_access(application_id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX guest_token_expiry ON guest_access_tokens(expires_at);
CREATE TABLE guest_access_sessions (
  token_hash TEXT PRIMARY KEY,
  application_id TEXT NOT NULL REFERENCES guest_application_access(application_id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX guest_session_expiry ON guest_access_sessions(expires_at);
CREATE TABLE guest_notification_attempts (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL REFERENCES guest_application_access(application_id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK(channel IN ('sms','email')),
  status TEXT NOT NULL CHECK(status IN ('pending','sent','failed')),
  provider_id TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
