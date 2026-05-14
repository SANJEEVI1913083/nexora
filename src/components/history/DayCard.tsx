"use client";

import { motion } from "framer-motion";

export interface DayCardProps {
  dayNumber: number;
  formattedDate: string;
  pending: number;
  label: "Past" | "Present";
  selected: boolean;
  individualMode: boolean;
  onOpenDetail: () => void;
  onToggleSelect: () => void;
}

export function DayCard({
  dayNumber,
  formattedDate,
  pending,
  label,
  selected,
  individualMode,
  onOpenDetail,
  onToggleSelect,
}: DayCardProps) {
  return (
    <motion.article
      layout
      className={[
        "rounded-2xl border bg-surface p-4 shadow-card transition hover:-translate-y-0.5 hover:shadow-card-hover",
        selected ? "border-accent-orange" : "border-surface2",
      ].join(" ")}
    >
      <div className="flex items-start justify-between gap-3">
        <button
          type="button"
          onClick={individualMode ? onToggleSelect : onOpenDetail}
          className="flex flex-1 flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-3xl text-accent-orange">Day {dayNumber}</h2>
            {pending > 0 ? (
              <span className="rounded-full bg-accent-orange/20 px-3 py-1 text-xs font-semibold text-accent-orange">
                {pending} pending
              </span>
            ) : (
              <span className="text-xs uppercase tracking-wide text-muted">Clear</span>
            )}
          </div>
          <p className="mt-2 font-mono text-sm text-accent-cyan">{formattedDate}</p>
          <p className="mt-2 text-xs uppercase tracking-wide text-muted">{label}</p>
        </button>
        {individualMode ? (
          <button
            type="button"
            onClick={onOpenDetail}
            className="shrink-0 rounded-lg border border-surface2 px-2 py-1 text-xs font-semibold uppercase tracking-wide text-muted transition hover:border-accent-cyan hover:text-accent-cyan focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
          >
            Inspect
          </button>
        ) : null}
      </div>
    </motion.article>
  );
}
