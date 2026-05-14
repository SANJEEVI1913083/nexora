"use client";

import { motion } from "framer-motion";
import { ArrowLeft } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import type { BlocksConfig, WeekdayIndex } from "@/types";
import { Button } from "@/components/ui/Button";
import { BlockCard } from "@/components/history/BlockCard";
import { DayCard } from "@/components/history/DayCard";
import { useAuth } from "@/context/AuthContext";
import {
  addDaysKey,
  compareDateKeys,
  fetchBlocksConfig,
  formatLocalDateKey,
  isPendingMissed,
  listBlockLogsBetween,
  parseLocalDateKey,
  saveBlockLog,
} from "@/lib/data";

type SelectionMode = "pending" | "individual" | "all" | "idle";

interface DaySummary {
  key: string;
  dayNumber: number;
  pending: number;
}

function weekdayFromDateKey(dateKey: string): WeekdayIndex {
  const d = parseLocalDateKey(dateKey);
  const js = d.getDay();
  return (js === 0 ? 7 : js) as WeekdayIndex;
}

function buildBlockLookup(dayKey: string, cfg: BlocksConfig | null) {
  const map = new Map<string, { title: string; range: string }>();
  if (!cfg) return map;
  const day = weekdayFromDateKey(dayKey);
  const list =
    cfg.mode === "same"
      ? cfg.items
      : cfg.items.filter((item) => item.dayOfWeek === day);
  list.forEach((block) => {
    map.set(block.id, {
      title: block.title,
      range: `${block.startTime} → ${block.endTime}`,
    });
  });
  return map;
}

