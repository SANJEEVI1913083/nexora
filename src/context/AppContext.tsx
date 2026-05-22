"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import type { UserSettings } from "@/types";
import { defaultUserSettings, fetchUserSettings, subscribeUnreadChat } from "@/lib/data";
import { useAuth } from "@/context/AuthContext";
import { flushPendingSync } from "@/lib/syncQueue";

interface AppContextValue {
  settings: UserSettings;
  unreadAiReports: number;
  unreadHasReport: boolean;
  refreshAppState: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [settings, setSettings] = useState<UserSettings>(defaultUserSettings());
  const [unreadAiReports, setUnreadAiReports] = useState(0);
  const [unreadHasReport, setUnreadHasReport] = useState(false);

  const refreshAppState = useCallback(async () => {
    if (!user) {
      setSettings(defaultUserSettings());
      setUnreadAiReports(0);
      setUnreadHasReport(false);
      return;
    }
    const remote = await fetchUserSettings(user.uid);
    setSettings(remote);
  }, [user]);

  // NEXORA-FIX: U6 — subscribe to unread chat count in real-time
  useEffect(() => {
    if (!user) {
      setUnreadAiReports(0);
      setUnreadHasReport(false);
      return;
    }
    const unsub = subscribeUnreadChat(user.uid, ({ count, hasReport }) => {
      setUnreadAiReports(count);
      setUnreadHasReport(hasReport);
    });
    return () => unsub();
  }, [user]);

  // NEXORA-FIX: U1 — flush pending sync on app startup and window online event
  useEffect(() => {
    void flushPendingSync();

    const handleOnline = (): void => {
      void flushPendingSync();
    };

    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("online", handleOnline);
    };
  }, []);

  useEffect(() => {
    void refreshAppState();
  }, [refreshAppState]);

  const value = useMemo<AppContextValue>(
    () => ({
      settings,
      unreadAiReports,
      unreadHasReport,
      refreshAppState,
    }),
    [settings, unreadAiReports, unreadHasReport, refreshAppState]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used within AppProvider");
  }
  return ctx;
}
