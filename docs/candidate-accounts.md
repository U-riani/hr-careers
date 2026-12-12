# Candidate account portal

Candidate accounts are separate from HR users and HR sessions. An account requires a verified email address, name, a password of at least 14 characters (maximum 256 UTF-8 bytes), and acknowledgement of the current privacy notice. Phone is optional at registration but remains required on the existing application form. Email cannot be edited in this release.

## Routes

- /login — candidate sign-in
- /register — candidate registration with emailed verification code
- /forgot-password — email verification and password reset
- /profile — personal information
- /profile/applications — application history and submitted details
- /track — guest application tracking (existing)
- /admin — HR-only access (existing)

## Configuration

No new environment variables are required. Use the existing GMAIL_USER and GMAIL_PASS (Google App Password), GTEX_VERIFICATION_SECRET (64 hexadecimal characters), and the existing GoSMS and tracking settings. Registration and reset need a working Gmail sender. Guest notification requirements remain controlled by GTEX_GUEST_TRACKING_ENABLED. The existing application notification selection is also enforced for signed-in applicants when enabled.

## Security and data

Candidate passwords use salted scrypt. Eight-hour sessions use random tokens stored as hashes and separate HttpOnly, SameSite cookies (Secure on HTTPS). Verification codes are bound to the destination and purpose; registration codes cannot reset passwords or authorize application submission. Password reset revokes existing candidate sessions. Application ownership is derived solely from the signed-in session at submission, not a matching email or phone number. Previously submitted guest applications remain available through their existing tracking mechanism. Profile updates do not change submitted snapshots. Private account pages are no-store/noindex; only public-facing recruitment status labels are exposed.

## Release gates

Run npm run verify. The guest integration test also verifies candidate registration, profile editing, signed-in submission, ownership isolation, login/logout and password recovery with mock providers. Test real email/SMS, mobile layout and production HTTPS separately. Account deletion and profile-specific retention rules require a reviewed privacy policy before public production launch. Saved vacancies, reusable CVs, historical guest application claiming, email change and automatic recruitment status notifications are not included in this release.

Submitted CVs can be downloaded from My Applications or the authorized guest tracking session. The server checks application ownership before serving the original stored file as a private attachment. Existing uploaded files need not be uploaded again. Reusable profile CV management is still separate.

PDF attachments additionally have a file-view action leading to an authenticated website preview page. The original PDF is served inline using the same ownership checks, without any external conversion service. Native browser PDF support is required; open in a new tab or download as fallback. DOC/DOCX remain download-only. No new environment variables or dependencies are needed.

## Candidate notification center

Registered candidates have private /profile/notifications and /profile/preferences tabs. New linked applications create a receipt in the inbox; explicit HR public-status updates create additional in-app notices regardless of the external notification feature flag. Internal states mapped to the same public label do not create duplicate notices. The newest 100 notifications are displayed and unread counts include all records. Notifications can be marked individually or all at once. Application links open the owned application details; guest history is not automatically linked. Email/SMS preferences default to enabled, apply only to automatic status messages for linked applications, and never add a new recipient or verify a contact. Opting out cancels queued notices and is checked again before sending; in-flight messages cannot be recalled. Verification codes, requested tracking links, application receipts and manual HR communication remain unchanged. In-app notices remain available even when both external channels are off. No historical backfill. Migration 008 is automatic; take a compatible database backup before upgrading. No new configuration variables are required.
