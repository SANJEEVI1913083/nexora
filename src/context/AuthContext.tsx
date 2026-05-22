"use client";

import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from "firebase/auth";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import type { UserProfile } from "@/types";
import {
  buildDeviceFingerprint,
  fetchUserProfile,
  getCachedProfileOffline,
  hasPendingHistoryIssues,
  saveUserProfile,
  saveUserProfileDeviceId,
  listReportJournalEntries,
  fetchDailyLogsForRange,
  appendChatJournal,
  listBlockLogsBetween,
  seedUserDocument,
  subscribeUserProfile,
} from "@/lib/data";
import { getFirebaseAuth } from "@/lib/firebase";
import { callGroqProxy } from "@/lib/aiClient";
import {
  buildWeeklyUserPayload,
  buildMonthlyUserPayload,
  buildReportPromptBundle,
} from "@/lib/reportGenerator";
import { flushPendingSync } from "@/lib/syncQueue";

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  signOutUser: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateLocalProfile: (next: UserProfile) => void;
  pendingHistory: boolean;
  refreshPendingHistory: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function syncUidCookie(uid: string): void {
  if (typeof document === "undefined") return;
  const secure = typeof window !== "undefined" && window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `nexora_uid=${encodeURIComponent(uid)}; path=/; max-age=31536000; SameSite=Lax${secure}`;
}

function clearUidCookie(): void {
  if (typeof document === "undefined") return;
  document.cookie = "nexora_uid=; path=/; max-age=0";
}

// NEXORA-FIX: U8 — generate crypto.randomUUID() or fallback deviceId on login
function getOrCreateDeviceId(): string {
  if (typeof window === "undefined") return "server";
  const stored = window.localStorage.getItem("nexora_device_id")?.trim() ?? "";
  if (stored) {
    return stored;
  }
  const deviceId =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : buildDeviceFingerprint();
  window.localStorage.setItem("nexora_device_id", deviceId);
  return deviceId;
}

// NEXORA-FIX: U8 — set localStorage keys nexora_device_id and nexora_uid, save to Firestore profile.deviceId
async function persistSessionMetadata(user: User): Promise<void> {
  if (typeof window === "undefined") return;
  const deviceId = getOrCreateDeviceId();
  window.localStorage.setItem("nexora_device_id", deviceId);
  window.localStorage.setItem("nexora_uid", user.uid);
  syncUidCookie(user.uid);
  await saveUserProfileDeviceId(user.uid, deviceId);
}

// NEXORA-FIX: U3 — collect missing weekly/monthly report targets since goalStartDate
function collectMissingReportTargets(
  goalStartDate: string,
  latestDate: string,
  existing: Set<string>
): Array<{ reportType: "weekly" | "monthly"; date: string }> {
  const targets: Array<{ reportType: "weekly" | "monthly"; date: string }> = [];
  try {
    const start = new Date(goalStartDate);
    const end = new Date(latestDate);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) {
      return targets;
    }

    // Calculate weekly report dates (every Sunday from first Sunday after goal start)
    const weeklyStart = new Date(start);
    const dayOfWeek = weeklyStart.getDay();
    weeklyStart.setDate(weeklyStart.getDate() + ((7 - dayOfWeek) % 7));
    for (
      let current = new Date(weeklyStart);
      current <= end;
      current.setDate(current.getDate() + 7)
    ) {
      const dateKey = `${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, "0")}-${String(current.getDate()).padStart(2, "0")}`;
      const id = `weekly:${dateKey}`;
      if (!existing.has(id)) {
        targets.push({ reportType: "weekly", date: dateKey });
      }
    }

    // Calculate monthly report dates (last day of each month)
    let monthlyCurrent = new Date(start.getFullYear(), start.getMonth() + 1, 0);
    if (monthlyCurrent < start) {
      monthlyCurrent = new Date(start.getFullYear(), start.getMonth() + 2, 0);
    }
    while (monthlyCurrent <= end) {
      const dateKey = `${monthlyCurrent.getFullYear()}-${String(monthlyCurrent.getMonth() + 1).padStart(2, "0")}-${String(monthlyCurrent.getDate()).padStart(2, "0")}`;
      const id = `monthly:${dateKey}`;
      if (!existing.has(id)) {
        targets.push({ reportType: "monthly", date: dateKey });
      }
      monthlyCurrent = new Date(
        monthlyCurrent.getFullYear(),
        monthlyCurrent.getMonth() + 2,
        0
      );
    }

    // Process oldest-first
    targets.sort((a, b) =>
      a.date < b.date
        ? -1
        : a.date > b.date
          ? 1
          : a.reportType.localeCompare(b.reportType)
    );
  } catch {
    // Silently ignore parsing errors
  }
  return targets;
}

