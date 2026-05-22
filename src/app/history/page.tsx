"use client";

import { motion } from "framer-motion";
import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import type { MergedDayBlock } from "@/lib/data";
import { Button } from "@/components/ui/Button";
import { BlockCard } from "@/components/history/BlockCard";
import { DayCard } from "@/components/history/DayCard";
import { useAuth } from "@/context/AuthContext";
import {
  addDaysKey,
  batchSaveMissedReasons,
  compareDateKeys,
  fetchMergedDayBlocks,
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

export default function HistoryPage() {
  const router = useRouter();
  const { user, profile, refreshPendingHistory } = useAuth();
  const [days, setDays] = useState<DaySummary[]>([]);
  const [dayMode, setDayMode] = useState<SelectionMode>("idle");
  const [blockMode, setBlockMode] = useState<SelectionMode>("idle");
  const [daySelected, setDaySelected] = useState<Record<string, boolean>>({});
  const [blockSelected, setBlockSelected] = useState<Record<string, boolean>>({});
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [detailDay, setDetailDay] = useState<string | null>(null);
  const [detailBlocks, setDetailBlocks] = useState<MergedDayBlock[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [logs, setLogs] = useState<Awaited<ReturnType<typeof listBlockLogsBetween>>>([]);
  const selectionRef = useRef({ daySelected: {} as Record<string, boolean>, blockSelected: {} as Record<string, boolean> });

  const todayKey = useMemo(() => formatLocalDateKey(new Date()), []);
  const yesterdayKey = useMemo(() => addDaysKey(todayKey, -1), [todayKey]);

  useEffect(() => {
    if (!user) return;
    const uid = user.uid;
    const goalStartDate: string = profile?.goalStartDate ?? "";
    if (!goalStartDate) return;
    let cancelled = false;
    async function load() {
      const rows = await listBlockLogsBetween(uid, goalStartDate, yesterdayKey);
      if (cancelled) return;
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

  useEffect(() => {
    if (!user || !detailDay) {
      setDetailBlocks([]);
      return;
    }
    const uid = user.uid;
    const dayKey = detailDay;
    let cancelled = false;
    async function loadDetail() {
      setDetailLoading(true);
      const merged = await fetchMergedDayBlocks(uid, dayKey);
      if (cancelled) return;
      setDetailBlocks(merged);
      setDetailLoading(false);
    }
    void loadDetail();
    return () => {
      cancelled = true;
    };
  }, [detailDay, user]);

  function toggleDaySelection(key: string) {
    setDaySelected((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      selectionRef.current.daySelected = next;
      return next;
    });
  }

  function toggleBlockSelection(blockId: string) {
    setBlockSelected((prev) => {
      const next = { ...prev, [blockId]: !prev[blockId] };
      selectionRef.current.blockSelected = next;
      return next;
    });
  }

  function applyDayMode(next: SelectionMode) {
    setDayMode(next);
    setBlockMode("idle");
    setBlockSelected({});
    if (next === "pending") {
      const map: Record<string, boolean> = {};
      days.forEach((day) => {
        if (day.pending > 0) map[day.key] = true;
      });
      setDaySelected(map);
      selectionRef.current.daySelected = map;
    } else if (next === "all") {
      const map: Record<string, boolean> = {};
      days.forEach((day) => {
        map[day.key] = true;
      });
      setDaySelected(map);
      selectionRef.current.daySelected = map;
    } else if (next === "individual") {
      setDaySelected({});
      selectionRef.current.daySelected = {};
    }
  }

  function applyBlockMode(next: SelectionMode) {
    setBlockMode(next);
    setDayMode("idle");
    setDaySelected({});
    if (next === "pending") {
      const map: Record<string, boolean> = {};
      detailBlocks.forEach(({ block, log }) => {
        if (isPendingMissed(log)) map[block.id] = true;
      });
      setBlockSelected(map);
      selectionRef.current.blockSelected = map;
    } else if (next === "all") {
      const map: Record<string, boolean> = {};
      detailBlocks.forEach(({ block }) => {
        map[block.id] = true;
      });
      setBlockSelected(map);
      selectionRef.current.blockSelected = map;
    } else if (next === "individual") {
      setBlockSelected({});
      selectionRef.current.blockSelected = {};
    }
  }

  async function sendDayReason() {
    if (!user || !reason.trim()) return;
    const uid = user.uid;
    const goalRef = profile?.goalStartDate ?? todayKey;
    setBusy(true);
    const targets = Object.entries(selectionRef.current.daySelected)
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
    setDaySelected({});
    setDayMode("idle");
    selectionRef.current.daySelected = {};
    const refreshed = await listBlockLogsBetween(uid, goalRef, yesterdayKey);
    setLogs(refreshed);
    await refreshPendingHistory();
    setBusy(false);
  }

  async function sendBlockReason() {
    if (!user || !detailDay || !reason.trim()) return;
    const uid = user.uid;
    const goalRef = profile?.goalStartDate ?? todayKey;
    setBusy(true);
    const updates: Array<{ dateKey: string; blockId: string; missedReason: string }> = [];
    Object.entries(selectionRef.current.blockSelected).forEach(([blockId, selected]) => {
      if (!selected) return;
      updates.push({ dateKey: detailDay, blockId, missedReason: reason.trim() });
    });
    if (updates.length) {
      await batchSaveMissedReasons(uid, updates);
      for (const u of updates) {
        const row = detailBlocks.find((item) => item.block.id === u.blockId)?.log;
        if (row) {
          await saveBlockLog(uid, detailDay, u.blockId, {
            ...row,
            missedReason: u.missedReason,
          });
        }
      }
    }
    setReason("");
    setBlockSelected({});
    setBlockMode("idle");
    selectionRef.current.blockSelected = {};
    const merged = await fetchMergedDayBlocks(uid, detailDay);
    setDetailBlocks(merged);
    const refreshed = await listBlockLogsBetween(uid, goalRef, yesterdayKey);
    setLogs(refreshed);
    await refreshPendingHistory();
    setBusy(false);
  }

  const activeMode = detailDay ? blockMode : dayMode;
  const selectionActive = activeMode !== "idle";

  return (
    <main id="main-content" className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-4 py-12">
      {/* NEXORA-FIX: BUG-4 — page-level back on day-cards view */}
      {!detailDay ? (
        <button
          type="button"
          className="inline-flex w-fit items-center gap-2 text-sm text-muted transition hover:text-accent-orange"
          onClick={() => router.back()}
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Back
        </button>
      ) : null}

      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
        <p className="font-mono text-xs uppercase tracking-[0.35em] text-muted">History</p>
        <h1 className="mt-2 text-4xl text-accent-orange">Past day manager</h1>
        {!detailDay ? (
          <p className="mt-2 text-sm text-muted">
            Close the loop on unfinished blocks before tomorrow&apos;s morning entry unlocks.
          </p>
        ) : null}
      </motion.div>

      {!detailDay ? (
        <>
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" onClick={() => applyDayMode("pending")}>
              Select only pending
            </Button>
            <Button type="button" variant="secondary" onClick={() => applyDayMode("individual")}>
              Select individual
            </Button>
            <Button type="button" variant="secondary" onClick={() => applyDayMode("all")}>
              Select all
            </Button>
            {dayMode !== "idle" ? (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setDayMode("idle");
                  setDaySelected({});
                  selectionRef.current.daySelected = {};
                }}
              >
                Cancel
              </Button>
            ) : null}
          </div>
          {selectionActive ? (
            <>
              <label className="mt-4 flex flex-col gap-2 text-sm text-muted" htmlFor="bulkReason">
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
                disabled={!reason.trim()}
                loading={busy}
                onClick={() => void sendDayReason()}
              >
                Send reason
              </Button>
            </>
          ) : null}
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {days.map((day) => {
              const isToday = day.key === todayKey;
              const selectedState = Boolean(daySelected[day.key]);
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
                  individualMode={dayMode === "individual"}
                  onOpenDetail={() => {
                    setDetailDay(day.key);
                    setBlockMode("idle");
                    setBlockSelected({});
                    setReason("");
                  }}
                  onToggleSelect={() => toggleDaySelection(day.key)}
                />
              );
            })}
          </div>
          </motion.div>
        </>
      ) : (
        <section className="flex flex-col gap-4">
          <button
            type="button"
            className="inline-flex items-center gap-2 text-sm text-muted transition hover:text-accent-orange"
            onClick={() => {
              setDetailDay(null);
              setBlockMode("idle");
              setBlockSelected({});
            }}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Back to days
          </button>
          <h2 className="text-3xl text-accent-orange">
            {new Intl.DateTimeFormat("en-GB", {
              day: "2-digit",
              month: "short",
              year: "numeric",
            }).format(parseLocalDateKey(detailDay))}
          </h2>
          {/* NEXORA-FIX: U4 — block-level 3-mode selection */}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" onClick={() => applyBlockMode("pending")}>
              Select only pending
            </Button>
            <Button type="button" variant="secondary" onClick={() => applyBlockMode("individual")}>
              Select individual
            </Button>
            <Button type="button" variant="secondary" onClick={() => applyBlockMode("all")}>
              Select all
            </Button>
            {blockMode !== "idle" ? (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setBlockMode("idle");
                  setBlockSelected({});
                  selectionRef.current.blockSelected = {};
                }}
              >
                Cancel
              </Button>
            ) : null}
          </div>
          {blockMode !== "idle" ? (
            <>
              <label className="flex flex-col gap-2 text-sm text-muted" htmlFor="blockBulkReason">
                Shared reason for selected blocks
                <textarea
                  id="blockBulkReason"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  rows={4}
                  className="rounded-xl border border-surface2 bg-surface2/40 px-3 py-3 text-sm text-txt focus:border-accent-cyan focus:outline-none focus:ring-2 focus:ring-accent-cyan/40"
                />
              </label>
              <Button
                type="button"
                className="self-start"
                disabled={!reason.trim()}
                loading={busy}
                onClick={() => void sendBlockReason()}
              >
                Send reason
              </Button>
            </>
          ) : null}
          {/* NEXORA-FIX: BUG-7 — block-level view from config + logs with loading skeleton */}
          {detailLoading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((slot) => (
                <div
                  key={slot}
                  className="h-28 animate-pulse rounded-xl border border-surface2 bg-surface2/60"
                />
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              {detailBlocks.map(({ block, log }) => {
                const selected = Boolean(blockSelected[block.id]);
                return (
                  <div
                    key={block.id}
                    className={[
                      "rounded-xl border transition",
                      selected ? "border-accent-orange" : "border-transparent",
                    ].join(" ")}
                  >
                    {blockMode === "individual" ? (
                      <label className="flex items-center gap-2 px-4 pt-3 text-xs font-semibold uppercase tracking-wide text-muted">
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() => toggleBlockSelection(block.id)}
                          className="h-4 w-4 accent-accent-orange"
                        />
                        Select block
                      </label>
                    ) : null}
                    <BlockCard
                      log={log}
                      blockTitle={block.title || block.name}
                      timeRange={`${block.startTime} → ${block.endTime}`}
                      onSaveReason={async (value) => {
                        if (!user || !detailDay || !value) return;
                        const uid = user.uid;
                        const goalRef = profile?.goalStartDate ?? todayKey;
                        await saveBlockLog(uid, detailDay, block.id, {
                          ...log,
                          missedReason: value,
                        });
                        const merged = await fetchMergedDayBlocks(uid, detailDay);
                        setDetailBlocks(merged);
                        const refreshed = await listBlockLogsBetween(uid, goalRef, yesterdayKey);
                        setLogs(refreshed);
                        await refreshPendingHistory();
                      }}
                    />
                  </div>
                );
              })}
              {!detailBlocks.length ? (
                <p className="text-sm text-muted">No blocks scheduled for this day.</p>
              ) : null}
            </div>
          )}
        </section>
      )}
    </main>
  );
}
