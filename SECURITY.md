# INAB BD Security Notes

## Security model

INAB BD uses Firebase Authentication and tenant-scoped Cloud Firestore documents. A signed-in user is not trusted merely because the UI hides a screen: Firestore Security Rules are the authorization boundary.

- Each ISP workspace is isolated under `tenants/{tenantId}`.
- Membership is required before a user can read tenant business records.
- Owner-only access applies to member listings, private invite data, audit history and package administration.
- Staff invitations are high-entropy, single-use tokens. Claiming a token, creating membership and recording the join event occur in one atomic batch; a used token cannot be replayed.
- A user can read their own membership document; ordinary members cannot enumerate or read other members' records.
- Payment records are append-only. Settled invoices cannot be deleted.
- Invoice payment allocation must be committed together with the corresponding payment record. Direct payment edits are denied.
- Audit entries are append-only and readable only by the workspace owner.
- Owners can revoke unused invitations and remove a staff member's membership and workspace link.
- Owners can export a paginated full-workspace JSON backup; the export includes customer and financial data and must be stored securely.
- The server-side manual JSON restore callable checks Firebase Auth, App Check, tenant ownership, upload path/metadata, backup envelope, record structure, strict 1–150 character alphanumeric/underscore/hyphen document IDs, a 10 MB file limit and a 20,000-record limit. Because a user-uploaded JSON file is unsigned and can be forged, manual restore deliberately excludes invoices, payments and auditLogs; it restores only editable workspace records and never deletes records. Full financial/audit history can be restored only from the server-generated private Cloud Backup path, which is written by the scheduled Admin SDK function and is not user-uploadable.
- Daily scheduled backups write tenant subcollections to the private default Cloud Storage bucket and attempt 30-day retention cleanup. Private invitations are excluded; member documents are included in scheduled backups but deliberately excluded from in-app restore.
- Firestore persistent local cache and service-worker asset cache improve offline use. Cached business records remain in the browser/WebView profile after sign-out unless the browser/app data is cleared; protect the device with its OS lock and do not share browser profiles.
- The service worker caches only public application-shell assets. It does not cache arbitrary same-origin requests or customer data.

## Client configuration

The registration screen checks for a password of at least 10 characters containing uppercase, lowercase and numeric characters. This is a client-side check and can be bypassed; configure the matching Firebase Authentication password policy in the Console for server-side enforcement.

The Firebase Web App configuration is public client configuration. It is not a secret and does not grant database access by itself. Never place Firebase Admin SDK service-account JSON, private keys, privileged API tokens or passwords in browser code, Git history, or the first-launch configuration form.

## Required production hardening

Before real customer data is entered:

1. Confirm the Firebase project ID and authorized domains.
2. Enable Email/Password authentication and secure account recovery.
3. Create Cloud Firestore and deploy the current `firestore.rules` from this branch.
4. Register the Web App with Firebase App Check reCAPTCHA v3, enter its site key in the Firebase config form (or the Owner backup/security settings), and monitor valid traffic.
5. Deploy Cloud Functions, Storage rules and the scheduled backup; this requires a default Storage bucket, Cloud Scheduler and the Blaze billing plan. Verify a backup object is created and complete a restore drill before relying on it.
6. Configure Firebase Authentication's server-side password policy to match the registration policy.
7. Restrict Firebase/GCP IAM to named administrators and use MFA for privileged accounts.
8. Configure billing alerts, service monitoring and an incident-response contact.
9. Review and legally approve the starter privacy policy and terms, and publish a data-retention policy and support contact.
10. Review access logs and the owner-only audit history regularly.
11. Keep dependencies, Firebase SDKs and hosting security headers current.

## Important limitations

- No client-side application can promise that it is impossible to attack. Security depends on correct Firebase configuration, deployed rules, account protection, monitoring and operational response.
- The latest rules and Hosting headers in this repository are not live until deployed to the intended Firebase project.
- App Check, scheduled backup/restore functions and starter policy pages are implemented in source but are not live until Hosting, Storage rules and Functions are deployed. Restore and staff reassignment callables reject requests without a valid App Check token; scheduled backups require the default Storage bucket, Cloud Scheduler and billing/APIs.
- Audit history is append-only under the deployed rules, but events originate in the client and are not a tamper-proof or server-verified compliance ledger. A compromised or malicious member client could submit misleading event entries. Privileged Firebase project administrators can also change project configuration and deployed rules.
- Staff accounts currently share the staff permission set. Fine-grained per-feature permissions are not yet implemented.
- The PWA requires an internet connection for live authentication and billing data. Offline shell availability is not offline database synchronization.
