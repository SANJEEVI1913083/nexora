/**
 * Timer Storage — Synchronous localStorage abstraction
 * Handles live timer session persistence across navigation, refresh, and close
 * 
 * CRITICAL: This module provides SYNCHRONOUS reads, suitable for useState initializers
 * All operations are blocking and instant — no async/await
 */

export interface TimerSaveState {
  currentBlockIndex: number;
  currentBlockId: string;
  currentBlockName: string;
  elapsedSeconds: number;
  totalBlockSeconds: number;
  timerRunning: boolean;
  blockStartTimestamp: number | null;
  pomodoroPhase: "study" | "break" | null;
  pomodoroElapsedSeconds: number;
  pomodoroRound: number;
  hyperModeActive: boolean;
  hyperModeAddedSeconds: number;
  completedBlockIds: string[];
  skippedBlockIds: string[];
  savedAt: number;
}

/**
 * Get localStorage key for a specific user and date
 */
function getTimerKey(uid: string, date: string): string {
  return `nexora_timer_${uid}_${date}`;
}

/**
 * Save timer state to localStorage
 * SYNCHRONOUS operation
 */
export function saveTimerState(uid: string, date: string, state: TimerSaveState): void {
  if (typeof window === "undefined") return;
  try {
    const key = getTimerKey(uid, date);
    const payload = { ...state, savedAt: Date.now() };
    window.localStorage.setItem(key, JSON.stringify(payload));
  } catch (e) {
    console.error("[timerStorage] Save failed:", e);
  }
}

/**
 * Load timer state from localStorage
 * SYNCHRONOUS operation — safe to use in useState initializers
 * Returns null if:
 * - Key not found
 * - Parse fails
 * - Data is stale (> 24 hours old)
 */
export function loadTimerState(uid: string, date: string): TimerSaveState | null {
  if (typeof window === "undefined") return null;
  try {
    const key = getTimerKey(uid, date);
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as TimerSaveState;

    // Stale check: if savedAt is older than 24 hours, discard
    const ageMs = Date.now() - parsed.savedAt;
    if (ageMs > 86400000) {
      window.localStorage.removeItem(key);
      return null;
    }

    return parsed;
  } catch (e) {
    console.error("[timerStorage] Load failed:", e);
    return null;
  }
}

/**
 * Clear timer state from localStorage
 * SYNCHRONOUS operation
 */
export function clearTimerState(uid: string, date: string): void {
  if (typeof window === "undefined") return;
  try {
    const key = getTimerKey(uid, date);
    window.localStorage.removeItem(key);
  } catch (e) {
    console.error("[timerStorage] Clear failed:", e);
  }
}

/**
 * Adjust elapsed time if timer was running
 * If timer was stopped (blockStartTimestamp = null), return elapsedSeconds as-is
 * If timer was running, calculate seconds passed since blockStartTimestamp
 * and add to elapsedSeconds, capped at totalBlockSeconds
 */
export function adjustElapsedForRunningTime(state: TimerSaveState): number {
  // If not running or no start timestamp, return saved elapsed
  if (!state.timerRunning || state.blockStartTimestamp === null) {
    return state.elapsedSeconds;
  }

  // Timer was running — calculate how much time has passed
  const secondsPassed = Math.floor((Date.now() - state.blockStartTimestamp) / 1000);
  const adjusted = state.elapsedSeconds + secondsPassed;

  // Cap at total block duration to prevent overflow
  return Math.min(adjusted, state.totalBlockSeconds);
}
