CREATE TABLE candidate_accounts (
 id TEXT PRIMARY KEY,
 email TEXT NOT NULL UNIQUE,
 full_name TEXT NOT NULL,
 phone TEXT NOT NULL DEFAULT '',
 salt BLOB NOT NULL,
 password_hash BLOB NOT NULL,
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 consent_version TEXT NOT NULL
);
CREATE TABLE candidate_account_sessions (
 token_hash TEXT PRIMARY KEY,
 account_id TEXT NOT NULL REFERENCES candidate_accounts(id) ON DELETE CASCADE,
 expires_at INTEGER NOT NULL
);
CREATE INDEX candidate_account_sessions_expiry ON candidate_account_sessions(expires_at);
CREATE TABLE candidate_account_applications (
 application_id TEXT PRIMARY KEY REFERENCES applications(id) ON DELETE CASCADE,
 account_id TEXT NOT NULL REFERENCES candidate_accounts(id) ON DELETE CASCADE,
 snapshot TEXT NOT NULL
);
CREATE INDEX candidate_account_applications_account ON candidate_account_applications(account_id);
ALTER TABLE guest_contact_challenges ADD COLUMN purpose TEXT NOT NULL DEFAULT 'application';
