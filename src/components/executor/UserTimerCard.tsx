"use client";

import { motion } from "framer-motion";

import type { Block } from "@/types";
import { Button } from "@/components/ui/Button";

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
}: UserTimerCardProps) {
  const pomLine =
    pomodoroLabel ??
    (block.pomodoroTime && !block.isBreakBlock
      ? `Pomodoro — ${block.pomodoroTime.studyMinutes}m study / ${block.pomodoroTime.breakMinutes}m break`
      : "");

  return (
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
  );
}
