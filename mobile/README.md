# INAB BD Android shell

This Flutter application provides a native Android installable shell for the INAB BD web application. It loads the HTTPS Firebase Hosting origin configured with `--dart-define=INAB_BD_URL=...`.

The hosted PWA contains the business workflows, Firebase Authentication, Firestore tenant isolation, persistent browser cache and offline application shell. The native shell does not copy or reuse Digital 24 Online Billing's Firebase configuration, database, signing key or business identity.

The first launch requires the INAB BD Hosting site to be deployed. Offline access is available only after the web app has been opened successfully and its shell/data have been cached by the WebView.