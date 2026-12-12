ALTER TABLE candidate_accounts ADD COLUMN notify_email INTEGER NOT NULL DEFAULT 1 CHECK(notify_email IN (0,1));
ALTER TABLE candidate_accounts ADD COLUMN notify_sms INTEGER NOT NULL DEFAULT 1 CHECK(notify_sms IN (0,1));
CREATE TABLE candidate_notifications (
 id TEXT PRIMARY KEY,
 account_id TEXT NOT NULL REFERENCES candidate_accounts(id) ON DELETE CASCADE,
 application_id TEXT NOT NULL REFERENCES candidate_account_applications(application_id) ON DELETE CASCADE,
 event_id TEXT NOT NULL UNIQUE,
 public_status TEXT NOT NULL,
 created_at TEXT NOT NULL,
 read_at TEXT
);
CREATE INDEX candidate_notification_account_date ON candidate_notifications(account_id,created_at);
CREATE INDEX candidate_notification_unread ON candidate_notifications(account_id,read_at);
