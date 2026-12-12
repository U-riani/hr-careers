ALTER TABLE interviews ADD COLUMN candidate_response TEXT NOT NULL DEFAULT '' CHECK(candidate_response IN ('','confirmed','declined'));
ALTER TABLE interviews ADD COLUMN response_at TEXT;
ALTER TABLE interviews ADD COLUMN feedback TEXT NOT NULL DEFAULT '';
ALTER TABLE recruitment_notification_jobs ADD COLUMN kind TEXT NOT NULL DEFAULT 'status' CHECK(kind IN ('status','interview_update','interview_cancelled','interview_reminder'));
ALTER TABLE recruitment_notification_jobs ADD COLUMN interview_id TEXT;
ALTER TABLE recruitment_notification_jobs ADD COLUMN interview_date TEXT;
CREATE TABLE interview_reminders (
 id TEXT PRIMARY KEY,
 interview_id TEXT NOT NULL UNIQUE REFERENCES interviews(id) ON DELETE CASCADE,
 date_time TEXT NOT NULL,
 due_at INTEGER NOT NULL,
 status TEXT NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','processed','cancelled')),
 created_at TEXT NOT NULL
);
CREATE INDEX interview_reminders_due ON interview_reminders(status,due_at);
