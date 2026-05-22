# NEXORA Environment Variables

The following environment variables are required for NEXORA to function correctly. 

## Firebase Admin SDK (Server-Side)
Required for secure backend operations, AI proxying, and notifications.

**Option A — individual fields (recommended for Vercel):**
- `FIREBASE_ADMIN_PROJECT_ID` - Your Firebase project ID.
- `FIREBASE_ADMIN_CLIENT_EMAIL` - The service account client email (`firebase-adminsdk-xxxxx@your-project.iam.gserviceaccount.com`).
- `FIREBASE_ADMIN_PRIVATE_KEY` - The service account private key (e.g., `"-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"`).

**Option B — single JSON blob (legacy):**
- `FIREBASE_SERVICE_ACCOUNT_JSON` - Full service account JSON as a single string.

## AI Integrations (Server-Side)
Required for the behavioral coach and scheduling algorithms.
- `GROQ_API_KEY` - Your Groq API key (starts with `gsk_`).
- `GEMINI_API_KEY` - Your Google Gemini API key (fallback provider).

## Email Notifications (Server-Side)
Required for sending email reminders and notifications via SMTP.
- `EMAIL_HOST` - SMTP server hostname (e.g., `smtp.gmail.com`).
- `EMAIL_PORT` - SMTP server port (usually `587` or `465`).
- `EMAIL_USER` - SMTP username or sender email address.
- `EMAIL_PASS` - SMTP password or app-specific password.

## Firebase Client Configuration (Client-Side)
Public configuration used by the browser to connect to Firebase.
- `NEXT_PUBLIC_FIREBASE_API_KEY`
- `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
- `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
- `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
- `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
- `NEXT_PUBLIC_FIREBASE_APP_ID`
