CREATE TABLE candidate_saved_vacancies (
 account_id TEXT NOT NULL REFERENCES candidate_accounts(id) ON DELETE CASCADE,
 vacancy_id TEXT NOT NULL REFERENCES vacancies(id) ON DELETE CASCADE,
 created_at TEXT NOT NULL,
 PRIMARY KEY(account_id,vacancy_id)
);
CREATE TABLE candidate_profile_cv (
 account_id TEXT PRIMARY KEY REFERENCES candidate_accounts(id) ON DELETE CASCADE,
 version_id TEXT NOT NULL UNIQUE,
 original_name TEXT NOT NULL,
 mime TEXT NOT NULL,
 content BLOB NOT NULL,
 updated_at TEXT NOT NULL
);
