"use client";

import { motion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";

import type { Block } from "@/types";
import { blockDurationMinutes } from "@/lib/data";
import { PomodoroBreakAnimation, type BreakAnimationStage } from "@/components/executor/PomodoroBreakAnimation";

function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = clamped % 60;
  const pad = (value: number) => value.toString().padStart(2, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

function secondsSinceWake(wake: string): number {
  const now = new Date();
  const [h, m] = wake.split(":").map((part) => Number.parseInt(part, 10));
  const start = new Date(now);
  start.setHours(h, m, 0, 0);
  let diff = (now.getTime() - start.getTime()) / 1000;
  if (diff < 0) diff += 24 * 60 * 60;
  return diff;
}

export interface ActualTimerCardProps {
  blocks: Block[];
  wakeTime: string;
}

export function ActualTimerCard({ blocks, wakeTime }: ActualTimerCardProps) {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => setTick((value) => value + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  const insight = useMemo(() => {
    void tick;
    if (!blocks.length) {
      return {
        label: "No schedule",
        range: "--",
        remaining: 0,
        progress: 0,
        pomodoroLine: "",
        breakStage: null as BreakAnimationStage | null,
        studyCountdown: null as number | null,
      };
    }
    const elapsed = secondsSinceWake(wakeTime);
    let cursor = 0;
    let active = blocks[0];
    let within = 0;
    for (const block of blocks) {
      const lenSec = blockDurationMinutes(block) * 60;
      if (elapsed < cursor + lenSec) {
        active = block;
        within = elapsed - cursor;
        break;
      }
      cursor += lenSec;
    }
    const lenSec = Math.max(1, blockDurationMinutes(active) * 60);
    const remaining = Math.max(0, lenSec - within);
    const progress = Math.min(1, within / lenSec);

    let pomodoroLine = "";
    let breakStage: BreakAnimationStage | null = null;
    let studyCountdown: number | null = null;
    if (active.pomodoroTime && !active.isBreakBlock) {
      const studySec = active.pomodoroTime.studyMinutes * 60;
      const breakSec = active.pomodoroTime.breakMinutes * 60;
      const cycle = studySec + breakSec;
      const pos = within % cycle;
      const cyclesTotal = Math.max(1, Math.ceil(lenSec / cycle));
      const cycleIndex = Math.min(cyclesTotal, Math.floor(within / cycle) + 1);
      if (pos < studySec) {
        const studyRemaining = studySec - pos;
        studyCountdown = studyRemaining;
        pomodoroLine = `Study ${cycleIndex} of ${cyclesTotal}`;
      } else {
        const inBreak = pos - studySec;
        pomodoroLine = `Break ${cycleIndex} of ${cyclesTotal}`;
        breakStage = Math.min(5, Math.max(1, Math.floor(inBreak / 60) + 1)) as BreakAnimationStage;
      }
    }

    return {
      label: active.title,
      range: `${active.startTime} → ${active.endTime}`,
      remaining,
      progress,
      pomodoroLine,
      breakStage,
      studyCountdown,
    };
  }, [blocks, tick, wakeTime]);

  return (
    <section className="rounded-2xl border border-surface2 bg-surface p-6 shadow-card">
      <p className="text-xs uppercase tracking-wide text-muted">Actual schedule</p>
      <h2 className="mt-2 font-mono text-2xl text-accent-cyan">{insight.label}</h2>
      <p className="font-mono text-sm text-muted">{insight.range}</p>
      {insight.pomodoroLine ? (
        <p className="mt-2 font-mono text-sm text-accent-purple">{insight.pomodoroLine}</p>
      ) : null}
      {insight.studyCountdown !== null ? (
        <p className="mt-2 font-mono text-timer-lg text-accent-cyan">
          {formatCountdown(insight.studyCountdown)}
        </p>
      ) : null}
      <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-surface2">
        <motion.div
          className="h-full bg-accent-cyan"
          animate={{ width: `${insight.progress * 100}%` }}
          transition={{ duration: 0.75, ease: "easeInOut" }}
        />
      </div>
      {insight.studyCountdown === null ? (
        <p className="mt-3 font-mono text-lg text-accent-cyan">
          {formatCountdown(insight.remaining)} remaining
        </p>
      ) : (
        <p className="mt-2 font-mono text-xs uppercase tracking-wide text-muted">
          Block window {formatCountdown(insight.remaining)} left
        </p>
      )}
      {insight.breakStage ? (
        <div className="mt-4">
          <PomodoroBreakAnimation stage={insight.breakStage} active />
        </div>
      ) : null}
    </section>
  );
}
