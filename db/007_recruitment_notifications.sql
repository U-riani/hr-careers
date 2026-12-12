CREATE TABLE recruitment_notification_jobs (
 id TEXT PRIMARY KEY,
 application_id TEXT NOT NULL REFERENCES guest_application_access(application_id) ON DELETE CASCADE,
 event_id TEXT NOT NULL,
 public_status TEXT NOT NULL,
 channel TEXT NOT NULL CHECK(channel IN ('sms','email')),
 status TEXT NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','sending','sent','failed','cancelled')),
 attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 3),
 next_attempt_at INTEGER NOT NULL,
 expires_at INTEGER NOT NULL,
 claim_id TEXT,
 lease_until INTEGER,
 provider_id TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 UNIQUE(event_id,channel)
);
CREATE INDEX recruitment_notification_due ON recruitment_notification_jobs(status,next_attempt_at);
CREATE INDEX recruitment_notification_application ON recruitment_notification_jobs(application_id,created_at);
