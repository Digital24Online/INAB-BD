# INAB BD
**Internet Network Accounts & Billing** — ISP business management for Bangladesh.

- One subscription plan: **৳750/month**
- Unlimited customer records
- Bangla-first responsive Progressive Web App (PWA)
- Installable from supported Android, iPhone, Windows and macOS browsers
- Firebase Authentication (Email/Password) and Cloud Firestore
- Tenant-scoped ISP workspaces, owner/staff permissions and BDT currency formatting
- Owner-only, append-only activity/security history for customer, package, invoice, payment and expense changes

## Repository and branch
- Repository: `Digital24Online/INAB-BD`
- Working branch: `feature/full-isp-management`
- Pull request: https://github.com/Digital24Online/INAB-BD/pull/1

## Firebase setup and deployment
1. Open the existing Firebase project **inab-bd**.
2. Register a Firebase Web App and copy its web configuration.
3. On first launch, enter the Firebase Web App values in the in-app setup screen. Alternatively, copy `firebase-config.example.js` to `firebase-config.js` and replace every placeholder; the real config file is git-ignored.
4. Enable **Authentication → Sign-in method → Email/Password**.
5. Create a Cloud Firestore database.
6. Install Firebase CLI, sign in, and clone this repository.
7. Deploy Firestore rules: `firebase deploy --only firestore:rules,firestore:indexes`.
8. Deploy the PWA: `firebase deploy --only hosting`.

The `.firebaserc` file selects project ID `inab-bd` by default. Confirm that this is the intended Firebase project before deploying.

Never put service-account JSON, private keys, or Admin SDK credentials in browser code. The Firebase web configuration is public client configuration; Firestore Security Rules are the security boundary.

## Implemented workflows
- Email/password registration, login, logout and password-reset email
- Multiple ISP workspaces per user, workspace selection and workspace creation
- Atomic workspace provisioning and retry-safe staff enrollment
- Owner-only single-use staff invitation tokens, invite revocation, staff access removal, isolated member records and tenant membership rules
- Firestore validation for customer-linked invoices/payments and transaction-bound invoice payment allocation
- Immutable payment history, protected settled invoices and owner-only package administration
- Owner-only audit log; members cannot list other members or read private/audit collections
- Hosting security headers (CSP, HSTS, frame denial, MIME and referrer protections)
- Service worker caches only the public application shell, never arbitrary same-origin responses
- Customer records, package selection, monthly fee and activate/suspend controls
- Internet package create/edit
- Individual and bulk monthly invoice generation
- Deterministic customer-month invoice IDs to prevent duplicate billing
- Paginated customer, invoice, payment and expense lists
- Paginated bulk invoice generation with progress updates in small concurrent groups
- Invoice payment allocation, partial payments and outstanding balances
- Printable invoices and payment receipts (browser Print / Save as PDF)
- Expense recording, server-aggregated dashboard totals, 12-month reports and CSV export
- Owner-only full-workspace JSON backup export (customers, packages, invoices, payments, expenses, members and audit history)
- PWA manifest, app icon, in-app install / Add to Home Screen guidance and restricted service-worker shell caching
- First-launch Firebase configuration form (stores only public web config in that browser)
- Firebase Hosting deployment configuration and strict security headers

## Firestore data model
- `tenants/{tenantId}`: ISP workspace metadata
- `tenants/{tenantId}/members/{uid}`: membership and role
- `tenants/{tenantId}/private/invites/{inviteId}`: owner-managed, single-use staff invitation tokens
- Tenant subcollections: `customers`, `plans`, `invoices`, `payments`, `expenses`, `settings`, `auditLogs`
- `users/{uid}/workspaces/{tenantId}`: the user's workspace list

Firestore rules enforce membership at the tenant boundary. The service worker caches local application-shell files only. Firebase SDK loading, authentication and live billing data require an internet connection; full offline operation is not implemented.

## Remaining production requirements
- Enter the actual Firebase Web App configuration in the first-launch setup screen (or supply `firebase-config.js` locally).
- Create/confirm Firestore in the Firebase Console and deploy the included rules.
- Deploy Hosting and verify the live domain and Authentication authorized domains.
- Set the Firebase Authentication password policy to enforce the registration screen's 10-character mixed-case/numeric rule, and configure/enforce Firebase App Check after monitoring.
- Prepare privacy policy and terms, monitoring, scheduled automated backups/restore drills, support and operational processes. An owner-only manual JSON export is included.
- Configure real billing collection for INAB BD's own **৳750/month** subscription. The price is recorded/displayed, but automated subscription charging is not integrated.
- This repository is a PWA/web application, not separate native Android, iOS, Windows or macOS binaries.

Security controls are defense-in-depth, not a guarantee that an internet-facing application can never be attacked. Review `SECURITY.md` and complete the production controls before handling real customer data.

The seven explicitly deferred checks (Analyze, Tests, Signing Key, CI, Android Release Build, APK Signature and APK Package verification) have not been run.
