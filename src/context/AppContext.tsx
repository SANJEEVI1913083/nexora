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
import { countUnreadReports, defaultUserSettings, fetchUserSettings } from "@/lib/data";
import { useAuth } from "@/context/AuthContext";

interface AppContextValue {
  settings: UserSettings;
  unreadAiReports: number;
  refreshAppState: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [settings, setSettings] = useState<UserSettings>(defaultUserSettings());
  const [unreadAiReports, setUnreadAiReports] = useState(0);

  const refreshAppState = useCallback(async () => {
    if (!user) {
      setSettings(defaultUserSettings());
      setUnreadAiReports(0);
      return;
    }
    const remote = await fetchUserSettings(user.uid);
    setSettings(remote);
    const unread = await countUnreadReports(user.uid);
    setUnreadAiReports(unread);
  }, [user]);

  useEffect(() => {
    void refreshAppState();
  }, [refreshAppState]);

  const value = useMemo<AppContextValue>(
    () => ({
      settings,
      unreadAiReports,
      refreshAppState,
    }),
    [settings, unreadAiReports, refreshAppState]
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
