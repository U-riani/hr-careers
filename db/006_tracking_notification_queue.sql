CREATE TABLE tracking_notification_jobs (
 id TEXT PRIMARY KEY,
 application_id TEXT NOT NULL REFERENCES guest_application_access(application_id) ON DELETE CASCADE,
 channel TEXT NOT NULL CHECK(channel IN ('sms','email')),
 status TEXT NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','sending','sent','failed')),
 attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 3),
 next_attempt_at INTEGER NOT NULL,
 lease_until INTEGER,
 claim_id TEXT,
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL
);
CREATE INDEX tracking_job_due ON tracking_notification_jobs(status,next_attempt_at);
CREATE INDEX tracking_job_application ON tracking_notification_jobs(application_id,channel);
CREATE UNIQUE INDEX tracking_job_active ON tracking_notification_jobs(application_id,channel) WHERE status IN ('queued','sending');
