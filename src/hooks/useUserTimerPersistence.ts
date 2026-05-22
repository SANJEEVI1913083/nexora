import { useCallback, useEffect, useState } from "react";

import type { UserTimerState } from "@/types";
import { nexoraDb, type UserTimerStateRecord } from "@/lib/db";
import { getFirebaseDb } from "@/lib/firebase";
import { doc, getDoc, setDoc, deleteDoc } from "firebase/firestore";

interface UseUserTimerPersistenceResult {
  loadState: () => Promise<UserTimerState | null>;
  saveState: (state: UserTimerState) => Promise<void>;
  clearState: () => Promise<void>;
  isSaving: boolean;
  lastSavedAt: string | null;
}

export function useUserTimerPersistence(
  uid: string,
  date: string
): UseUserTimerPersistenceResult {
  const [isSaving, setIsSaving] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  const loadState = useCallback(async (): Promise<UserTimerState | null> => {
    try {
      // STEP 1: Check Dexie for today's date + uid
      const dexieResult = await nexoraDb.user_timer_state
        .where("uid")
        .equals(uid)
        .and((record) => record.date === date)
        .first();

      if (dexieResult) {
        return dexieResult as UserTimerState;
      }

      // STEP 2b: Dexie is empty AND navigator.onLine
      if (typeof navigator !== "undefined" && navigator.onLine) {
        try {
          const fsRef = doc(getFirebaseDb(), `users/${uid}/daily_logs/${date}/timer_state`);
          const fsSnap = await getDoc(fsRef);
          if (fsSnap.exists()) {
            const data = fsSnap.data() as UserTimerState;
            await nexoraDb.user_timer_state.add(data as UserTimerStateRecord);
            return data;
          }
        } catch {
          // Firestore error, continue to STEP 3
        }
      }

      // STEP 3: No saved state anywhere
      return null;
    } catch (error) {
      console.error("Failed to load timer state:", error);
      return null;
    }
  }, [uid, date]);

  const saveState = useCallback(
    async (state: UserTimerState): Promise<void> => {
      setIsSaving(true);
      try {
        // Always write to Dexie first
        const existing = await nexoraDb.user_timer_state
          .where("uid")
          .equals(uid)
          .and((record) => record.date === date)
          .first();

        if (existing) {
          await nexoraDb.user_timer_state.update(
            existing.id!,
            state as unknown as Parameters<typeof nexoraDb.user_timer_state.update>[1]
          );
        } else {
          await nexoraDb.user_timer_state.add(state as UserTimerStateRecord);
        }

        setLastSavedAt(state.lastSavedAt);

        // Write to Firestore if online
        if (typeof navigator !== "undefined" && navigator.onLine) {
          try {
            const fsRef = doc(
              getFirebaseDb(),
              `users/${uid}/daily_logs/${date}/timer_state`
            );
            await setDoc(fsRef, state, { merge: true });
          } catch {
            // Firestore write failed, but Dexie has it
          }
        }
      } catch (error) {
        console.error("Failed to save timer state:", error);
      } finally {
        setIsSaving(false);
      }
    },
    [uid, date]
  );

  const clearState = useCallback(async (): Promise<void> => {
    try {
      // Delete from Dexie
      const existing = await nexoraDb.user_timer_state
        .where("uid")
        .equals(uid)
        .and((record) => record.date === date)
        .first();

      if (existing?.id) {
        await nexoraDb.user_timer_state.delete(existing.id);
      }

      // Delete from Firestore if online
      if (typeof navigator !== "undefined" && navigator.onLine) {
        try {
          const fsRef = doc(
            getFirebaseDb(),
            `users/${uid}/daily_logs/${date}/timer_state`
          );
          await deleteDoc(fsRef);
        } catch {
          // Firestore delete failed, but Dexie is cleared
        }
      }

      setLastSavedAt(null);
    } catch (error) {
      console.error("Failed to clear timer state:", error);
    }
  }, [uid, date]);

  // Setup online listener for Dexie → Firestore sync
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleOnline = async () => {
      try {
        const dexieRecord = await nexoraDb.user_timer_state
          .where("uid")
          .equals(uid)
          .and((record) => record.date === date)
          .first();

        if (dexieRecord) {
          const fsRef = doc(
            getFirebaseDb(),
            `users/${uid}/daily_logs/${date}/timer_state`
          );
          await setDoc(fsRef, dexieRecord as UserTimerState, { merge: true });
        }
      } catch (error) {
        console.error("Failed to sync timer state on online:", error);
      }
    };

    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [uid, date]);

  return {
    loadState,
    saveState,
    clearState,
    isSaving,
    lastSavedAt,
  };
}
