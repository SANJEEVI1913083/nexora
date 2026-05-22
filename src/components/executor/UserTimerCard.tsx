"use client";

import { motion } from "framer-motion";
import { useCallback, useEffect, useState } from "react";

import type { Block } from "@/types";
import { Button } from "@/components/ui/Button";
import {
  clearTimerState,
  loadTimerState,
  saveTimerState,
  type TimerSaveState,
} from "@/lib/timerStorage";

function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = clamped % 60;
  const pad = (value: number) => value.toString().padStart(2, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

export interface UserTimerCardProps {
  block: Block;
  userSeconds: number;
  running: boolean;
  paused: boolean;
  hyper: boolean;
  pomodoroLabel?: string;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onFinish: () => void;
  onSkip: () => void;
  uid: string;
  date: string;
  completedBlockIds: string[];
  totalBlockSeconds: number;
  currentBlockIndex: number;
  pomodoroPhase?: "study" | "break" | null;
  pomodoroElapsedSeconds?: number;
  pomodoroRound?: number;
  onRestoreBannerDismiss?: () => void;
  onStartFresh?: () => void;
}

export function UserTimerCard({
  block,
  userSeconds,
  running,
  paused,
  hyper,
  pomodoroLabel,
  onStart,
  onPause,
  onResume,
  onFinish,
  onSkip,
  uid,
  date,
  completedBlockIds,
  totalBlockSeconds,
  currentBlockIndex,
  pomodoroPhase,
  pomodoroElapsedSeconds,
  pomodoroRound,
  onRestoreBannerDismiss,
  onStartFresh,
}: UserTimerCardProps) {
  // SYNCHRONOUS load from localStorage at mount time
  // This happens BEFORE setState is committed, ensuring correct initial state
  const _savedState = loadTimerState(uid, date);

  const [showRestoreBanner, setShowRestoreBanner] = useState<boolean>(
    _savedState !== null && (_savedState.currentBlockIndex > 0 || _savedState.elapsedSeconds > 30)
  );

  /**
   * Persist current state to localStorage
   * Called by multiple triggers: auto-save, pause, beforeunload, visibilitychange
   */
  const persistState = useCallback(() => {
    const state: TimerSaveState = {
      currentBlockIndex,
      currentBlockId: block.id,
      currentBlockName: block.name,
      elapsedSeconds: userSeconds,
      totalBlockSeconds,
      timerRunning: running,
      blockStartTimestamp: running ? Date.now() - userSeconds * 1000 : null,
      pomodoroPhase: pomodoroPhase ?? null,
      pomodoroElapsedSeconds: pomodoroElapsedSeconds ?? 0,
      pomodoroRound: pomodoroRound ?? 1,
      hyperModeActive: hyper,
      hyperModeAddedSeconds: 0,
      completedBlockIds,
      skippedBlockIds: [],
      savedAt: Date.now(),
    };
    saveTimerState(uid, date, state);
  }, [
    currentBlockIndex,
    block.id,
    block.name,
    userSeconds,
    totalBlockSeconds,
    running,
    pomodoroPhase,
    pomodoroElapsedSeconds,
    pomodoroRound,
    hyper,
    completedBlockIds,
    uid,
    date,
  ]);

  // TRIGGER 1: Auto-save every 10 seconds while timer is running
  useEffect(() => {
    if (!running || paused) return;
    const id = setInterval(persistState, 10000);
    return () => clearInterval(id);
  }, [running, paused, persistState]);

  // TRIGGER 2: Save immediately when paused
  useEffect(() => {
    if (paused && !running) {
      persistState();
    }
  }, [paused, running, persistState]);

  // TRIGGER 3: Emergency save on beforeunload (tab close / refresh)
  useEffect(() => {
    window.addEventListener("beforeunload", persistState);
    return () => {
      window.removeEventListener("beforeunload", persistState);
    };
  }, [persistState]);

  // TRIGGER 4: Emergency save on visibilitychange (app backgrounded)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        persistState();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [persistState]);

  // TRIGGER 5: Save on unmount (component destroyed by navigation)
  useEffect(() => {
    return () => {
      persistState();
    };
  }, [persistState]);

  const pomLine =
    pomodoroLabel ??
    (block.pomodoroTime && !block.isBreakBlock
      ? `Pomodoro — ${block.pomodoroTime.studyMinutes}m study / ${block.pomodoroTime.breakMinutes}m break`
      : "");

  const handleContinueClick = () => {
    setShowRestoreBanner(false);
    onRestoreBannerDismiss?.();
  };

  const handleStartFreshClick = async () => {
    clearTimerState(uid, date);
    setShowRestoreBanner(false);
    onStartFresh?.();
  };

  return (
    <>
      {showRestoreBanner && _savedState && (
        <div className="mb-4 rounded-xl border border-accent-cyan/40 bg-accent-cyan/10 px-4 py-3 text-sm text-accent-cyan">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>
              ⚡ Session restored — {_savedState.currentBlockName}, {formatCountdown(userSeconds)} remaining
            </span>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={handleContinueClick}>
                Continue
              </Button>
              <Button type="button" variant="ghost" onClick={() => void handleStartFreshClick()}>
                Start Fresh
              </Button>
            </div>
          </div>
        </div>
      )}
      <section className="rounded-2xl border border-surface2 bg-surface p-6 shadow-card">
        <p className="text-xs uppercase tracking-wide text-muted">Your timer</p>
        <h2 className="mt-2 text-2xl text-txt">{block.title}</h2>
        {block.description ? <p className="text-sm text-muted">{block.description}</p> : null}
        <p className="mt-2 font-mono text-sm text-muted">
          {block.startTime} → {block.endTime}
        </p>
        {pomLine ? (
          <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-accent-purple">
            {pomLine}
          </p>
        ) : null}
        {hyper ? (
          <span className="mt-2 inline-flex rounded-full bg-accent-pink/20 px-3 py-1 text-xs font-semibold text-accent-pink">
            HYPER MODE
          </span>
        ) : null}
        <motion.p
          key={userSeconds}
          initial={{ opacity: 0.85, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="mt-4 font-mono text-timer-lg text-accent-orange"
        >
          {formatCountdown(userSeconds)}
        </motion.p>
        <div className="mt-4 flex flex-wrap gap-2">
          {!running && !paused ? (
            <Button
              type="button"
              className="bg-accent-green text-bg hover:bg-accent-green/90"
              onClick={onStart}
            >
              Start
            </Button>
          ) : null}
          {running ? (
            <Button type="button" variant="secondary" onClick={onPause}>
              Pause
            </Button>
          ) : null}
          {paused ? (
            <Button type="button" variant="secondary" onClick={onResume}>
              Resume
            </Button>
          ) : null}
          <Button type="button" onClick={onFinish}>
            Finish
          </Button>
          <Button type="button" variant="ghost" onClick={onSkip}>
            Skip
          </Button>
        </div>
      </section>
    </>
  );
}
