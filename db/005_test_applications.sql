ALTER TABLE applications ADD COLUMN is_test INTEGER NOT NULL DEFAULT 0 CHECK(is_test IN (0,1));
DROP INDEX application_unique_candidate_vacancy;
CREATE UNIQUE INDEX application_unique_candidate_vacancy ON applications(candidate_id,vacancy_id) WHERE is_test=0;
