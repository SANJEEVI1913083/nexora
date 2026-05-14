"use client";

import { motion } from "framer-motion";
import { useEffect, useState } from "react";

import type { BlockLog } from "@/types";

export interface BlockCardProps {
  log: BlockLog;
  blockTitle?: string;
  timeRange: string;
  onSaveReason: (reason: string) => Promise<void> | void;
}

export function BlockCard({ log, blockTitle, timeRange, onSaveReason }: BlockCardProps) {
  const [draft, setDraft] = useState(log.missedReason);

  useEffect(() => {
    setDraft(log.missedReason);
  }, [log.blockId, log.missedReason]);

  const status = log.completed
    ? "Completed"
    : log.skipped
      ? "Skipped"
      : log.missedReason
        ? "Logged"
        : "Needs reason";

  return (
    <motion.article
      layout
      className="rounded-xl border border-surface2 bg-surface p-4 shadow-inner shadow-black/20"
    >
      <p className="font-mono text-xs uppercase tracking-[0.25em] text-muted">
        {blockTitle ?? log.blockId}
      </p>
      <p className="mt-1 font-mono text-sm text-accent-cyan">{timeRange}</p>
      <p className="mt-2 text-sm font-semibold text-txt2">Status: {status}</p>
      {log.skipReason ? (
        <p className="mt-1 text-sm text-muted">Skip reason: {log.skipReason}</p>
      ) : null}
      {log.missedReason ? (
        <p className="mt-1 text-sm text-muted">Missed reason: {log.missedReason}</p>
      ) : null}
      {!log.completed && !log.missedReason ? (
        <div className="mt-3 flex flex-col gap-2">
          <label className="text-xs font-semibold uppercase tracking-wide text-muted" htmlFor={`reason-${log.blockId}`}>
            Reason
          </label>
          <textarea
            id={`reason-${log.blockId}`}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            rows={3}
            className="rounded-lg border border-surface2 bg-surface2/40 px-3 py-2 text-sm text-txt focus:border-accent-cyan focus:outline-none focus:ring-2 focus:ring-accent-cyan/40"
            placeholder="What happened to this block?"
          />
          <button
            type="button"
            className="self-start rounded-lg bg-accent-orange px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-bg transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
            onClick={() => void onSaveReason(draft.trim())}
          >
            Save reason
          </button>
        </div>
      ) : null}
    </motion.article>
  );
}
