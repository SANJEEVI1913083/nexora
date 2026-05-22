"use client";

import { motion } from "framer-motion";
import { ChevronLeft } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, Suspense } from "react";

import type { Block } from "@/types";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/context/AuthContext";
import { callGroqProxy } from "@/lib/aiClient";
import {
  fetchBlocksConfig,
  fetchDailyLog,
  fetchUserProfile,
  formatLocalDateKey,
  minutesBetween,
  minutesToTime,
  saveDailyLog,
  timeToMinutes,
} from "@/lib/data";

function MismatchContent() {
  const router = useRouter();
  const params = useSearchParams();
  const { user } = useAuth();
  const [profile, setProfile] = useState<Awaited<ReturnType<typeof fetchUserProfile>>>(null);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [sleepReason, setSleepReason] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiBlocks, setAiBlocks] = useState<Block[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const wakeOff = params.get("wake") === "1";
  const sleepOff = params.get("sleep") === "1";

  useEffect(() => {
    if (!user) return;
    const uid = user.uid;
    let cancelled = false;
    async function load() {
      const p = await fetchUserProfile(uid);
      const cfg = await fetchBlocksConfig(uid);
      const todayKey = formatLocalDateKey(new Date());
      const daily = await fetchDailyLog(uid, todayKey);
      if (cancelled) return;
      setProfile(p);
      if (!cfg) {
        setBlocks([]);
        return;
      }
      const iso = new Date().getDay();
      const mapJsToIndex = iso === 0 ? 7 : (iso as 1 | 2 | 3 | 4 | 5 | 6 | 7);
      const todayBlocks =
        cfg.mode === "same"
          ? cfg.items.slice().sort((a, b) => a.order - b.order)
          : cfg.items
              .filter((b) => b.dayOfWeek === mapJsToIndex)
              .slice()
              .sort((a, b) => a.order - b.order);
      const wake = daily?.wakeTime || p?.wakeTime || "06:00";
      let cursor = wake;
      const hydrated = todayBlocks.map((block) => {
        const duration = Math.max(5, minutesBetween(block.startTime, block.endTime));
        const start = cursor;
        const end = minutesToTime(timeToMinutes(start) + duration);
        cursor = end;
        return { ...block, startTime: start, endTime: end };
      });
      setBlocks(hydrated);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [user]);

  async function persistSleepReason() {
    if (!user || !sleepOff) return;
    const uid = user.uid;
    const todayKey = formatLocalDateKey(new Date());
    const existing = await fetchDailyLog(uid, todayKey);
    await saveDailyLog(uid, todayKey, {
      ...(existing ?? {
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
      sleepTimeMismatchReason: sleepReason,
    });
  }

  async function handleOriginal() {
    if (!user) return;
    const uid = user.uid;
    if (sleepOff) {
      await persistSleepReason();
    }
    const todayKey = formatLocalDateKey(new Date());
    const existing = await fetchDailyLog(uid, todayKey);
    await saveDailyLog(uid, todayKey, {
      ...(existing ?? {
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
      scheduleMode: "original",
      aiOptimisedBlocks: [],
    });
    router.replace("/executor");
  }

  async function handleAiOptimise() {
    if (!user || !profile) return;
    const uid = user.uid;
    setAiBusy(true);
    setError(null);
    try {
      if (sleepOff) {
        await persistSleepReason();
      }
      const daily = await fetchDailyLog(uid, formatLocalDateKey(new Date()));
      const actualWake = daily?.wakeTime || profile.wakeTime;
      const payloadBlocks = blocks.map((block) => ({
        ...block,
        durationMinutes: minutesBetween(block.startTime, block.endTime),
      }));
      const response = await callGroqProxy({
        userId: uid,
        systemPrompt:
          "You are a behavioral coach. The user woke late. Rearrange their block schedule to fit within available time (actualWakeTime to plannedSleepTime). Preserve focus-priority blocks completely. Compress or trim low-priority blocks. Never eliminate a block — shorten if needed. Return ONLY a valid JSON array of blocks with adjusted startTime and endTime. No explanation.",
        messages: [
          {
            role: "user",
            content: JSON.stringify({
              actualWakeTime: actualWake,
              plannedSleepTime: profile.sleepTime,
              blocks: payloadBlocks,
              goalText: profile.goalText,
              focusPriorityBlockIds: blocks.slice(0, 1).map((b) => b.id),
            }),
          },
        ],
      });
      const parsed = JSON.parse(response.response) as Block[];
      setAiBlocks(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to reach AI coach.");
    } finally {
      setAiBusy(false);
    }
  }

  function updateAiBlockTime(index: number, field: "startTime" | "endTime", value: string) {
    setAiBlocks((prev) => {
      if (!prev) return prev;
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  }

  async function acceptAi() {
    if (!user || !aiBlocks) return;
    
    // Validate overlaps
    let prevEnd = -1;
    for (const b of aiBlocks) {
      const start = timeToMinutes(b.startTime);
      const end = timeToMinutes(b.endTime);
      if (start >= end) {
        setError(`Block "${b.title}" has invalid duration.`);
        return;
      }
      if (start < prevEnd) {
        setError(`Block "${b.title}" overlaps with the previous block.`);
        return;
      }
      prevEnd = end;
    }
    
    const uid = user.uid;
    const todayKey = formatLocalDateKey(new Date());
    const existing = await fetchDailyLog(uid, todayKey);
    await saveDailyLog(uid, todayKey, {
      ...(existing ?? {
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
      scheduleMode: "ai_optimised",
      aiOptimisedBlocks: aiBlocks,
    });
    router.replace("/executor");
  }

  async function handleBack() {
  if (!user) {
    router.back();
    return;
  }
  const todayKey = formatLocalDateKey(new Date());
  const daily = await fetchDailyLog(user.uid, todayKey);
  // Replace: if (daily && daily.morningEntryDone)
  if (daily && daily.wakeTime && daily.wakeTime !== "") {
    router.push("/executor");
  } else {
    router.back();
  }
}

  return (
    <main id="main-content" className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-12">
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
        {/* NEXORA-FIX: BUG-4 — Back navigation button */}
        <button type="button" onClick={() => void handleBack()} className="mb-4 flex items-center gap-2 text-muted hover:text-txt transition-colors focus:outline-none">
          <ChevronLeft size={20} />
          <span className="font-rajdhani font-bold text-sm">Back</span>
        </button>
        <p className="font-mono text-xs uppercase tracking-[0.35em] text-muted">Calibration</p>
        <h1 className="mt-2 text-4xl text-accent-orange">Schedule mismatch detected</h1>
        <p className="mt-3 text-sm text-muted">
          Your body clock drifted from the blueprint. Choose how NEXORA should respond today.
        </p>
      </motion.div>
      <section className="rounded-2xl border border-surface2 bg-surface p-6 shadow-card">
        <ul className="list-disc space-y-2 pl-5 text-sm text-muted">
          {wakeOff ? (
            <li>You woke outside the ±30 minute tolerance versus your planned rise time.</li>
          ) : null}
          {sleepOff ? (
            <li>Your recorded sleep time drifted beyond the ±30 minute tolerance.</li>
          ) : null}
          {!wakeOff && !sleepOff ? (
            <li>Variance flags missing — return to morning entry to revalidate.</li>
          ) : null}
        </ul>
      </section>
      {sleepOff ? (
        <section className="rounded-2xl border border-surface2 bg-surface p-6 shadow-card">
          <label className="flex flex-col gap-2 text-sm text-muted" htmlFor="sleepReason">
            Why did you sleep late? This sharpens AI analysis.
            <textarea
              id="sleepReason"
              value={sleepReason}
              onChange={(event) => setSleepReason(event.target.value)}
              rows={4}
              className="rounded-xl border border-surface2 bg-surface2/40 px-3 py-3 text-sm text-txt focus:border-accent-cyan focus:outline-none focus:ring-2 focus:ring-accent-cyan/40"
            />
          </label>
        </section>
      ) : null}
      <div className="flex flex-col gap-3 md:flex-row">
        <Button type="button" className="flex-1" variant="secondary" onClick={() => void handleOriginal()}>
          Use original schedule today
        </Button>
        <Button type="button" className="flex-1" onClick={() => void handleAiOptimise()} loading={aiBusy}>
          Let AI rearrange my day
        </Button>
      </div>
      {error ? <p className="text-sm text-accent-red">{error}</p> : null}
      {aiBlocks ? (
        <section className="rounded-2xl border border-accent-cyan/40 bg-surface2/40 p-6">
          <h2 className="text-2xl text-accent-cyan">AI adjusted timeline</h2>
          <ul className="mt-4 space-y-3 text-sm text-muted">
            {/* NEXORA-FIX: U7 — Editable block list for AI optimized schedule */}
            {aiBlocks.map((block, index) => (
              <li key={block.id} className="flex items-center justify-between rounded-lg border border-surface2 bg-surface/60 px-3 py-2">
                <p className="font-mono text-xs text-accent-orange">{block.title}</p>
                <div className="flex gap-2">
                  <input
                    type="time"
                    value={block.startTime}
                    onChange={(e) => updateAiBlockTime(index, "startTime", e.target.value)}
                    className="bg-transparent text-accent-cyan font-mono text-sm focus:outline-none"
                  />
                  <span className="text-muted">→</span>
                  <input
                    type="time"
                    value={block.endTime}
                    onChange={(e) => updateAiBlockTime(index, "endTime", e.target.value)}
                    className="bg-transparent text-accent-cyan font-mono text-sm focus:outline-none"
                  />
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="button" onClick={() => void acceptAi()}>
              Accept AI plan
            </Button>
            <Button type="button" variant="ghost" onClick={() => void handleAiOptimise()}>
              Refresh suggestion
            </Button>
          </div>
        </section>
      ) : null}
    </main>
  );
}

export default function MismatchPage() {
  return (
    <Suspense
      fallback={
        <main id="main-content" className="flex flex-1 items-center justify-center px-6 py-16">
          <p className="text-sm text-muted">Loading mismatch context…</p>
        </main>
      }
    >
      <MismatchContent />
    </Suspense>
  );
}
