# Guest application tracking

Set GTEX_GUEST_TRACKING_ENABLED=true only after testing provider delivery. A candidate must select at least one configured channel and enter the verification code for each selected channel. Existing applications created before the feature was enabled are not automatically linked or exposed. Each new submission keeps a separate snapshot of what was submitted. Tracking links expire after 24 hours and are exchanged through a POST for a one-hour, application-specific session. An expired link can be replaced using the application reference and the originally verified destination. Tokens are hashed in storage; six-digit codes are HMAC-protected and rate limited. Do not log tracking URL query strings, cookies, verification codes or message contents at the reverse proxy or elsewhere.

## Configuration

- GTEX_TRACKING_ORIGIN: the actual public HTTPS origin; localhost is only useful for testing on the same computer. Set PUBLIC_ORIGIN consistently in production.
- GTEX_VERIFICATION_SECRET: 32 cryptographically random bytes encoded as 64 hexadecimal characters. Keep private; rotating it invalidates outstanding verification codes.
- GOSMS_API_KEY and GOSMS_SENDER: obtain from the GoSMS.GE dashboard; use the approved sender name.
- GMAIL_USER and GMAIL_PASS: Gmail/Google Workspace sender address and a Google App Password. Enable 2-Step Verification and generate the App Password at https://myaccount.google.com/apppasswords. Do not use the normal account password. SMTP uses smtp.gmail.com:465 with verified TLS. Google Cloud Console is not required. Workspace policies may restrict App Passwords; Gmail sending limits and deliverability must be checked before production.
- Keep RESEND_API_KEY and EMAIL_FROM only if using the existing HR manual email action; this feature does not change that separate flow.

Run npm run verify before deployment. npm run test:guest uses a temporary SQLite database and mock provider responses; it does not send external messages. Manually test both channels with approved test contact details and verify HTTPS access, actual delivery and recovery. Application storage is independent of successful tracking delivery. Provider acceptance is not delivery confirmation; automatic retries and status-change notifications are not implemented in this phase.

Candidate accounts, account-linked application history, recovery/password flows, CV downloads, and additional recruitment notifications are separate future work. This phase does not certify production readiness.
