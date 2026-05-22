import { collection, doc, setDoc } from "firebase/firestore";

import { getFirebaseDb } from "@/lib/firebase";
import { nexoraDb } from "@/lib/db";

export interface PendingSyncRow {
  id: string;
  collectionPath: string;
  docId: string;
  payload: unknown;
  updatedAt: string;
}

function resolveDocReference(collectionPath: string, docId: string) {
  const segments = collectionPath.split("/").filter((segment) => segment.length > 0);
  const root = collection(getFirebaseDb(), ...(segments as [string, ...string[]]));
  return doc(root, docId);
}

export async function enqueuePendingSync(entry: Omit<PendingSyncRow, "updatedAt">): Promise<void> {
  await nexoraDb.pendingSync.put({
    ...entry,
    payload: entry.payload as Record<string, unknown>,  
    updatedAt: new Date().toISOString(),
  });
}

export async function flushPendingSync(): Promise<void> {
  const rows = await nexoraDb.pendingSync.toArray();
  for (const row of rows) {
    try {
      await setDoc(resolveDocReference(row.collectionPath, row.docId), row.payload, {
        merge: true,
      });
      await nexoraDb.pendingSync.delete(row.id);
    } catch {
      // Keep failed items in the pending queue until the next attempt.
    }
  }
}
