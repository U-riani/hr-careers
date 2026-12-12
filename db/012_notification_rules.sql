CREATE TABLE recruitment_notification_rules (
 event TEXT NOT NULL,
 channel TEXT NOT NULL CHECK(channel IN ('email','sms')),
 enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
 template_id TEXT REFERENCES message_templates(id) ON DELETE RESTRICT,
 updated_at TEXT NOT NULL,
 PRIMARY KEY(event,channel)
);
