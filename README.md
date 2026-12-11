# INAB BD
**Internet Network Accounts & Billing** — ISP business management for Bangladesh.

- One subscription plan: **৳750/month**
- Unlimited customer records
- Responsive Progressive Web App (PWA), installable from supported Android, iPhone, Windows and macOS browsers
- Firebase Authentication (Email/Password) + Cloud Firestore
- Tenant-scoped data model; each ISP's records live under its own tenant
- Bangla-first interface with BDT currency formatting

## Repository
The working implementation and this documentation are maintained in `Digital24Online/INAB-BD`.

## Firebase setup
1. In Firebase Console, open project **inab-bd**.
2. Register a Web App and copy its Firebase web configuration.
3. Copy `firebase-config.example.js` to `firebase-config.js`; replace all placeholder values. This local file is git-ignored.
4. Enable Authentication → Sign-in method → Email/Password.
5. Create a Cloud Firestore database.
6. Deploy the included rules: `firebase deploy --only firestore:rules`.
7. Deploy hosting: `firebase deploy --only hosting`.

Do not put service-account JSON, private keys, or admin credentials in browser code.

## Included workflows
- Multiple ISP workspaces per user with workspace selection after sign-in
- Atomic workspace creation and retry-safe staff enrollment
- Activate / suspend customer connections
- Invoice duplicate protection using deterministic customer-month invoice IDs
- Bulk billing progress updates in small concurrent groups
- Print invoices and payment receipts, with browser Save as PDF
- Email/password sign-up, sign-in, sign-out and password reset email
- PWA install manifest, app icon and cached application shell
- Create an ISP workspace or join one using its workspace ID and join code
- Dashboard totals
- Add/edit customer records and internet packages
- Bulk monthly invoice generation with duplicate-month protection
- Invoice generation, payment collection, atomic invoice payment allocation and outstanding balance
- Expense recording and monthly report
- Staff member enrollment using workspace ID + join code (join code is owner-only)

## Data model
`tenants/{tenantId}` stores workspace metadata.
`tenants/{tenantId}/members/{uid}` stores membership and role. The staff join code is stored separately in the owner-only `tenants/{tenantId}/private/invite` document.
`customers`, `plans`, `invoices`, `payments`, `expenses`, and `settings` are tenant subcollections.
All application records are scoped to the selected tenant. Firestore rules enforce membership at the tenant boundary.

## Important operational notes
- The web Firebase config is public client configuration, not a secret; Firestore Security Rules are the security boundary.
- Workspace join codes should be shared only with authorized staff and rotated if exposed.
- This repository does not contain production payment-gateway credentials or a payment processor integration.
- Monthly subscription collection for INAB BD itself is an operator workflow; the in-app ৳750 plan is the commercial pricing decision, not an automatic charge.
- A real production deployment still requires the Firebase Web App config, Firebase Hosting domain, privacy/terms pages, monitoring, backups, and operational support setup.

## Current implementation boundary
The source code and Firestore rules are committed on the `feature/full-isp-management` branch for review. Firebase project Web App configuration is intentionally not committed; the runtime cannot authenticate or access Firestore until `firebase-config.js` is supplied for the existing `inab-bd` Firebase project. This is a PWA/web application, not yet separate native Android/iOS/Windows/macOS binaries. The service worker caches the application shell; live account and billing data still require an internet connection.
