ALTER TABLE applications ADD COLUMN recruiter_id TEXT REFERENCES admin_users(id) ON DELETE SET NULL;
CREATE INDEX applications_recruiter ON applications(recruiter_id);
