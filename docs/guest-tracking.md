# Guest application tracking

Set GTEX_GUEST_TRACKING_ENABLED=true only after testing provider delivery. A candidate must select at least one configured channel and enter the verification code for each selected channel. Existing applications created before the feature was enabled are not automatically linked or exposed. Each new submission keeps a separate snapshot of what was submitted. Tracking links expire after 24 hours and are exchanged through a POST for a one-hour, application-specific session. An expired link can be replaced using the application reference and the originally verified destination. Tokens are hashed in storage; six-digit codes are HMAC-protected and rate limited. Do not log tracking URL query strings, cookies, verification codes or message contents at the reverse proxy or elsewhere.

## Configuration

- GTEX_TRACKING_ORIGIN: the actual public HTTPS origin; localhost is only useful for testing on the same computer. Set PUBLIC_ORIGIN consistently in production.
- GTEX_VERIFICATION_SECRET: 32 cryptographically random bytes encoded as 64 hexadecimal characters. Keep private; rotating it invalidates outstanding verification codes.
- GOSMS_API_KEY and GOSMS_SENDER: obtain from the GoSMS.GE dashboard; use the approved sender name.
- GMAIL_USER and GMAIL_PASS: Gmail/Google Workspace sender address and a Google App Password. Enable 2-Step Verification and generate the App Password at https://myaccount.google.com/apppasswords. Do not use the normal account password. SMTP uses smtp.gmail.com:465 with verified TLS. Google Cloud Console is not required. Workspace policies may restrict App Passwords; Gmail sending limits and deliverability must be checked before production.
- HR direct email uses the same Gmail SMTP service. Legacy RESEND_API_KEY and EMAIL_FROM variables are no longer used; existing manual email/WhatsApp workflow remains available.

Run npm run verify before deployment. npm run test:guest uses a temporary SQLite database and mock provider responses; it does not send external messages. Manually test both channels with approved test contact details and verify HTTPS access, actual delivery and recovery. Application storage is independent of successful tracking delivery. Provider acceptance is not delivery confirmation; automatic retries and status-change notifications are not implemented in this phase.

Candidate accounts, account-linked application history, recovery/password flows, CV downloads, and additional recruitment notifications are separate future work. This phase does not certify production readiness.

## Local repeat application tests

Set GTEX_ALLOW_REPEAT_TEST_APPLICATIONS=true and GTEX_TEST_PHONE to your own phone number, then start with npm run dev. Only requests from loopback to a loopback-bound development server with no configured PUBLIC_ORIGIN or TRUSTED_PROXY_IPS qualify. The new rows are marked is_test=1; normal submissions still have a database-enforced unique candidate/vacancy combination. A retry of the same submission token still returns the original receipt. All contact verification, notification and rate limits remain active. Use a local test database; do not deploy test records to production. Disable the flag when finished.

GoSMS uses HTTPS POST form encoding. The terminal reports HTTP status and a documented provider error code when rejected, or message ID when accepted. It never logs API keys, message content, OTPs or phone numbers. Check GoSMS delivery status in the provider dashboard using the message ID; acceptance does not imply delivery. Error 100 means API key, 101 sender, 102 balance, 103 parameters, and 105 phone format. See https://api.gosms.ge/.

For repeated local testing set GTEX_DISABLE_TEST_RATE_LIMITS=true, GTEX_TEST_PHONE and GTEX_TEST_EMAIL to your own contacts. This bypasses send-code and recovery quotas for those contacts and application submission quotas for the test phone, only on a direct loopback development server. Password/login and incorrect OTP attempt limits remain active. Real provider quotas and SMS charges still apply. Disable when finished. Production ignores the flag.

During technical stabilization, marked test applications remain visible in local HR lists with a test label and a real/test filter. They are excluded from dashboard metrics, analytics and CSV exports. Production lists exclude them. Existing unmarked applications are left unchanged. The repeat and quota testing settings, verification requirements and real provider limits are unchanged.

Expired candidate and HR sessions, verification challenges, guest tracking tokens and guest sessions are cleaned during hourly server maintenance, independently of the application retention setting. No active sessions or application records are deleted by the authentication cleanup. Test applications are accessible to HR in local development only; production HR detail, CV and action authorization exclude them. Automatic retention can still remove expired test records when enabled.

HR application details show up to 100 tracking-link delivery attempts with channel, provider acceptance/failure/pending status, timestamp and provider reference. They are separate from recruiter communication history; initial receipt messages must not advance the recruitment pipeline. No new provider credentials are required. Provider acceptance is not proof of delivery. Queues, retries and automatic recruitment notifications are future work.
