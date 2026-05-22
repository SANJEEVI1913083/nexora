"use client";

import { motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/Button";
import { TimePicker } from "@/components/ui/TimePicker";
import { useAuth } from "@/context/AuthContext";
import {
  addDaysKey,
  diffMinutes,
  fetchDailyLog,
  formatLocalDateKey,
  hasPendingHistoryIssues,
  parseLocalDateKey,
  saveDailyLog,
} from "@/lib/data";

function dayNumberFromGoal(goalStart: string, target: string): number {
  const start = parseLocalDateKey(goalStart);
  const day = parseLocalDateKey(target);
  const diffMs = day.getTime() - start.getTime();
  return Math.max(1, Math.floor(diffMs / (1000 * 60 * 60 * 24)) + 1);
}

export default function MorningPage() {
  const router = useRouter();
  const { user, profile, loading } = useAuth();
  const [wakeInput, setWakeInput] = useState("06:30");
  const [sleepInput, setSleepInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);

  const todayKey = useMemo(() => formatLocalDateKey(new Date()), []);
  const yesterdayKey = useMemo(() => addDaysKey(todayKey, -1), [todayKey]);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login");
    }
  }, [loading, router, user]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const now = new Date();
    const hh = now.getHours().toString().padStart(2, "0");
    const mm = now.getMinutes().toString().padStart(2, "0");
    setWakeInput(`${hh}:${mm}`);
  }, []);

  useEffect(() => {
    if (!user) {
      setChecking(false);
      return;
    }
    const uid = user.uid;
    if (!profile?.setupComplete || !profile.goalStartDate) {
      setChecking(false);
      return;
    }
    const goalStartDate = profile.goalStartDate;
    let cancelled = false;
    async function guard() {
      setChecking(true);
      const pending = await hasPendingHistoryIssues(uid, goalStartDate);
      if (cancelled) return;
      if (pending) {
        router.replace("/history");
        return;
      }
      setChecking(false);
    }
    void guard();
    return () => {
      cancelled = true;
    };
  }, [profile, router, user]);

  const dayLabel = useMemo(() => {
    if (!profile?.goalStartDate) return "Day —";
    const n = dayNumberFromGoal(profile.goalStartDate, todayKey);
    return `Day ${n}`;
  }, [profile, todayKey]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!user || !profile) return;
    setError(null);
    if (!wakeInput || !sleepInput) {
      setError("Both wake and sleep fields are required.");
      return;
    }
    const dayNumber = profile.goalStartDate
      ? dayNumberFromGoal(profile.goalStartDate, todayKey)
      : 1;
    const yesterdayLog = await fetchDailyLog(user.uid, yesterdayKey);
    const todayLog = await fetchDailyLog(user.uid, todayKey);
    await saveDailyLog(user.uid, yesterdayKey, {
      ...(yesterdayLog ?? {
        date: yesterdayKey,
        dayNumber: profile.goalStartDate
          ? dayNumberFromGoal(profile.goalStartDate, yesterdayKey)
          : 1,
        wakeTime: "",
        sleepTime: "",
        timeMatchedWake: false,
        timeMatchedSleep: false,
        wakeTimeMismatchReason: "",
        sleepTimeMismatchReason: "",
        scheduleMode: "original",
        aiOptimisedBlocks: [],
      }),
      sleepTime: sleepInput,
    });
    await saveDailyLog(user.uid, todayKey, {
      ...(todayLog ?? {
        date: todayKey,
        dayNumber,
        wakeTime: "",
        sleepTime: "",
        timeMatchedWake: false,
        timeMatchedSleep: false,
        wakeTimeMismatchReason: "",
        sleepTimeMismatchReason: "",
        scheduleMode: "original",
        aiOptimisedBlocks: [],
      }),
      date: todayKey,
      dayNumber,
      wakeTime: wakeInput,
    });

    const wakeOk = diffMinutes(wakeInput, profile.wakeTime) <= 30;
    const sleepOk = diffMinutes(sleepInput, profile.sleepTime) <= 30;
    await saveDailyLog(user.uid, todayKey, {
      timeMatchedWake: wakeOk,
      timeMatchedSleep: sleepOk,
      morningEntryDone: true,
    });
    await saveDailyLog(user.uid, yesterdayKey, {
      timeMatchedSleep: sleepOk,
    });

    if (wakeOk && sleepOk) {
      router.replace("/executor");
      return;
    }
    const params = new URLSearchParams();
    if (!wakeOk) params.set("wake", "1");
    if (!sleepOk) params.set("sleep", "1");
    router.replace(`/mismatch?${params.toString()}`);
  }

  if (loading || !user || !profile?.setupComplete) {
    return (
      <main id="main-content" className="flex flex-1 items-center justify-center px-6">
        <p className="text-sm text-muted">Loading morning briefing…</p>
      </main>
    );
  }

  if (checking) {
    return (
      <main id="main-content" className="flex flex-1 items-center justify-center px-6">
        <p className="text-sm text-muted">Scanning historical discipline…</p>
      </main>
    );
  }

  return (
    <main id="main-content" className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-8 px-4 py-12">
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
        <p className="font-mono text-xs uppercase tracking-[0.35em] text-muted">Morning entry</p>
        <h1 className="mt-2 text-5xl text-accent-orange">
          Good morning, {profile.displayName}!
        </h1>
        <p className="mt-3 font-mono text-sm text-accent-cyan">
          {dayLabel} —{" "}
          {new Intl.DateTimeFormat("en-GB", {
            day: "2-digit",
            month: "short",
            year: "numeric",
          }).format(parseLocalDateKey(todayKey))}
        </p>
      </motion.div>
      <form className="flex flex-col gap-4 rounded-2xl border border-surface2 bg-surface p-6 shadow-card" onSubmit={(e) => void handleSubmit(e)}>
        <TimePicker label="Wake up time (today)" value={wakeInput} onChange={(e) => setWakeInput(e.target.value)} required />
        <TimePicker label="Yesterday sleep time" value={sleepInput} onChange={(e) => setSleepInput(e.target.value)} required />
        {error ? <p className="text-sm text-accent-red">{error}</p> : null}
        <Button type="submit" className="w-full">
          Submit morning telemetry
        </Button>
      </form>
    </main>
  );
}
