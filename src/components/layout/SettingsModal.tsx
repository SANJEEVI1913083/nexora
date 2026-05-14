"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";

import type { ThemePreference, UserSettings } from "@/types";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { useApp } from "@/context/AppContext";
import {
  defaultUserSettings,
  fetchUserSettings,
  formatLocalDateKey,
  saveUserSettings,
} from "@/lib/data";

type SettingsTab = "profile" | "preferences" | "sound" | "notifications" | "about";

const tabs: { id: SettingsTab; label: string }[] = [
  { id: "profile", label: "Profile" },
  { id: "preferences", label: "Preferences" },
  { id: "sound", label: "Sound" },
  { id: "notifications", label: "Notifications" },
  { id: "about", label: "About" },
];

function TabButton({
  active,
  children,
  onClick,
}: {
  active: boolean;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        "rounded-lg px-3 py-2 text-left text-sm font-semibold transition",
        active
          ? "bg-accent-orange/15 text-accent-orange"
          : "text-muted hover:bg-surface2 hover:text-txt",
      ].join(" ")}
    >
      {children}
    </button>
  );
}

export interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
}

export function SettingsModal({ open, onClose }: SettingsModalProps) {
  const router = useRouter();
  const { user, profile } = useAuth();
  const { preference, setPreference } = useTheme();
  const { refreshAppState } = useApp();
  const [tab, setTab] = useState<SettingsTab>("preferences");
  const [localSettings, setLocalSettings] = useState<UserSettings>(defaultUserSettings());

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!user) return;
      const remote = await fetchUserSettings(user.uid);
      if (!cancelled) {
        setLocalSettings(remote);
      }
    }
    if (open) {
      void load();
    }
    return () => {
      cancelled = true;
    };
  }, [open, user]);

  const streakDays = useMemo(() => {
    if (!profile?.createdAt) return 0;
    const created = new Date(profile.createdAt);
    const diff = Date.now() - created.getTime();
    return Math.max(0, Math.floor(diff / (1000 * 60 * 60 * 24)));
  }, [profile]);

  const goalStreak = useMemo(() => {
    if (!profile?.goalStartDate) return 0;
    const start = new Date(profile.goalStartDate);
    const diff = Date.now() - start.getTime();
    return Math.max(0, Math.floor(diff / (1000 * 60 * 60 * 24)) + 1);
  }, [profile]);

  const persistSound = useMemo(
    () => async (next: UserSettings) => {
      if (!user) return;
      await saveUserSettings(user.uid, next);
      await refreshAppState();
    },
    [refreshAppState, user]
  );

  const panel = (
    <motion.aside
      key="settings-panel"
      initial={{ x: -360, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: -360, opacity: 0 }}
      transition={{ type: "spring", stiffness: 320, damping: 32 }}
      className="absolute inset-y-0 left-0 flex w-full max-w-sm flex-col border-r border-surface2 bg-surface shadow-card"
      role="dialog"
      aria-modal="true"
      aria-label="Settings"
    >
      <div className="flex items-center justify-between border-b border-surface2 px-4 py-3">
        <h2 className="text-2xl tracking-display">Settings</h2>
        <button
          type="button"
          onClick={onClose}
          className="rounded-full px-3 py-1 text-sm text-muted transition hover:text-txt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
        >
          Close
        </button>
      </div>
      <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 py-4 scrollbar-thin">
        <nav className="grid gap-1">
          {tabs.map((item) => (
            <TabButton key={item.id} active={tab === item.id} onClick={() => setTab(item.id)}>
              {item.label}
            </TabButton>
          ))}
        </nav>
        <div className="flex-1 rounded-xl border border-surface2 bg-surface2/40 p-4">
          {tab === "profile" ? (
            <div className="flex flex-col gap-3">
              <p className="text-sm text-muted">
                Update your discipline profile, goals, and block architecture.
              </p>
              <Button
                type="button"
                onClick={() => {
                  onClose();
                  router.push("/setup?mode=edit");
                }}
              >
                Open profile wizard
              </Button>
            </div>
          ) : null}
          {tab === "preferences" ? (
            <div className="flex flex-col gap-4">
              <p className="text-sm text-muted">Theme preference syncs to your account.</p>
              <div className="grid gap-2">
                {(
                  [
                    { id: "dark", label: "Dark" },
                    { id: "light", label: "Light" },
                    { id: "system", label: "System" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void setPreference(item.id as ThemePreference)}
                    className={[
                      "rounded-lg border px-3 py-2 text-left text-sm font-semibold transition",
                      preference === item.id
                        ? "border-accent-orange bg-accent-orange/10 text-accent-orange"
                        : "border-surface2 text-txt2 hover:border-accent-orange/50",
                    ].join(" ")}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          {tab === "sound" ? (
            <div className="flex flex-col gap-4">
              <label className="flex flex-col gap-2 text-sm text-muted">
                Master volume
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={localSettings.masterVolume}
                  onChange={(event) => {
                    const value = Number.parseInt(event.target.value, 10);
                    setLocalSettings((prev) => {
                      const next = { ...prev, masterVolume: value };
                      queueMicrotask(() => {
                        void persistSound(next);
                      });
                      return next;
                    });
                  }}
                  className="accent-accent-orange"
                />
              </label>
              <label className="flex flex-col gap-2 text-sm text-muted">
                Block alarm
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={localSettings.blockAlarmVol}
                  onChange={(event) => {
                    const value = Number.parseInt(event.target.value, 10);
                    setLocalSettings((prev) => {
                      const next = { ...prev, blockAlarmVol: value };
                      queueMicrotask(() => {
                        void persistSound(next);
                      });
                      return next;
                    });
                  }}
                  className="accent-accent-orange"
                />
              </label>
              <label className="flex flex-col gap-2 text-sm text-muted">
                Pomodoro study-end alarm
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={localSettings.pomodoroAlarmVol}
                  onChange={(event) => {
                    const value = Number.parseInt(event.target.value, 10);
                    setLocalSettings((prev) => {
                      const next = { ...prev, pomodoroAlarmVol: value };
                      queueMicrotask(() => {
                        void persistSound(next);
                      });
                      return next;
                    });
                  }}
                  className="accent-accent-orange"
                />
              </label>
              <label className="flex flex-col gap-2 text-sm text-muted">
                Pomodoro break-end alarm
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={localSettings.breakAlarmVol}
                  onChange={(event) => {
                    const value = Number.parseInt(event.target.value, 10);
                    setLocalSettings((prev) => {
                      const next = { ...prev, breakAlarmVol: value };
                      queueMicrotask(() => {
                        void persistSound(next);
                      });
                      return next;
                    });
                  }}
                  className="accent-accent-orange"
                />
              </label>
              <label className="flex items-center gap-2 text-sm text-muted">
                <input
                  type="checkbox"
                  checked={localSettings.soundOn}
                  onChange={(event) => {
                    const next = { ...localSettings, soundOn: event.target.checked };
                    setLocalSettings(next);
                    void persistSound(next);
                  }}
                  className="h-4 w-4 accent-accent-orange"
                />
                Enable programmatic audio cues
              </label>
            </div>
          ) : null}
          {tab === "notifications" ? (
            <div className="flex flex-col gap-3 text-sm text-muted">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={localSettings.notificationsOn}
                  onChange={(event) => {
                    const next = { ...localSettings, notificationsOn: event.target.checked };
                    setLocalSettings(next);
                    void persistSound(next);
                  }}
                  className="h-4 w-4 accent-accent-orange"
                />
                Email notifications (requires verified email in profile)
              </label>
              {!profile?.email ? (
                <p className="text-accent-yellow">
                  Add a verified email in your profile to enable reminders.
                </p>
              ) : null}
              <p>
                Morning reminder fires five minutes before your planned wake window. Sleep
                reminder arrives thirty minutes before your planned sleep time.
              </p>
            </div>
          ) : null}
          {tab === "about" ? (
            <div className="flex flex-col gap-2 text-sm text-muted">
              <p className="text-lg font-semibold text-txt">NEXORA</p>
              <p>Version 0.1</p>
              <p>Owner: Sanvi</p>
              <p>Today: {formatLocalDateKey(new Date())}</p>
              <p>Account streak: {streakDays} days</p>
              <p>Goal streak: {goalStreak} days</p>
            </div>
          ) : null}
        </div>
      </div>
    </motion.aside>
  );

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              onClose();
            }
          }}
        >
          {panel}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
