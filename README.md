# INAB BD
**Internet Network Accounts & Billing** — ISP business management for Bangladesh.

- One subscription plan: **৳750/month**
- Unlimited customer records
- Bangla-first responsive Progressive Web App (PWA) plus native Flutter Android shell
- Installable from supported Android, iPhone, Windows and macOS browsers
- Firebase Authentication (Email/Password) and Cloud Firestore
- Tenant-scoped ISP workspaces, owner/staff permissions, assigned-staff and collected-by separation, and BDT currency formatting
- Owner-only, append-only activity/security history for customer, package, invoice, payment and expense changes

## Repository and branch
- Repository: `Digital24Online/INAB-BD`
- Working branch: `feature/full-isp-management`
- Pull request: https://github.com/Digital24Online/INAB-BD/pull/1

## Firebase setup and deployment
1. Open the existing Firebase project **inab-bd**.
2. Register a Firebase Web App and copy its web configuration.
3. On first launch, enter the Firebase Web App values. Include the exact default Storage bucket name; the Owner Backup screen can also save the bucket and App Check site key later.
4. Enable **Authentication → Sign-in method → Email/Password** and configure the server-side password policy.
5. Create a Cloud Firestore database and the project's default Cloud Storage bucket.
6. Register the Web App with Firebase App Check using reCAPTCHA v3. Enter the site key in the first-launch form or Owner → Backup settings. Restore and customer reassignment Cloud Functions require a valid App Check token.
7. Install Firebase CLI, sign in, and clone this repository.
8. Install Node dependencies and build the Hosting assets: `npm install && npm run build`.
9. Deploy the full stack: `firebase deploy --only firestore:rules,firestore:indexes,storage,functions,hosting`.
10. The scheduled backup requires the Blaze billing plan and Cloud Scheduler/Cloud Storage APIs. Verify a daily backup object and complete a restore drill before using real customer data.

The `.firebaserc` file selects project ID `inab-bd` by default. Confirm that this is the intended Firebase project before deploying.

Never put service-account JSON, private keys, or Admin SDK credentials in browser code. The Firebase web configuration is public client configuration; Firestore Security Rules are the security boundary.

## Implemented workflows
- Email/password registration, login, logout and password-reset email
- Multiple ISP workspaces per user, workspace selection and workspace creation
- Atomic workspace provisioning and retry-safe staff enrollment
- Owner-only single-use staff invitation tokens, invite revocation, staff access removal, isolated member records and tenant membership rules
- Firestore validation for customer-linked invoices/payments and transaction-bound invoice payment allocation
- Owner reassignment is performed only by an App Check-protected server callable; Firestore rules reject direct client-side assignment changes
- Firebase Storage rules restrict restore uploads to workspace owners, their own upload path, JSON content and files below 10 MB; client read/delete access is denied
- Immutable payment history, protected settled invoices and owner-only package administration
- Owner-only audit log; members cannot list other members or read private/audit collections
- Hosting security headers (CSP, HSTS, frame denial, MIME and referrer protections)
- Service worker caches only the public application shell, never arbitrary same-origin responses
- Customer records, package selection, monthly fee and activate/suspend controls
- Staff can read and manage only their assigned customers; owners retain full workspace access
- Owner-only customer reassignment updates all open/partial invoices in retry-safe batches while preserving settled invoices and historical payment collector records
- Staff cannot change customer billing identity/fees, manage packages, or access expenses, audit logs and backups
- Internet package create/edit
- Individual and bulk monthly invoice generation (offline-queueable batches)
- Deterministic customer-month invoice IDs to prevent duplicate billing
- Paginated customer, invoice, payment and expense lists
- Paginated bulk invoice generation with progress updates in small concurrent groups
- Invoice payment allocation, partial payments, offline-queueable payment batches and outstanding balances
- Persistent Firestore browser cache and offline shell caching after the first successful online load
- Printable invoices and payment receipts (browser Print / Save as PDF)
- Expense recording, server-aggregated dashboard totals, 12-month reports and CSV export
- Owner-only paginated full-workspace JSON backup export (customers, packages, invoices, payments, expenses, members and audit history)
- Owner-only manual JSON restore merges editable workspace records only; unsigned uploaded files cannot inject invoice, payment or audit history
- Owner-only scheduled Cloud Backup restore recovers missing financial and audit records from server-generated private backups without overwriting existing immutable history
- Owner UI to list available scheduled Cloud Backups and restore a selected date
- Daily scheduled Cloud Storage backups for tenant subcollections (excluding private invitation codes), with 30-day retention cleanup; staff membership documents are intentionally excluded from restore to prevent accidental access reactivation
- Published starter Privacy Policy and Terms pages
- Staff report separating Assigned Customers from Collected By payment totals
- PWA manifest, app icon, in-app install / Add to Home Screen guidance and restricted service-worker shell caching
- Android launcher uses the INAB BD brand icon; Cloud Functions target the supported Node.js 22 runtime
- First-launch Firebase configuration form (stores only public web config in that browser)
- Firebase Hosting deployment configuration and strict security headers

