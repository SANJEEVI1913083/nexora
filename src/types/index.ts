export type ThemePreference = "dark" | "light" | "system";

export type BlockScheduleMode = "same" | "per_day";

/** Monday = 1 … Sunday = 7 */
export type WeekdayIndex = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface PomodoroConfig {
  studyMinutes: number;
  breakMinutes: number;
}

export interface Block {
  id: string;
  name: string;
  title: string;
  description: string;
  startTime: string;
  endTime: string;
  pomodoroTime: PomodoroConfig | null;
  isBreakBlock: boolean;
  order: number;
  dayOfWeek: WeekdayIndex | null;
}

export interface BlocksConfig {
  mode: BlockScheduleMode;
  items: Block[];
}

export interface UserProfile {
  displayName: string;
  email: string;
  dob: string;
  deviceId: string;
  setupComplete: boolean;
  createdAt: string;
  goalText: string;
  goalStartDate: string;
  wakeTime: string;
  sleepTime: string;
}

export interface UserSettings {
  theme: ThemePreference;
  soundOn: boolean;
  masterVolume: number;
  breakAnimationVol: number;  
  blockAlarmVol: number;
  pomodoroAlarmVol: number;
  breakAlarmVol: number;
  notificationsOn: boolean;
}

export type ScheduleMode = "original" | "ai_optimised";

export interface DailyLog {
  date: string;
  dayNumber: number;
  wakeTime: string;
  sleepTime: string;
  morningEntryDone: boolean;
  timeMatchedWake: boolean;
  timeMatchedSleep: boolean;
  wakeTimeMismatchReason: string;
  sleepTimeMismatchReason: string;
  scheduleMode: ScheduleMode;
  aiOptimisedBlocks: Block[];
}

export interface BlockLog {
  blockId: string;
  date: string;
  completed: boolean;
  skipped: boolean;
  skipReason: string;
  startedAt: string;
  finishedAt: string;
  hyperModeUsed: boolean;
  pomodoroRounds: number;
  missedReason: string;
}

export type ChatRole = "user" | "assistant";

export type ReportType = "weekly" | "monthly" | "yearly" | null;

export interface ChatJournalEntry {
  id: string;
  role: ChatRole;
  content: string;
  timestamp: string;
  date: string;
  reportType: ReportType;
  readAt?: string | null;
}

export interface AiUsage {
  count: number;
  resetAt: string;
}

export interface ReportsMeta {
  lastWeeklyReport: string;
  lastMonthlyReport: string;
  lastYearlyReport: string;
}

export interface PatternExample {
  label: string;
  detail: string;
}

export interface BehavioralPattern {
  pattern: string;
  frequency: number;
  examples: PatternExample[];
}

export interface WeekSummary {
  completed: number;
  skipped: number;
  topSkipReason: string;
}

export interface ChatContextPayload {
  goal: string;
  todayBlocks: Array<{ name: string; status: string; skipReason: string }>;
  recentPatterns: BehavioralPattern[];
  weekSummary: WeekSummary;
}

export interface AiProxyResponse {
  response: string;
  model: "groq" | "gemini";
}

export interface GeminiProxyResponse {
  response: string;
}

export interface UserTimerState {
  uid: string;
  date: string;
  // BLOCK POSITION — most critical fields
  currentBlockId: string;
  currentBlockIndex: number;
  // TIMER STATE
  elapsedSeconds: number;
  totalBlockSeconds: number;
  timerRunning: boolean;
  blockStartTime: string | null; // ISO — when START pressed
  // POMODORO STATE
  pomodoroPhase: "study" | "break" | null;
  pomodoroElapsedSeconds: number;
  pomodoroRound: number;
  // HYPER MODE
  hyperModeActive: boolean;
  hyperModeAddedSeconds: number;
  // PROGRESS TRACKING
  completedBlockIds: string[];
  skippedBlockIds: string[];
  // META
  lastSavedAt: string; // ISO timestamp
}
