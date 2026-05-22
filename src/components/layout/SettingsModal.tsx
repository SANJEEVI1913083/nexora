"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Clock } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { FirebaseError } from "firebase/app";

import type { ThemePreference, UserSettings } from "@/types";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { TimePicker } from "@/components/ui/TimePicker";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { useApp } from "@/context/AppContext";
import { getAuthErrorMessage } from "@/lib/authErrors";
import {
  addDaysKey,
  defaultUserSettings,
  diffMinutes,
  fetchDailyLog,
  fetchUserSettings,
  formatLocalDateKey,
  saveDailyLog,
  saveUserSettings,
} from "@/lib/data";
import { clearTimerState } from "@/lib/timerPersistence";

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
  const pathname = usePathname();
  const { user, profile, signOutUser } = useAuth();
  const { preference, setPreference } = useTheme();
  const { refreshAppState } = useApp();
  const [tab, setTab] = useState<SettingsTab>("preferences");
  const [localSettings, setLocalSettings] = useState<UserSettings>(defaultUserSettings());
  const [wakeSleepOpen, setWakeSleepOpen] = useState(false);
  const [todayWake, setTodayWake] = useState("06:00");
  const [yesterdaySleep, setYesterdaySleep] = useState("22:00");
  const [wakeSleepBusy, setWakeSleepBusy] = useState(false);
  const [wakeSleepWarning, setWakeSleepWarning] = useState<string | null>(null);
  const [mismatchBanner, setMismatchBanner] = useState<string | null>(null);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const todayKey = useMemo(() => formatLocalDateKey(new Date()), []);
  const yesterdayKey = useMemo(() => addDaysKey(todayKey, -1), [todayKey]);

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

  useEffect(() => {
    if (!wakeSleepOpen || !user) return;
    const uid = user.uid;
    let cancelled = false;
    async function loadWakeSleep() {
      const [today, yesterday] = await Promise.all([
        fetchDailyLog(uid, todayKey),
        fetchDailyLog(uid, yesterdayKey),
      ]);
      if (cancelled) return;
      setTodayWake(today?.wakeTime || profile?.wakeTime || "06:00");
      setYesterdaySleep(yesterday?.sleepTime || profile?.sleepTime || "22:00");
      const pastNoon = new Date().getHours() >= 12;
      setWakeSleepWarning(
        pastNoon
          ? "Morning entry for today has passed 12 PM. Changes are still saved but the day's schedule will not be re-optimised."
          : null
      );
    }
    void loadWakeSleep();
    return () => {
      cancelled = true;
    };
  }, [profile, todayKey, user, wakeSleepOpen, yesterdayKey]);

  async function handleSaveWakeSleep() {
    if (!user || !profile) return;
    setWakeSleepBusy(true);
    setMismatchBanner(null);
    try {
      const todayLog = await fetchDailyLog(user.uid, todayKey);
      const yesterdayLog = await fetchDailyLog(user.uid, yesterdayKey);
      await saveDailyLog(user.uid, yesterdayKey, {
        ...(yesterdayLog ?? {
          date: yesterdayKey,
          dayNumber: 1,
          wakeTime: "",
          sleepTime: "",
          timeMatchedWake: false,
          timeMatchedSleep: false,
          wakeTimeMismatchReason: "",
          sleepTimeMismatchReason: "",
          scheduleMode: "original",
          aiOptimisedBlocks: [],
        }),
        sleepTime: yesterdaySleep,
      });
      await saveDailyLog(user.uid, todayKey, {
        ...(todayLog ?? {
          date: todayKey,
          dayNumber: 1,
          wakeTime: "",
          sleepTime: "",
          timeMatchedWake: false,
          timeMatchedSleep: false,
          wakeTimeMismatchReason: "",
          sleepTimeMismatchReason: "",
          scheduleMode: "original",
          aiOptimisedBlocks: [],
        }),
        wakeTime: todayWake,
        morningEntryDone: true,
      });
      const wakeOk = diffMinutes(todayWake, profile.wakeTime) <= 30;
      const sleepOk = diffMinutes(yesterdaySleep, profile.sleepTime) <= 30;
      await saveDailyLog(user.uid, todayKey, {
        timeMatchedWake: wakeOk,
        timeMatchedSleep: sleepOk,
      });
      if (!wakeOk || !sleepOk) {
        setMismatchBanner(
          "Your updated times show a mismatch. You can re-optimise from the Mismatch page."
        );
      }
      setWakeSleepOpen(false);
    } finally {
      setWakeSleepBusy(false);
    }
  }

  async function handleLogout() {
    const confirmed = window.confirm("Are you sure you want to sign out?");
    if (!confirmed) return;
    setLogoutBusy(true);
    setAuthError(null);
    try {
      clearTimerState();
      await signOutUser();
      onClose();
      router.replace("/login");
    } catch (error) {
      if (error instanceof FirebaseError) {
        setAuthError(getAuthErrorMessage(error.code));
      } else {
        setAuthError("Something went wrong. Please try again.");
      }
    } finally {
      setLogoutBusy(false);
    }
  }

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
                  const returnTo = encodeURIComponent(pathname || "/");
                  router.push(`/setup?mode=edit&returnTo=${returnTo}`);
                }}
              >
                Open profile wizard
              </Button>
              <Button
                type="button"
                variant="secondary"
                leftIcon={<Clock className="h-4 w-4" aria-hidden />}
                onClick={() => setWakeSleepOpen(true)}
              >
                Edit today&apos;s wake &amp; sleep time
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
                Break animation ambient
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={localSettings.breakAnimationVol}
                  onChange={(event) => {
                    const value = Number.parseInt(event.target.value, 10);
                    setLocalSettings((prev) => {
                      const next = { ...prev, breakAnimationVol: value };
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
          {/* NEXORA-FIX: BUG-2 — Sign out section */}
          <section className="mt-4 border-t border-surface2 pt-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Account</p>
            {authError ? (
              <p className="mb-2 rounded-lg bg-accent-red px-3 py-2 text-sm text-bg">{authError}</p>
            ) : null}
            <button
              type="button"
              disabled={logoutBusy}
              onClick={() => void handleLogout()}
              className="w-full rounded-xl border border-accent-red bg-transparent px-4 py-3 text-sm font-semibold text-accent-red transition hover:bg-accent-red/10 disabled:opacity-50"
            >
              {logoutBusy ? "Signing out…" : "Sign out"}
            </button>
          </section>
        </div>
      </div>
    </motion.aside>
  );

  return (
    <>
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
    <Modal
      open={wakeSleepOpen}
      title="Edit wake & sleep"
      description="Adjust today's wake time and yesterday's sleep time without leaving settings."
      onClose={() => setWakeSleepOpen(false)}
      footer={
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="ghost" onClick={() => setWakeSleepOpen(false)}>
            Cancel
          </Button>
          <Button type="button" loading={wakeSleepBusy} onClick={() => void handleSaveWakeSleep()}>
            Save
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <TimePicker label="Today's wake up time" value={todayWake} onChange={(e) => setTodayWake(e.target.value)} />
        <TimePicker
          label="Yesterday's sleep time"
          value={yesterdaySleep}
          onChange={(e) => setYesterdaySleep(e.target.value)}
        />
        {wakeSleepWarning ? <p className="text-sm text-accent-yellow">{wakeSleepWarning}</p> : null}
        {mismatchBanner ? (
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="rounded-xl border border-accent-cyan/40 bg-accent-cyan/10 px-3 py-2 text-sm text-accent-cyan">
            <p>{mismatchBanner}</p>
            <Button
              type="button"
              variant="ghost"
              className="mt-2"
              onClick={() => {
                setWakeSleepOpen(false);
                onClose();
                router.push("/mismatch?wake=1&sleep=1");
              }}
            >
              Open mismatch page
            </Button>
          </motion.div>
        ) : null}
      </div>
    </Modal>
    </>
  );
}
