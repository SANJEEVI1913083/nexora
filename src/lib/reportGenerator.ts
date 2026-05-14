import type { BlockLog, DailyLog, ReportsMeta, UserProfile } from "@/types";
import {
  buildWeekSummary,
  completionRate,
  mergeBehavioralPatterns,
  extractMissedReasonPatterns,
  extractSkipReasonPatterns,
} from "@/lib/patternEngine";

export interface WeeklyDataset {
  profile: Pick<UserProfile, "goalText" | "displayName">;
  logs: BlockLog[];
  daily: DailyLog[];
  rangeLabel: string;
}

export interface ReportPromptBundle {
  systemPrompt: string;
  userContent: string;
}

export function weeklyReportSystemPrompt(): string {
  return [
    "You are an astrologist of human behavior.",
    "Analyse this person's week. Find the hidden patterns.",
    "Name exact blocks they struggled with. Name exact days.",
    "Predict what problems they will face next week.",
    "Give 3 specific, warm, actionable suggestions.",
    "Speak with calm authority. Not judgment. Not lectures.",
    "End with one powerful one-line prediction.",
  ].join(" ");
}

export function monthlyReportSystemPrompt(): string {
  return [
    "You are an astrologist of human behavior.",
    "Analyse this person's month. Compare first week vs last week performance.",
    "Surface growth or regression with concrete dates and block names.",
    "Give 3 specific, warm, actionable suggestions.",
    "End with one powerful one-line prediction.",
  ].join(" ");
}

export function yearlyReportSystemPrompt(): string {
  return [
    "You are an astrologist of human behavior.",
    "Analyse the full arc from Day 1 to now.",
    "Contrast early completion discipline with current discipline.",
    "Assess goal trajectory and mindset drift.",
    "Give 3 specific, warm, actionable suggestions.",
    "End with one powerful one-line prediction.",
  ].join(" ");
}

export function buildWeeklyUserPayload(dataset: WeeklyDataset): string {
  const rate = completionRate(dataset.logs);
  const summary = buildWeekSummary(dataset.logs);
  const patterns = mergeBehavioralPatterns(
    extractSkipReasonPatterns(dataset.logs),
    extractMissedReasonPatterns(dataset.logs)
  );
  return JSON.stringify({
    range: dataset.rangeLabel,
    goal: dataset.profile.goalText,
    displayName: dataset.profile.displayName,
    completionRatePercent: rate,
    weekSummary: summary,
    patterns,
    dailyHighlights: dataset.daily.map((d) => ({
      date: d.date,
      wake: d.wakeTime,
      sleep: d.sleepTime,
      matchedWake: d.timeMatchedWake,
      matchedSleep: d.timeMatchedSleep,
      scheduleMode: d.scheduleMode,
    })),
    blockSnapshots: dataset.logs.map((l) => ({
      date: l.date,
      blockId: l.blockId,
      completed: l.completed,
      skipped: l.skipped,
      skipReason: l.skipReason,
      missedReason: l.missedReason,
      pomodoroRounds: l.pomodoroRounds,
    })),
  });
}

export function buildMonthlyUserPayload(
  profile: Pick<UserProfile, "goalText" | "displayName">,
  logs: BlockLog[],
  rangeLabel: string
): string {
  const rate = completionRate(logs);
  const summary = buildWeekSummary(logs);
  const patterns = mergeBehavioralPatterns(
    extractSkipReasonPatterns(logs),
    extractMissedReasonPatterns(logs)
  );
  return JSON.stringify({
    range: rangeLabel,
    goal: profile.goalText,
    displayName: profile.displayName,
    completionRatePercent: rate,
    monthSummary: summary,
    patterns,
    logs: logs.map((l) => ({
      date: l.date,
      blockId: l.blockId,
      completed: l.completed,
      skipped: l.skipped,
      skipReason: l.skipReason,
      missedReason: l.missedReason,
    })),
  });
}

export function buildYearlyUserPayload(
  profile: Pick<UserProfile, "goalText" | "displayName" | "goalStartDate" | "createdAt">,
  logs: BlockLog[],
  rangeLabel: string
): string {
  const rate = completionRate(logs);
  const patterns = mergeBehavioralPatterns(
    extractSkipReasonPatterns(logs),
    extractMissedReasonPatterns(logs)
  );
  return JSON.stringify({
    range: rangeLabel,
    goal: profile.goalText,
    displayName: profile.displayName,
    goalStartDate: profile.goalStartDate,
    createdAt: profile.createdAt,
    completionRatePercent: rate,
    patterns,
    totalLoggedBlocks: logs.length,
  });
}

export function shouldEmitWeeklyReport(now: Date, meta: Partial<ReportsMeta>): boolean {
  if (now.getDay() !== 0) {
    return false;
  }
  const last = meta.lastWeeklyReport;
  if (!last) {
    return true;
  }
  const prev = new Date(last).getTime();
  if (Number.isNaN(prev)) {
    return true;
  }
  const sixDaysMs = 6 * 24 * 60 * 60 * 1000;
  return now.getTime() - prev > sixDaysMs;
}

export function shouldEmitMonthlyReport(now: Date, meta: Partial<ReportsMeta>): boolean {
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (tomorrow.getDate() !== 1) {
    return false;
  }
  const monthKey = `${now.getFullYear()}-${now.getMonth()}`;
  const last = meta.lastMonthlyReport;
  if (!last) {
    return true;
  }
  const d = new Date(last);
  return `${d.getFullYear()}-${d.getMonth()}` !== monthKey;
}

export function shouldEmitYearlyReport(now: Date, meta: Partial<ReportsMeta>, goalStart: string): boolean {
  const isDec31 = now.getMonth() === 11 && now.getDate() === 31;
  let anniversary = false;
  try {
    const start = new Date(goalStart);
    if (!Number.isNaN(start.getTime())) {
      const years = now.getFullYear() - start.getFullYear();
      anniversary =
        years >= 1 &&
        now.getMonth() === start.getMonth() &&
        now.getDate() === start.getDate();
    }
  } catch {
    anniversary = false;
  }
  if (!isDec31 && !anniversary) {
    return false;
  }
  const yearKey = String(now.getFullYear());
  const last = meta.lastYearlyReport;
  if (!last) {
    return true;
  }
  return new Date(last).getFullYear().toString() !== yearKey;
}

export function buildReportPromptBundle(
  kind: "weekly" | "monthly" | "yearly",
  payload: string
): ReportPromptBundle {
  const systemPrompt =
    kind === "weekly"
      ? weeklyReportSystemPrompt()
      : kind === "monthly"
        ? monthlyReportSystemPrompt()
        : yearlyReportSystemPrompt();
  return {
    systemPrompt,
    userContent: payload,
  };
}