## Firestore data model
- `tenants/{tenantId}`: ISP workspace metadata
- `tenants/{tenantId}/members/{uid}`: membership and role
- `tenants/{tenantId}/private/invite/invites/{inviteId}`: owner-managed, single-use staff invitation tokens
- Tenant subcollections: `customers`, `plans`, `invoices`, `payments`, `expenses`, `settings`, `auditLogs`
- `users/{uid}/workspaces/{tenantId}`: the user's workspace list

Firestore rules enforce membership at the tenant boundary. Vite bundles the Firebase SDK into same-origin assets. The service worker caches the app shell and loaded static bundles; Firestore persistent local cache supports previously loaded data and queued batch writes while offline. First launch, uncached records, authentication refresh, server aggregates and some queries still require internet. Offline mode is best-effort and not a replacement for tested local-first SQLite.

## Remaining production requirements
- Enter the actual Firebase Web App configuration in the first-launch setup screen.
- Create/confirm Firestore in the Firebase Console and deploy the included rules.
- Deploy Hosting and verify the live domain and Authentication authorized domains.
- Set the Firebase Authentication password policy to enforce the registration screen's 10-character mixed-case/numeric rule, and configure/enforce Firebase App Check after monitoring.
- Review and legally approve the starter `public/privacy.html` and `public/terms.html`, publish a support contact, configure monitoring/alerts, and run documented backup/restore drills. Daily scheduled backups and server-side restore code are included but require successful production deployment and Storage bucket setup.
- Configure real billing collection for INAB BD's own **৳750/month** subscription. The price is recorded/displayed, but automated subscription charging is not integrated.
- The repository includes a native Flutter Android WebView shell plus the responsive PWA for iPhone, Windows and macOS browsers. The Android shell loads `https://inab-bd.web.app`; Firebase Hosting must be deployed before first launch. The shell is not a fully native Flutter rewrite of the billing workflows.

Security controls are defense-in-depth, not a guarantee that an internet-facing application can never be attacked. Review `SECURITY.md` and complete the production controls before handling real customer data.

## Verification
- Web: `npm install`, `npm run check`, `npm test`, `npm run build`.
- Firestore Rules: `npm run test:rules` (Firebase Emulator).
- Storage Rules: `npm run test:storage` (Firebase Firestore + Storage Emulators).
- Android: `cd mobile && flutter pub get && flutter analyze && flutter test`; the integrated GitHub Actions workflow uses JDK 21, builds a release APK and verifies its signature, certificate fingerprint, package ID and version code.
- For a stable production signing key, add GitHub Actions secrets `INAB_KEYSTORE_BASE64`, `INAB_KEYSTORE_PASSWORD`, `INAB_KEY_ALIAS` and optionally `INAB_KEY_PASSWORD`. Without them, CI generates an ephemeral test key; that APK is test-only and cannot be used for update-safe production distribution.


## Backup and restore deployment notes

- Create/enable the Firebase Storage default bucket before using Restore. Enter the exact Firebase default bucket name in the Owner Backup screen; the value is stored in that browser's Firebase config.
- `dailyWorkspaceBackup` runs daily at 02:00 Asia/Dhaka and retains the latest 30 days of backup objects under `inab-bd-backups/`.
- `restoreWorkspaceBackup` accepts only an authenticated workspace Owner and a JSON object uploaded under that user's workspace-specific restore path. It merges only editable collections (`customers`, `plans`, `expenses`, `settings`) in chunks; it deliberately skips unsigned invoice, payment and audit history, and never deletes records or restores member documents/invitation tokens.
- `restoreScheduledWorkspaceBackup` accepts only an authenticated workspace Owner and a server-generated private Cloud Backup object for the same workspace/date. It can add missing invoices, payments and audit records but never overwrites existing immutable financial/audit history.
- Manual uploaded restore is limited to 10 MB; scheduled Cloud Backup restore is limited to 100 MB and both are limited to 20,000 records per request. A failed multi-batch restore may have committed earlier chunks; re-running the same backup is safe/idempotent for the same document IDs.
- Cloud Functions, Cloud Scheduler and Storage require the relevant Google Cloud services and billing to be enabled. Do not treat scheduled backups as active until a successful object is visible in Cloud Storage and a restore drill has succeeded.
- The included Privacy Policy and Terms are starter drafts, not legal advice. Replace them with reviewed business/legal documents before collecting real customer information.
