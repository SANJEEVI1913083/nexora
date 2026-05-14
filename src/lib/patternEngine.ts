import type { BlockLog, BehavioralPattern, PatternExample, WeekSummary } from "@/types";

function normalizeReason(reason: string): string {
  return reason.trim().toLowerCase().replace(/\s+/g, " ");
}

function pushExample(map: Map<string, PatternExample[]>, key: string, example: PatternExample, max = 5) {
  const list = map.get(key) ?? [];
  if (list.length < max) {
    list.push(example);
  }
  map.set(key, list);
}

export function extractSkipReasonPatterns(logs: BlockLog[]): BehavioralPattern[] {
  const skipped = logs.filter((row) => row.skipped && row.skipReason.trim() !== "");
  if (skipped.length === 0) {
    return [];
  }
  const freq = new Map<string, number>();
  const examples = new Map<string, PatternExample[]>();

  for (const row of skipped) {
    const key = normalizeReason(row.skipReason);
    if (!key) continue;
    freq.set(key, (freq.get(key) ?? 0) + 1);
    pushExample(examples, key, {
      label: row.date,
      detail: row.skipReason.trim(),
    });
  }

  return Array.from(freq.entries())
    .map(([pattern, frequency]) => ({
      pattern,
      frequency,
      examples: examples.get(pattern) ?? [],
    }))
    .sort((a, b) => b.frequency - a.frequency)
    .slice(0, 8);
}

export function extractMissedReasonPatterns(logs: BlockLog[]): BehavioralPattern[] {
  const missed = logs.filter(
    (row) => !row.completed && !row.skipped && row.missedReason.trim() !== ""
  );
  if (missed.length === 0) {
    return [];
  }
  const freq = new Map<string, number>();
  const examples = new Map<string, PatternExample[]>();

  for (const row of missed) {
    const key = normalizeReason(row.missedReason);
    if (!key) continue;
    freq.set(key, (freq.get(key) ?? 0) + 1);
    pushExample(examples, key, {
      label: row.date,
      detail: row.missedReason.trim(),
    });
  }

  return Array.from(freq.entries())
    .map(([pattern, frequency]) => ({
      pattern,
      frequency,
      examples: examples.get(pattern) ?? [],
    }))
    .sort((a, b) => b.frequency - a.frequency)
    .slice(0, 8);
}

export function mergeBehavioralPatterns(
  skip: BehavioralPattern[],
  missed: BehavioralPattern[]
): BehavioralPattern[] {
  const map = new Map<string, BehavioralPattern>();
  for (const row of [...skip, ...missed]) {
    const prev = map.get(row.pattern);
    if (!prev) {
      map.set(row.pattern, { ...row });
    } else {
      map.set(row.pattern, {
        pattern: row.pattern,
        frequency: prev.frequency + row.frequency,
        examples: [...prev.examples, ...row.examples].slice(0, 5),
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.frequency - a.frequency).slice(0, 10);
}

export function buildWeekSummary(logs: BlockLog[]): WeekSummary {
  let completed = 0;
  let skipped = 0;
  const skipReasons: Record<string, number> = {};

  for (const row of logs) {
    if (row.completed) {
      completed += 1;
    }
    if (row.skipped) {
      skipped += 1;
      const r = row.skipReason.trim();
      if (r) {
        const key = normalizeReason(r);
        skipReasons[key] = (skipReasons[key] ?? 0) + 1;
      }
    }
  }

  let topSkipReason = "";
  let top = 0;
  for (const [reason, count] of Object.entries(skipReasons)) {
    if (count > top) {
      top = count;
      topSkipReason = reason;
    }
  }

  return {
    completed,
    skipped,
    topSkipReason: topSkipReason || "none recorded",
  };
}

export function completionRate(logs: BlockLog[]): number {
  if (logs.length === 0) return 0;
  const done = logs.filter((l) => l.completed).length;
  return Math.round((done / logs.length) * 1000) / 10;
}
