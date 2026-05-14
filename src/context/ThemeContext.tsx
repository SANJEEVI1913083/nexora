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

import type { ThemePreference } from "@/types";
import { fetchUserSettings, saveUserSettings } from "@/lib/data";
import { useAuth } from "@/context/AuthContext";

type ResolvedTheme = "dark" | "light";

interface ThemeContextValue {
  preference: ThemePreference;
  resolved: ResolvedTheme;
  setPreference: (value: ThemePreference) => Promise<void>;
  hydrated: boolean;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function readSystemTheme(): ResolvedTheme {
  if (typeof window === "undefined") return "dark";
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function applyDomTheme(resolved: ResolvedTheme): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.theme = resolved;
  root.classList.toggle("nexora-light", resolved === "light");
  root.classList.toggle("nexora-dark", resolved === "dark");
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [preference, setPreferenceState] = useState<ThemePreference>("dark");
  const [resolved, setResolved] = useState<ResolvedTheme>("dark");
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const listener = () => {
      if (preference === "system") {
        const next = readSystemTheme();
        setResolved(next);
        applyDomTheme(next);
      }
    };
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, [preference]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!user) {
        const stored =
          typeof window !== "undefined"
            ? (window.localStorage.getItem("nexora_theme") as ThemePreference | null)
            : null;
        const pref: ThemePreference =
          stored === "light" || stored === "dark" || stored === "system"
            ? stored
            : "dark";
        const nextResolved = pref === "system" ? readSystemTheme() : pref;
        if (!cancelled) {
          setPreferenceState(pref);
          setResolved(nextResolved);
          applyDomTheme(nextResolved);
          setHydrated(true);
        }
        return;
      }
      const remote = await fetchUserSettings(user.uid);
      if (cancelled) return;
      setPreferenceState(remote.theme);
      const nextResolved =
        remote.theme === "system" ? readSystemTheme() : remote.theme;
      setResolved(nextResolved);
      applyDomTheme(nextResolved);
      window.localStorage.setItem("nexora_theme", remote.theme);
      setHydrated(true);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const setPreference = useCallback(
    async (value: ThemePreference) => {
      setPreferenceState(value);
      window.localStorage.setItem("nexora_theme", value);
      const nextResolved = value === "system" ? readSystemTheme() : value;
      setResolved(nextResolved);
      applyDomTheme(nextResolved);
      if (user) {
        const current = await fetchUserSettings(user.uid);
        await saveUserSettings(user.uid, { ...current, theme: value });
      }
    },
    [user]
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      preference,
      resolved,
      setPreference,
      hydrated,
    }),
    [preference, resolved, setPreference, hydrated]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within ThemeProvider");
  }
  return ctx;
}
