// NEXORA-FIX: BUG-5 — Firebase Admin SDK initialization with env vars
import { initializeApp, getApps, cert, type App } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";

let adminApp: App | null = null;

function tryInitFromServiceAccountJson(): boolean {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw?.trim()) return false;
  try {
    const parsed = JSON.parse(raw) as Record<string, string | undefined>;
    initializeApp({
      credential: cert({
        projectId: parsed.project_id,
        clientEmail: parsed.client_email,
        privateKey: parsed.private_key?.replace(/\\n/g, "\n"),
      }),
    });
    return true;
  } catch {
    return false;
  }
}

function getAdminApp(): App {
  if (adminApp) return adminApp;
  if (getApps().length > 0) {
    adminApp = getApps()[0]!;
    return adminApp;
  }

  if (tryInitFromServiceAccountJson()) {
    adminApp = getApps()[0]!;
    return adminApp;
  }

  const serviceAccount = {
    projectId: process.env.FIREBASE_ADMIN_PROJECT_ID,
    clientEmail: process.env.FIREBASE_ADMIN_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n"),
  };

  if (!serviceAccount.projectId || !serviceAccount.clientEmail || !serviceAccount.privateKey) {
    throw new Error(
      "Firebase Admin SDK is not configured. " +
        "Please set FIREBASE_ADMIN_PROJECT_ID, FIREBASE_ADMIN_CLIENT_EMAIL, " +
        "and FIREBASE_ADMIN_PRIVATE_KEY in your environment variables (.env.local for dev, Vercel env for production). " +
        "Alternatively, set FIREBASE_SERVICE_ACCOUNT_JSON to the full service account JSON."
    );
  }

  adminApp = initializeApp({ credential: cert(serviceAccount) });
  return adminApp;
}

export function isFirebaseAdminConfigured(): boolean {
  try {
    getAdminApp();
    return true;
  } catch {
    return false;
  }
}

export function getAdminFirestore() {
  return getFirestore(getAdminApp());
}

export function getAdminAuth() {
  return getAuth(getAdminApp());
}

/** @deprecated Use getAdminFirestore */
export function getFirebaseAdminDb() {
  return getAdminFirestore();
}

/** @deprecated Use getAdminAuth */
export function getFirebaseAdminAuth() {
  return getAdminAuth();
}
