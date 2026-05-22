"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { Block } from "@/types";
import { ActualTimerCard } from "@/components/executor/ActualTimerCard";
import { HyperModeModal } from "@/components/executor/HyperModeModal";
import { SkipModal } from "@/components/executor/SkipModal";
import { UserTimerCard } from "@/components/executor/UserTimerCard";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { useAuth } from "@/context/AuthContext";
import {
  blockDurationMinutes,
  fetchBlocksConfig,
  fetchDailyLog,
  fetchUserProfile,
  formatLocalDateKey,
  listBlockLogsForDate,
  saveBlockLog,
} from "@/lib/data";
import {
  clearTimerState,
  loadTimerState,
  saveTimerState,
  type TimerSaveState,
} from "@/lib/timerStorage";

export default function ExecutorPage() {
  const router = useRouter();
  const { user } = useAuth();

  // Synchronous — runs once before
  // first render. Safe because
  // localStorage is always available
  // on client. The "use client"
  // directive guarantees this.
  const _initSaved = (() => {
    if (typeof window === "undefined")
      return null;
    const uid = window.localStorage.getItem("nexora_uid");
    if (!uid) return null;
    return loadTimerState(uid, formatLocalDateKey(new Date()));
  })();

  const [blocks, setBlocks] = useState<Block[]>([]);
  const [wakeTime, setWakeTime] = useState("06:00");
  const [index, setIndex] = useState<number>(_initSaved?.currentBlockIndex ?? 0);
  const [userSeconds, setUserSeconds] = useState<number>(_initSaved?.elapsedSeconds ?? 0);
  const [running, setRunning] = useState<boolean>(false);
  const [paused, setPaused] = useState<boolean>(_initSaved !== null);
  const [hyper, setHyper] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [skipOpen, setSkipOpen] = useState(false);
  const [timeUpOpen, setTimeUpOpen] = useState(false);
  const [skipReason, setSkipReason] = useState("");
  const [skipBusy, setSkipBusy] = useState(false);
  const [completedBlockIds, setCompletedBlockIds] = useState<string[]>([]);
  const [blocksReady, setBlocksReady] = useState(false);
  const skipTimerResetRef = useRef(_initSaved !== null);

  const todayKey = useMemo(() => formatLocalDateKey(new Date()), []);

  const buildPersistedState = useCallback((): TimerSaveState | null => {
    if (!user || !blocks.length) return null;
    const current = blocks[index];
    if (!current) return null;
    return {
      currentBlockIndex: index,
      currentBlockId: current.id,
      currentBlockName: current.name,
      elapsedSeconds: userSeconds,
      totalBlockSeconds: blockDurationMinutes(current) * 60,
      timerRunning: running && !paused,
      blockStartTimestamp: running && !paused ? Date.now() - userSeconds * 1000 : null,
      pomodoroPhase: null,
      pomodoroElapsedSeconds: 0,
      pomodoroRound: 1,
      hyperModeActive: hyper,
      hyperModeAddedSeconds: 0,
      completedBlockIds,
      skippedBlockIds: [],
      savedAt: Date.now(),
    };
  }, [blocks, completedBlockIds, hyper, index, paused, running, user, userSeconds]);

  const persistNow = useCallback(() => {
    const snapshot = buildPersistedState();
    if (snapshot) saveTimerState(user?.uid ?? "", todayKey, snapshot);
  }, [buildPersistedState, todayKey, user?.uid]);

  useEffect(() => {
    if (!running || paused) return;
    if (userSeconds <= 0) {
      setRunning(false);
      setTimeUpOpen(true);
      return;
    }
    const id = window.setInterval(() => {
      setUserSeconds((sec) => sec - 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, paused, userSeconds]);

  useEffect(() => {
    if (!user) return;
    const uid = user.uid;
    let cancelled = false;
    async function load() {
      const profile = await fetchUserProfile(uid);
      const cfg = await fetchBlocksConfig(uid);
      const daily = await fetchDailyLog(uid, todayKey);
      if (cancelled) return;
      const wake = daily?.wakeTime || profile?.wakeTime || "06:00";
      setWakeTime(wake);
      const iso = new Date().getDay();
      const mapJs = iso === 0 ? 7 : (iso as 1 | 2 | 3 | 4 | 5 | 6 | 7);
      if (!cfg) {
        setBlocks([]);
        return;
      }
      const source =
        daily?.scheduleMode === "ai_optimised" && daily.aiOptimisedBlocks.length
          ? daily.aiOptimisedBlocks
          : cfg.mode === "same"
            ? cfg.items
            : cfg.items.filter((item) => item.dayOfWeek === mapJs);
      const ordered = source.slice().sort((a, b) => a.order - b.order);
      setBlocks(ordered);
      const logs = await listBlockLogsForDate(uid, todayKey);
      const firestoreCompleted = logs.filter((row) => row.completed).map((row) => row.blockId);
      const saved = loadTimerState(uid, todayKey);
      if (saved && ordered.length) {
        const mergedCompleted = Array.from(new Set([...saved.completedBlockIds, ...firestoreCompleted]));
        setCompletedBlockIds(mergedCompleted);
      } else {
        setCompletedBlockIds(firestoreCompleted);
      }
      setBlocksReady(true);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [todayKey, user]);

  const current = blocks[index];

  useEffect(() => {
    if (!current || !blocksReady) return;
    if (skipTimerResetRef.current) {
      skipTimerResetRef.current = false;
      return;
    }
    setUserSeconds(blockDurationMinutes(current) * 60);
    setRunning(false);
    setPaused(false);
  }, [blocksReady, current]);

  useEffect(() => {
    if (!user || !running || paused) return;
    const id = window.setInterval(() => {
      persistNow();
    }, 5000);
    return () => window.clearInterval(id);
  }, [paused, persistNow, running, user]);

  const advance = useCallback(() => {
    setIndex((prev) => {
      const next = prev + 1;
      if (next >= blocks.length) {
        clearTimerState(user?.uid ?? "", todayKey);
        router.replace("/congratulations");
        return prev;
      }
      persistNow();
      return next;
    });
  }, [blocks.length, persistNow, router, todayKey, user?.uid]);

  async function markComplete() {
    if (!user || !current) return;
    await saveBlockLog(user.uid, todayKey, current.id, {
      blockId: current.id,
      date: todayKey,
      completed: true,
      skipped: false,
      skipReason: "",
      startedAt: new Date().toISOString(),
      finishedAt: new Date().toISOString(),
      hyperModeUsed: hyper,
      pomodoroRounds: 0,
      missedReason: "",
    });
    setCompletedBlockIds((prev) => Array.from(new Set([...prev, current.id])));
    setHyper(false);
    persistNow();
    advance();
  }

  async function markSkipped() {
    if (!user || !current || skipReason.trim().length < 10) return;
    setSkipBusy(true);
    await saveBlockLog(user.uid, todayKey, current.id, {
      blockId: current.id,
      date: todayKey,
      completed: false,
      skipped: true,
      skipReason: skipReason.trim(),
      startedAt: "",
      finishedAt: "",
      hyperModeUsed: false,
      pomodoroRounds: 0,
      missedReason: "",
    });
    setSkipReason("");
    setSkipOpen(false);
    setSkipBusy(false);
    persistNow();
    advance();
  }

  if (!user) {
    return (
      <main id="main-content" className="flex flex-1 items-center justify-center px-6">
        <p className="text-sm text-muted">Sign in to execute.</p>
      </main>
    );
  }

  if (!blocks.length) {
    return (
      <main id="main-content" className="flex flex-1 items-center justify-center px-6">
        <p className="text-sm text-muted">No executable blocks found for today.</p>
      </main>
    );
  }

  return (
    <main id="main-content" className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-10">
      <div>
        <p className="font-mono text-xs uppercase tracking-[0.35em] text-muted">Executor</p>
        <h1 className="text-4xl text-accent-orange">Live discipline cockpit</h1>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <ActualTimerCard blocks={blocks} wakeTime={wakeTime} />
        <UserTimerCard
          block={current}
          userSeconds={userSeconds}
          running={running}
          paused={paused}
          hyper={hyper}
          uid={user?.uid ?? ""}
          date={todayKey}
          completedBlockIds={completedBlockIds}
          totalBlockSeconds={current ? blockDurationMinutes(current) * 60 : 0}
          currentBlockIndex={index}
          onStart={() => {
            setPaused(false);
            setRunning(true);
          }}
          onPause={() => {
            setPaused(true);
            setRunning(false);
          }}
          onResume={() => {
            setPaused(false);
            setRunning(true);
          }}
          onFinish={() => setFinishOpen(true)}
          onSkip={() => setSkipOpen(true)}
          onStartFresh={() => {
            const firstBlock = blocks[0];
            setIndex(0);
            setUserSeconds(
              firstBlock ? blockDurationMinutes(firstBlock) * 60 : 0
            );
            setRunning(false);
            setPaused(false);
          }}
        />
      </div>

      <Modal
        open={finishOpen}
        title="Block complete"
        description="Move to the next block when you are ready."
        onClose={() => setFinishOpen(false)}
        footer={
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={() => void markComplete().then(() => setFinishOpen(false))}
            >
              Yes, advance
            </Button>
            <Button type="button" variant="ghost" onClick={() => setFinishOpen(false)}>
              Stay focused
            </Button>
          </div>
        }
      >
        <p className="text-sm text-muted">Capture the win, then chain momentum into the next mission.</p>
      </Modal>

      <SkipModal
        open={skipOpen}
        reason={skipReason}
        loading={skipBusy}
        onReasonChange={setSkipReason}
        onClose={() => setSkipOpen(false)}
        onConfirm={() => void markSkipped()}
      />

      <HyperModeModal
        open={timeUpOpen}
        onClose={() => setTimeUpOpen(false)}
        onAddHyper={() => {
          setUserSeconds((sec) => sec + 25 * 60);
          setHyper(true);
          setRunning(true);
          setTimeUpOpen(false);
        }}
        onJumpNext={() => {
          setTimeUpOpen(false);
          void markComplete();
        }}
      />
    </main>
  );
}