export default function HistoryPage() {
  const { user, profile, refreshPendingHistory } = useAuth();
  const [days, setDays] = useState<DaySummary[]>([]);
  const [mode, setMode] = useState<SelectionMode>("idle");
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [detailDay, setDetailDay] = useState<string | null>(null);
  const [logs, setLogs] = useState<Awaited<ReturnType<typeof listBlockLogsBetween>>>([]);
  const [blocksConfig, setBlocksConfig] = useState<Awaited<ReturnType<typeof fetchBlocksConfig>>>(null);

  const todayKey = useMemo(() => formatLocalDateKey(new Date()), []);
  const yesterdayKey = useMemo(() => addDaysKey(todayKey, -1), [todayKey]);

  useEffect(() => {
    if (!user) return;
    const uid = user.uid;
    const goalStartDate: string = profile?.goalStartDate ?? "";
    if (!goalStartDate) return;
    let cancelled = false;
    async function load() {
      const [rows, cfg] = await Promise.all([
        listBlockLogsBetween(uid, goalStartDate, yesterdayKey),
        fetchBlocksConfig(uid),
      ]);
      if (cancelled) return;
      setBlocksConfig(cfg);
      const map = new Map<string, number>();
      rows.filter(isPendingMissed).forEach((row) => {
        map.set(row.date, (map.get(row.date) ?? 0) + 1);
      });
      const list: DaySummary[] = [];
      let cursor = goalStartDate;
      let index = 1;
      while (compareDateKeys(cursor, yesterdayKey) <= 0) {
        list.push({
          key: cursor,
          dayNumber: index,
          pending: map.get(cursor) ?? 0,
        });
        cursor = addDaysKey(cursor, 1);
        index += 1;
      }
      setDays(list);
      setLogs(rows);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [profile, user, yesterdayKey]);

  function toggleSelection(key: string) {
    setSelected((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function applyMode(next: SelectionMode) {
    setMode(next);
    if (next === "pending") {
      const map: Record<string, boolean> = {};
      days.forEach((day) => {
        if (day.pending > 0) {
          map[day.key] = true;
        }
      });
      setSelected(map);
    } else if (next === "all") {
      const map: Record<string, boolean> = {};
      days.forEach((day) => {
        map[day.key] = true;
      });
      setSelected(map);
    } else if (next === "individual") {
      setSelected({});
    }
  }

  async function sendReason() {
    if (!user || !reason.trim()) return;
    const uid = user.uid;
    const goalRef = profile?.goalStartDate ?? todayKey;
    setBusy(true);
    const targets = Object.entries(selected)
      .filter(([, value]) => value)
      .map(([key]) => key);
    for (const day of targets) {
      const pendingLogs = logs.filter((row) => row.date === day && isPendingMissed(row));
      for (const row of pendingLogs) {
        await saveBlockLog(uid, day, row.blockId, {
          ...row,
          missedReason: reason.trim(),
        });
      }
    }
    setReason("");
    setSelected({});
    setMode("idle");
    const refreshed = await listBlockLogsBetween(uid, goalRef, yesterdayKey);
    setLogs(refreshed);
    await refreshPendingHistory();
    setBusy(false);
  }

  const detailLogs = detailDay
    ? logs.filter((row) => row.date === detailDay)
    : [];
  const detailLookup = detailDay ? buildBlockLookup(detailDay, blocksConfig) : new Map();

  return (
    <main id="main-content" className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-4 py-12">
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
        <p className="font-mono text-xs uppercase tracking-[0.35em] text-muted">History</p>
        <h1 className="mt-2 text-4xl text-accent-orange">Past day manager</h1>
        <p className="mt-2 text-sm text-muted">
          Close the loop on unfinished blocks before tomorrow&apos;s morning entry unlocks.
        </p>
      </motion.div>

      {!detailDay ? (
        <>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" onClick={() => applyMode("pending")}>
              Select only pending
            </Button>
            <Button type="button" variant="secondary" onClick={() => applyMode("individual")}>
              Select individual
            </Button>
            <Button type="button" variant="secondary" onClick={() => applyMode("all")}>
              Select all
            </Button>
            {mode !== "idle" ? (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setMode("idle");
                  setSelected({});
                }}
              >
                Cancel selection
              </Button>
            ) : null}
          </div>
          <label className="flex flex-col gap-2 text-sm text-muted" htmlFor="bulkReason">
            Reason applies to every pending block across selected days
            <textarea
              id="bulkReason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={4}
              className="rounded-xl border border-surface2 bg-surface2/40 px-3 py-3 text-sm text-txt focus:border-accent-cyan focus:outline-none focus:ring-2 focus:ring-accent-cyan/40"
            />
          </label>
          <Button
            type="button"
            className="self-start"
            disabled={!reason.trim() || mode === "idle"}
            loading={busy}
            onClick={() => void sendReason()}
          >
            Send reason
          </Button>
          <div className="grid gap-4 md:grid-cols-2">
            {days.map((day) => {
              const isToday = day.key === todayKey;
              const selectedState = Boolean(selected[day.key]);
              const formatted = new Intl.DateTimeFormat("en-GB", {
                day: "2-digit",
                month: "short",
                year: "numeric",
              }).format(parseLocalDateKey(day.key));
              return (
                <DayCard
                  key={day.key}
                  dayNumber={day.dayNumber}
                  formattedDate={formatted}
                  pending={day.pending}
                  label={isToday ? "Present" : "Past"}
                  selected={selectedState}
                  individualMode={mode === "individual"}
                  onOpenDetail={() => setDetailDay(day.key)}
                  onToggleSelect={() => toggleSelection(day.key)}
                />
              );
            })}
          </div>
        </>
      ) : (
        <section className="flex flex-col gap-4">
          <button
            type="button"
            className="inline-flex items-center gap-2 text-sm text-muted transition hover:text-accent-orange"
            onClick={() => setDetailDay(null)}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Back to days
          </button>
          <h2 className="text-3xl text-accent-orange">Day detail</h2>
          <div className="space-y-3">
            {detailLogs.map((row) => {
              const meta = detailLookup.get(row.blockId);
              return (
                <BlockCard
                  key={`${row.date}-${row.blockId}`}
                  log={row}
                  blockTitle={meta?.title}
                  timeRange={meta?.range ?? "—"}
                  onSaveReason={async (value) => {
                    if (!user || !detailDay || !value) return;
                    const uid = user.uid;
                    const goalRef = profile?.goalStartDate ?? todayKey;
                    await saveBlockLog(uid, detailDay, row.blockId, {
                      ...row,
                      missedReason: value,
                    });
                    const refreshed = await listBlockLogsBetween(uid, goalRef, yesterdayKey);
                    setLogs(refreshed);
                    await refreshPendingHistory();
                  }}
                />
              );
            })}
          </div>
        </section>
      )}
    </main>
  );
}
