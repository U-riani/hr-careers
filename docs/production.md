# GTEX Careers — production readiness and release checklist

## Architecture and scope

Keep the existing React/Vite SSR + Node.js runtime, SQLite schema, public pages, and HR workflows. This first hardening change does not migrate the database, redesign the UI, or change role policies. SQLite is a single-instance deployment decision; review write concurrency and availability requirements before adding replicas or moving to PostgreSQL.

## Local validation

Use Node.js 24 LTS and the existing lockfile. Run `npm ci` then `npm run verify`. This runs type checking, unit tests, both builds and a production smoke test against a fresh temporary database. It exercises SSR stylesheet discovery, asset responses, health checks, login/logout, denied anonymous access and the existing synthetic CV submission tests. The smoke test never uses the configured production data directory or Resend credentials.

For the FOUC regression, separately run `npm run dev`, then `npm run build` and `npm start` (stop one server before starting another). In Chrome DevTools disable cache and throttle the network, record initial navigation and hard refresh, and verify the stylesheets appear in the initial HTML head, no unstyled frame appears, and no hydration errors occur. Check desktop and mobile, public pages and HR login. The HTTP test is not a browser visual test.

## Deployment configuration

- Run `npm ci` and `npm run build` with Node 24 in a clean release directory; retain `db/`, `scripts/`, `dist/`, package files and required runtime dependencies.
- Keep `HOST=127.0.0.1` if the reverse proxy runs on the same host; set `PUBLIC_ORIGIN` to the real HTTPS origin, and `TRUSTED_PROXY_IPS` only to the known proxy addresses. The proxy must overwrite forwarded client IP headers and restrict the host to the intended domain. Do not expose the Node port directly. Use HTTPS throughout public access and verify secure session cookies.
- Set `GTEX_DATA_DIR` to a persistent private directory outside the source/release directories. Run one Node process against this database; use a non-administrator OS account and restrictive filesystem permissions (ACLs on Windows). Configure a supervisor to restart on failure and monitor `/healthz`, with timeout and alerting.
- Create the initial owner password using `npm run admin:password -- owner@example.com` after configuration and build. Do not commit real environment values, databases, CVs, exports or backups. Set Resend only when the approved sender and messaging policy are ready.
- Confirm candidate consent text, privacy notice, retention settings, access scopes and HR data handling with the responsible team before going live. Do not test synthetic submissions on live data.

## Backup and recovery

Before every release and on an approved recurring schedule, run `npm run db:backup -- /secure/backups/gtex-YYYY-MM-DD.sqlite` (substitute a protected Windows path if applicable). The command uses SQLite online backup and refuses to overwrite an existing file; it includes CV blobs and performs a quick integrity check. Backups contain personal data: encrypt at rest, restrict access, set retention and keep an off-host copy. The script does not implement encryption, scheduling or cloud storage.

Restore in a separate isolated test environment first. Stop the application, preserve the entire existing data directory, and copy a verified backup to `gtex.sqlite` in a **new** private directory without stale `-wal` or `-shm` files. Point `GTEX_DATA_DIR` to that directory and start the matching application release. Confirm database integrity, login, scoped access, representative CV downloads and application history. Never overwrite a live database or copy only its main file while it is running. Record the result of a restore drill.

## Release gates (not yet certified)

- CI passes on Windows and Linux; dependency audit and dependency/license review completed.
- Browser testing covers initial load, refresh, hydration, keyboard navigation, mobile layouts, and accessibility.
- HR role matrix tested for super admin, recruiter and branch manager, including direct API calls and cross-branch isolation. Review all data exports and CV download permissions.
- Review rate limiting, CSRF, XSS, upload safety, audit log coverage, data retention and administrative actions; perform independent security testing. Consider malware scanning and isolation for untrusted documents.
- Review performance with realistic HR data, expected concurrent load and storage growth; decide whether SQLite remains suitable.
- Verify HTTPS, reverse proxy configuration, process supervision, monitoring, backup restoration, rollback and production secrets. Establish deployment approval and incident response ownership.

Do not label the application production-ready until these checks are completed and accepted. The first patch is a foundation, not a deployment or a completed security audit.
