// Reference only: enter these public Web App values in the first-launch setup screen.
// App Check site key and Storage bucket can also be configured in Owner > Backup settings.
// Never put service-account credentials or private keys in this file.
export const firebaseConfig = {
  apiKey: "YOUR_FIREBASE_WEB_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  appId: "YOUR_FIREBASE_APP_ID",
  storageBucket: "YOUR_PROJECT_ID.firebasestorage.app",
  appCheckSiteKey: "YOUR_RECAPTCHA_V3_SITE_KEY"
};