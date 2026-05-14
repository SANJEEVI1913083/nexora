import admin from "firebase-admin";

let initialized = false;

function tryInitFromEnv(): boolean {
  if (initialized) {
    return true;
  }
  if (admin.apps.length > 0) {
    initialized = true;
    return true;
  }
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw || raw.trim() === "") {
    return false;
  }
  try {
    const parsed = JSON.parse(raw) as Record<string, string | undefined>;
    admin.initializeApp({
      credential: admin.credential.cert({
        projectId: parsed.project_id,
        clientEmail: parsed.client_email,
        privateKey: parsed.private_key?.replace(/\\n/g, "\n"),
      }),
    });
    initialized = true;
    return true;
  } catch {
    return false;
  }
}

export function isFirebaseAdminConfigured(): boolean {
  return tryInitFromEnv();
}

export function getFirebaseAdminDb(): admin.firestore.Firestore {
  if (!tryInitFromEnv()) {
    throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON is not set or invalid.");
  }
  return admin.firestore();
}

export function getFirebaseAdminAuth(): admin.auth.Auth {
  if (!tryInitFromEnv()) {
    throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON is not set or invalid.");
  }
  return admin.auth();
}
