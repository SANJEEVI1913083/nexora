import { getFirebaseAuth } from "@/lib/firebase";
import { fetchUserSettings } from "@/lib/data";

// NEXORA-FIX: U2 — email service with sendNotification() calling /api/notify via fetch
export interface NotificationPayload {
  recipient: string;
  subject: string;
  body: string;
  htmlBody?: string;
}

export async function sendNotification(payload: NotificationPayload): Promise<boolean> {
  try {
    const auth = getFirebaseAuth();
    const user = auth.currentUser;
    if (!user) return false;

    // Check if notifications are enabled
    const settings = await fetchUserSettings(user.uid);
    if (!settings.notificationsOn) return false;

    const token = await user.getIdToken();
    const res = await fetch("/api/notify", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        userId: user.uid,
        subject: payload.subject,
        body: payload.body,
        htmlBody: payload.htmlBody,
      }),
    });

    if (!res.ok) {
      return false;
    }
    
    return true;
  } catch {
    return false; // Never break UI on email failure
  }
}
