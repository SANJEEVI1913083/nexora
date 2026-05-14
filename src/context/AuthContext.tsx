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
  seedUserDocument,
  subscribeUserProfile,
} from "@/lib/data";
import { getFirebaseAuth } from "@/lib/firebase";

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

async function persistSessionMetadata(user: User): Promise<void> {
  if (typeof window === "undefined") return;
  const fingerprint = buildDeviceFingerprint();
  window.localStorage.setItem("nexora_device_id", fingerprint);
  window.localStorage.setItem("nexora_uid", user.uid);
  syncUidCookie(user.uid);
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