// NEXORA-FIX: U3 — fetch block data for range, call Groq, save AI response to chat_journal with reportType and date
async function generateAndSaveReport(
  uid: string,
  profile: UserProfile,
  reportType: "weekly" | "monthly",
  reportDate: string
): Promise<void> {
  try {
    let fromDate: string;
    let rangeLabel: string;

    if (reportType === "weekly") {
      const end = new Date(reportDate);
      const start = new Date(end);
      start.setDate(start.getDate() - 6);
      fromDate = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-${String(start.getDate()).padStart(2, "0")}`;
      rangeLabel = `${fromDate} - ${reportDate}`;
    } else {
      const reportMonth = new Date(reportDate);
      fromDate = `${reportMonth.getFullYear()}-${String(reportMonth.getMonth() + 1).padStart(2, "0")}-01`;
      rangeLabel = `${reportMonth.getFullYear()}-${String(reportMonth.getMonth() + 1).padStart(2, "0")}`;
    }

    const logs = await listBlockLogsBetween(uid, fromDate, reportDate);
    const dailyLogs = await fetchDailyLogsForRange(uid, fromDate, reportDate);

    if (reportType === "weekly") {
      const payload = buildWeeklyUserPayload({
        profile: {
          goalText: profile.goalText,
          displayName: profile.displayName,
        },
        logs,
        daily: dailyLogs,
        rangeLabel,
      });
      const bundle = buildReportPromptBundle(reportType, payload);
      const response = await callGroqProxy({
        userId: uid,
        systemPrompt: bundle.systemPrompt,
        messages: [{ role: "user", content: bundle.userContent }],
      });
      await appendChatJournal(uid, {
        role: "assistant",
        content: response.response,
        timestamp: new Date().toISOString(),
        date: reportDate,
        reportType: "weekly",
      });
    } else {
      const payload = buildMonthlyUserPayload(
        { goalText: profile.goalText, displayName: profile.displayName },
        logs,
        rangeLabel
      );
      const bundle = buildReportPromptBundle(reportType, payload);
      const response = await callGroqProxy({
        userId: uid,
        systemPrompt: bundle.systemPrompt,
        messages: [{ role: "user", content: bundle.userContent }],
      });
      await appendChatJournal(uid, {
        role: "assistant",
        content: response.response,
        timestamp: new Date().toISOString(),
        date: reportDate,
        reportType: "monthly",
      });
    }
  } catch {
    // Silently fail — do not break UI on AI report generation failure
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [pendingHistory, setPendingHistory] = useState(false);

  const refreshPendingHistory = useCallback(async () => {
    if (!user) {
      setPendingHistory(false);
      return;
    }
    const activeProfile = profile ?? (await fetchUserProfile(user.uid));
    if (!activeProfile?.setupComplete || !activeProfile.goalStartDate) {
      setPendingHistory(false);
      return;
    }
    const pending = await hasPendingHistoryIssues(user.uid, activeProfile.goalStartDate);
    setPendingHistory(pending);
  }, [user, profile]);

  useEffect(() => {
    const auth = getFirebaseAuth();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setProfile(null);
        setPendingHistory(false);
        setLoading(false);
        return;
      }
      // NEXORA-FIX: U1 — flush pending sync writes on login
      await flushPendingSync();
      
      await persistSessionMetadata(nextUser);
      await seedUserDocument(nextUser.uid, nextUser.email ?? "");
      const remote = await fetchUserProfile(nextUser.uid);
      if (remote) {
        setProfile(remote);
      } else {
        const cached = await getCachedProfileOffline(nextUser.uid);
        setProfile(cached);
      }
      if (remote?.setupComplete && remote.goalStartDate) {
        const pending = await hasPendingHistoryIssues(
          nextUser.uid,
          remote.goalStartDate
        );
        setPendingHistory(pending);

        // NEXORA-FIX: U3 — check for missed weekly/monthly reports, generate oldest-first
        try {
          const today = new Date();
          const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
          const existing = new Set<string>();
          const reportEntries = await listReportJournalEntries(nextUser.uid);
          reportEntries.forEach((entry) => {
            if (entry.reportType) {
              existing.add(`${entry.reportType}:${entry.date}`);
            }
          });

          const missing = collectMissingReportTargets(remote.goalStartDate, todayKey, existing);
          for (const target of missing) {
            await generateAndSaveReport(nextUser.uid, remote, target.reportType, target.date);
          }
        } catch {
          // Silently ignore report generation errors on login
        }
      } else {
        setPendingHistory(false);
      }
      setLoading(false);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user) return;
    const unsub = subscribeUserProfile(user.uid, (next) => {
      setProfile(next);
    });
    return () => unsub();
  }, [user]);

  useEffect(() => {
    if (!user || !profile?.setupComplete || !profile.goalStartDate) return;
    void refreshPendingHistory();
  }, [user, profile, refreshPendingHistory]);

  const refreshProfile = useCallback(async () => {
    if (!user) return;
    const next = await fetchUserProfile(user.uid);
    setProfile(next);
  }, [user]);

  const signInWithGoogle = useCallback(async () => {
    const auth = getFirebaseAuth();
    const provider = new GoogleAuthProvider();
    await signInWithPopup(auth, provider);
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    const auth = getFirebaseAuth();
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const signUpWithEmail = useCallback(async (email: string, password: string) => {
    const auth = getFirebaseAuth();
    await createUserWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const sendPasswordReset = useCallback(async (email: string) => {
    const auth = getFirebaseAuth();
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const signOutUser = useCallback(async () => {
    const auth = getFirebaseAuth();
    await firebaseSignOut(auth);
    if (typeof window !== "undefined") {
      window.localStorage.removeItem("nexora_uid");
      window.localStorage.removeItem("nexora_device_id");
      clearUidCookie();
    }
  }, []);

  const updateLocalProfile = useCallback((next: UserProfile) => {
    setProfile(next);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      loading,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      sendPasswordReset,
      signOutUser,
      refreshProfile,
      updateLocalProfile,
      pendingHistory,
      refreshPendingHistory,
    }),
    [
      user,
      profile,
      loading,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      sendPasswordReset,
      signOutUser,
      refreshProfile,
      updateLocalProfile,
      pendingHistory,
      refreshPendingHistory,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}

export async function persistProfileDevice(userId: string, current: UserProfile) {
  const fingerprint = buildDeviceFingerprint();
  const next: UserProfile = { ...current, deviceId: fingerprint };
  await saveUserProfile(userId, next);
  return next;
}
