# GTEX Careers — release candidate

This checklist distinguishes implementation from release approval. All changes remain on dev until approved. Do not run this branch against a production database until a compatible backup has been made and the release gates below have passed.

## Implemented scope

- Candidate workspace: overview, profile, saved vacancies, one reusable versioned CV (submission copies are immutable), PDF preview/download, application history, withdrawal, notifications, password change and privacy-request contact.
- Historical guest linking requires an active guest tracking session plus the same originally verified email as the signed-in account. SMS-only historical linking is not yet supported.
- Recruitment: atomic status/history/notification changes, candidate withdrawal, terminal guards and super-admin rejected-to-review reopening with a reason. Active-stage transitions remain flexible until HR approves the full transition matrix.
- HR: current-page pipeline board (opens existing details; not drag-and-drop), recruiter assignment/filter, scoped CV previews, communication history and interview agenda.
- Interviews: planned date/location, interviewer text field, 30-minute conflict window, candidate confirmation/decline, internal feedback, rescheduling/cancellation notices, persisted reminders two hours before planned time (no new reminder for appointments already within two hours). Existing interviews are not backfilled. A candidate's decline is not automatic withdrawal or HR cancellation.
- Analytics: date-filtered application cohorts, milestone counts, current hiring conversion, time to hire, attendance, vacancy fulfillment, recruiter workload and aggregate Excel-compatible CSV. Excludes marked test applications. Milestone counts are not a strict sequential funnel when stages are skipped; openings are vacancy-level and hired counts respect actor scope and cohort. Native XLSX is not included.
- Deployment: non-root Node 24 Docker image, single-instance Compose configuration with persistent volume, private host port, configuration preflight, public-only sitemap, private page noindex headers, existing SQLite backup and health endpoint. These are scaffolding; a deployment and reverse-proxy test are required.

## Local upgrade

Keep the existing .env unchanged. With server stopped, run:

    npm run db:backup -- "../gtex-before-workspace-release.sqlite"
    git switch dev
    git pull --ff-only origin dev
    npm ci
    npm run verify
    npm run dev

Migrations 009–011 run automatically (saved vacancies/profile CV, interview management, recruiter assignment). Do not downgrade against the migrated database. Restore the compatible backup if rolling back. Existing test configuration is preserved; real provider limits/charges still apply. Use an isolated test database and never expose Vite through a public tunnel.

## Production deployment gates

1. Resolve high-severity dependency advisories. Review Vite and Zod compatibility, regenerate the lockfile using npm, run the full test suite and re-audit; do not run npm audit fix --force indiscriminately. Current audit step is report-only; a successful CI does not mean vulnerabilities are resolved.
2. Obtain HR approval of the status transition matrix, notification content, interview conflict assumptions, privacy notice, data retention, account deletion/erasure, candidate access requests and retention of profile CVs. Account deletion/verified email change and HR activation/self-service reset remain open. Do not enable automatic retention without review.
3. Validate contact verification, provider acceptance/delivery, notification failure/retry cases, permissions/branch isolation, cross-account file access, malicious files, mobile and accessibility, duplicate and concurrent requests. Add malware scanning before public CV uploads. Native PDF rendering depends on the browser; Word preview remains download-only.
4. Set HTTPS PUBLIC_ORIGIN and matching GTEX_TRACKING_ORIGIN, configure trusted proxy addresses, set production credentials and verification secret, disable the two test exceptions and remove test contacts. Never copy the local database or test queue into production. Run npm run preflight; no secrets are printed.
5. Build and run on a staging server. For container deployment, create a dedicated production .env, then run docker compose up -d --build, inspect docker compose logs and test /healthz through the TLS reverse proxy. The image runs as non-root and uses a named SQLite volume. The volume must remain persistent; never use compose down -v on live data. Configure the proxy to overwrite forwarded client IP headers and avoid logging tracking tokens. Do not expose the app port publicly.
6. Provision HR owner using the existing admin:password command, e.g. docker compose exec careers npm run admin:password -- owner@example.com. Back up with the SQLite online backup utility to a secure mounted destination outside the application directory; confirm backup restoration on an isolated copy before release.
7. Configure monitoring for health, disk capacity, backup completion, notification failure counts and error logs. Test restart/recovery and graceful stop. Use one server instance with the SQLite volume; evaluate PostgreSQL if multi-instance/high write concurrency becomes necessary.
8. Require Windows and Linux CI green on the exact release commit, human review, production staging sign-off, and a documented rollback plan before merging dev to main.

No claim of production certification: Docker execution, real delivery, penetration testing, legal review and production restoration require real environment validation. Manual HR communication is not queued; automatic notifications are generic notices, not detailed decisions; ambiguous provider outcomes can cause duplicates. 
