// NEXORA-FIX: BUG-6 — persistent timer state across refresh, close, and re-login
const TIMER_KEY = "nexora_timer_state";

export type UserTimerStatus = "idle" | "running" | "paused" | "finished";
export type PomodoroPhase = "study" | "break";

export interface PersistedTimerState {
  uid: string;
  date: string;
  currentBlockIndex: number;
  completedBlockIds: string[];
  userTimerElapsedSeconds: number;
  userTimerStatus: UserTimerStatus;
  pomodoroPhase: PomodoroPhase;
  pomodoroElapsedSeconds: number;
  pomodoroRound: number;
  lastSavedAt: number;
}

export function saveTimerState(state: PersistedTimerState): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(TIMER_KEY, JSON.stringify(state));
}

export function loadTimerState(uid: string): PersistedTimerState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(TIMER_KEY);
    if (!raw) return null;
    const state = JSON.parse(raw) as PersistedTimerState;
    const today = new Date().toISOString().split("T")[0] ?? "";
    if (state.uid !== uid || state.date !== today) {
      clearTimerState();
      return null;
    }
    return state;
  } catch {
    return null;
  }
}

export function clearTimerState(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(TIMER_KEY);
}
