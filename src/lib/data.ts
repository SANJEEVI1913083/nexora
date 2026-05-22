import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  Timestamp,
  where,
  writeBatch,
  type DocumentData,
  type Firestore,
  type Unsubscribe,
} from "firebase/firestore";

import type {
  Block,
  BlockLog,
  BlocksConfig,
  ChatJournalEntry,
  DailyLog,
  UserProfile,
  UserSettings,
} from "@/types";
import { getFirebaseDb } from "@/lib/firebase";
import { nexoraDb } from "@/lib/db";
import { enqueuePendingSync } from "@/lib/syncQueue";

const USERS = "users";

export function padDatePart(value: number): string {
  return value.toString().padStart(2, "0");
}

export function formatLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = padDatePart(date.getMonth() + 1);
  const d = padDatePart(date.getDate());
  return `${y}-${m}-${d}`;
}

export function parseLocalDateKey(key: string): Date {
  const [y, m, d] = key.split("-").map((p) => Number.parseInt(p, 10));
  return new Date(y, m - 1, d);
}

export function addDaysKey(key: string, deltaDays: number): string {
  const base = parseLocalDateKey(key);
  base.setDate(base.getDate() + deltaDays);
  return formatLocalDateKey(base);
}

export function compareDateKeys(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

export function minutesBetween(start: string, end: string): number {
  const [sh, sm] = start.split(":").map((n) => Number.parseInt(n, 10));
  const [eh, em] = end.split(":").map((n) => Number.parseInt(n, 10));
  const s = sh * 60 + sm;
  let e = eh * 60 + em;
  if (e < s) e += 24 * 60;
  return e - s;
}

export function timeToMinutes(value: string): number {
  const [h, m] = value.split(":").map((n) => Number.parseInt(n, 10));
  return h * 60 + m;
}

export function minutesToTime(total: number): string {
  const normalized = ((total % (24 * 60)) + 24 * 60) % (24 * 60);
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${padDatePart(h)}:${padDatePart(m)}`;
}

export function addMinutesToTime(value: string, delta: number): string {
  return minutesToTime(timeToMinutes(value) + delta);
}

export function diffMinutes(a: string, b: string): number {
  return Math.abs(timeToMinutes(a) - timeToMinutes(b));
}

export function blockDurationMinutes(block: Block): number {
  return minutesBetween(block.startTime, block.endTime);
}

export function buildDeviceFingerprint(): string {
  if (typeof window === "undefined") return "server";
  const raw = [
    navigator.userAgent,
    String(window.screen?.width ?? 0),
    Intl.DateTimeFormat().resolvedOptions().timeZone ?? "",
  ].join("|");
  let hash = 0;
  for (let i = 0; i < raw.length; i += 1) {
    hash = (hash << 5) - hash + raw.charCodeAt(i);
    hash |= 0;
  }
  return `nexora_${Math.abs(hash).toString(16)}`;
}

function db(): Firestore {
  return getFirebaseDb();
}

function userRoot(uid: string) {
  return doc(db(), USERS, uid);
}

function profileDoc(uid: string) {
  return doc(db(), USERS, uid, "profile", "default");
}

function blocksDoc(uid: string) {
  return doc(db(), USERS, uid, "blocks", "config");
}

function dailyLogDoc(uid: string, dateKey: string) {
  return doc(db(), USERS, uid, "daily_logs", dateKey);
}

function blockLogDoc(uid: string, dateKey: string, blockId: string) {
  return doc(db(), USERS, uid, "block_logs", `${dateKey}__${blockId}`);
}

function settingsDoc(uid: string) {
  return doc(db(), USERS, uid, "settings", "app");
}

function chatCollection(uid: string) {
  return collection(db(), USERS, uid, "chat_journal");
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function asNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && !Number.isNaN(value) ? value : fallback;
}

function asBlocks(data: DocumentData | undefined): BlocksConfig | null {
  if (!data) return null;
  const mode = data.mode === "per_day" ? "per_day" : "same";
  const itemsRaw = Array.isArray(data.items) ? data.items : [];
  const items: Block[] = itemsRaw.map((item: DocumentData) => ({
    id: asString(
      item.id,
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `block_${Math.random().toString(16).slice(2)}`
    ),
    name: asString(item.name, ""),
    title: asString(item.title, ""),
    description: asString(item.description, ""),
    startTime: asString(item.startTime, "06:00"),
    endTime: asString(item.endTime, "06:30"),
    pomodoroTime:
      item.pomodoroTime &&
      typeof item.pomodoroTime === "object" &&
      item.pomodoroTime !== null
        ? {
            studyMinutes: asNumber(
              (item.pomodoroTime as DocumentData).studyMinutes,
              25
            ),
            breakMinutes: asNumber(
              (item.pomodoroTime as DocumentData).breakMinutes,
              5
            ),
          }
        : null,
    isBreakBlock: asBoolean(item.isBreakBlock, false),
    order: asNumber(item.order, 0),
    dayOfWeek:
      typeof item.dayOfWeek === "number" && item.dayOfWeek >= 1 && item.dayOfWeek <= 7
        ? (item.dayOfWeek as Block["dayOfWeek"])
        : null,
  }));
  return { mode, items };
}

export function defaultUserSettings(): UserSettings {
  return {
    theme: "dark",
    soundOn: true,
    masterVolume: 80,
    blockAlarmVol: 80,
    pomodoroAlarmVol: 80,
    breakAnimationVol: 50,   
    breakAlarmVol: 70,
    notificationsOn: false,
  };
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const snap = await getDoc(profileDoc(uid));
  if (!snap.exists()) return null;
  const data = snap.data();
  const profile: UserProfile = {
    displayName: asString(data.displayName, "NEXORA User"),
    email: asString(data.email, ""),
    dob: asString(data.dob, ""),
    deviceId: asString(data.deviceId, ""),
    setupComplete: asBoolean(data.setupComplete, false),
    createdAt: asString(data.createdAt, new Date().toISOString()),
    goalText: asString(data.goalText, ""),
    goalStartDate: asString(data.goalStartDate, ""),
    wakeTime: asString(data.wakeTime, "06:00"),
    sleepTime: asString(data.sleepTime, "22:00"),
  };
  await nexoraDb.profiles.put({
    id: uid,
    profile,
    updatedAt: new Date().toISOString(),
  });
  return profile;
}

export async function saveUserProfile(uid: string, profile: UserProfile): Promise<void> {
  await setDoc(profileDoc(uid), profile, { merge: true });
  await nexoraDb.profiles.put({
    id: uid,
    profile,
    updatedAt: new Date().toISOString(),
  });
}

// NEXORA-FIX: U8 — save deviceId to Firestore profile
export async function saveUserProfileDeviceId(uid: string, deviceId: string): Promise<void> {
  await setDoc(profileDoc(uid), { deviceId }, { merge: true });
}

export function subscribeUserProfile(
  uid: string,
  onChange: (profile: UserProfile | null) => void
): Unsubscribe {
  return onSnapshot(profileDoc(uid), async (snap) => {
    if (!snap.exists()) {
      onChange(null);
      return;
    }
    const data = snap.data();
    const profile: UserProfile = {
      displayName: asString(data.displayName, "NEXORA User"),
      email: asString(data.email, ""),
      dob: asString(data.dob, ""),
      deviceId: asString(data.deviceId, ""),
      setupComplete: asBoolean(data.setupComplete, false),
      createdAt: asString(data.createdAt, new Date().toISOString()),
      goalText: asString(data.goalText, ""),
      goalStartDate: asString(data.goalStartDate, ""),
      wakeTime: asString(data.wakeTime, "06:00"),
      sleepTime: asString(data.sleepTime, "22:00"),
    };
    await nexoraDb.profiles.put({
      id: uid,
      profile,
      updatedAt: new Date().toISOString(),
    });
    onChange(profile);
  });
}

export async function fetchBlocksConfig(uid: string): Promise<BlocksConfig | null> {
  const snap = await getDoc(blocksDoc(uid));
  if (!snap.exists()) return null;
  const parsed = asBlocks(snap.data());
  if (parsed) {
    await nexoraDb.blocks.put({
      id: uid,
      config: parsed,
      updatedAt: new Date().toISOString(),
    });
  }
  return parsed;
}

export async function saveBlocksConfig(uid: string, config: BlocksConfig): Promise<void> {
  await setDoc(blocksDoc(uid), config, { merge: true });
  await nexoraDb.blocks.put({
    id: uid,
    config,
    updatedAt: new Date().toISOString(),
  });
}

export async function fetchDailyLog(
  uid: string,
  dateKey: string
): Promise<DailyLog | null> {
  const snap = await getDoc(dailyLogDoc(uid, dateKey));
  if (!snap.exists()) return null;
  const data = snap.data();
  const log: DailyLog = {
    date: asString(data.date, dateKey),
    dayNumber: asNumber(data.dayNumber, 1),
    morningEntryDone: asBoolean(data.morningEntryDone, false),
    wakeTime: asString(data.wakeTime, ""),
    sleepTime: asString(data.sleepTime, ""),
    timeMatchedWake: asBoolean(data.timeMatchedWake, false),
    timeMatchedSleep: asBoolean(data.timeMatchedSleep, false),
    wakeTimeMismatchReason: asString(data.wakeTimeMismatchReason, ""),
    sleepTimeMismatchReason: asString(data.sleepTimeMismatchReason, ""),
    scheduleMode: data.scheduleMode === "ai_optimised" ? "ai_optimised" : "original",
    aiOptimisedBlocks: Array.isArray(data.aiOptimisedBlocks)
      ? (data.aiOptimisedBlocks as Block[])
      : [],
  };
  await nexoraDb.dailyLogs.put({
    id: `${uid}__${dateKey}`,
    log,
    updatedAt: new Date().toISOString(),
  });
  return log;
}

export async function saveDailyLog(
  uid: string,
  dateKey: string,
  partial: Partial<DailyLog>
): Promise<void> {
  const ref = dailyLogDoc(uid, dateKey);
  const existing = await getDoc(ref);
  const prev = existing.exists() ? existing.data() : {};
  const next: DailyLog = {
    date: asString(partial.date ?? prev.date, dateKey),
    dayNumber: asNumber(partial.dayNumber ?? prev.dayNumber, 1),
    morningEntryDone: asBoolean(
      partial.morningEntryDone ?? prev.morningEntryDone,
      false
    ),
    wakeTime: asString(partial.wakeTime ?? prev.wakeTime, ""),
    sleepTime: asString(partial.sleepTime ?? prev.sleepTime, ""),
    timeMatchedWake: asBoolean(
      partial.timeMatchedWake ?? prev.timeMatchedWake,
      false
    ),
    timeMatchedSleep: asBoolean(
      partial.timeMatchedSleep ?? prev.timeMatchedSleep,
      false
    ),
    wakeTimeMismatchReason: asString(
      partial.wakeTimeMismatchReason ?? prev.wakeTimeMismatchReason,
      ""
    ),
    sleepTimeMismatchReason: asString(
      partial.sleepTimeMismatchReason ?? prev.sleepTimeMismatchReason,
      ""
    ),
    scheduleMode:
      partial.scheduleMode === "ai_optimised" ||
      prev.scheduleMode === "ai_optimised"
        ? "ai_optimised"
        : "original",
    aiOptimisedBlocks: Array.isArray(partial.aiOptimisedBlocks)
      ? partial.aiOptimisedBlocks
      : Array.isArray(prev.aiOptimisedBlocks)
        ? (prev.aiOptimisedBlocks as Block[])
        : [],
  };
  await setDoc(ref, next, { merge: true });
  await nexoraDb.dailyLogs.put({
    id: `${uid}__${dateKey}`,
    log: next,
    updatedAt: new Date().toISOString(),
  });
}

export async function fetchBlockLog(
  uid: string,
  dateKey: string,
  blockId: string
): Promise<BlockLog | null> {
  const snap = await getDoc(blockLogDoc(uid, dateKey, blockId));
  if (!snap.exists()) return null;
  const data = snap.data();
  return {
    blockId: asString(data.blockId, blockId),
    date: asString(data.date, dateKey),
    completed: asBoolean(data.completed, false),
    skipped: asBoolean(data.skipped, false),
    skipReason: asString(data.skipReason, ""),
    startedAt: asString(data.startedAt, ""),
    finishedAt: asString(data.finishedAt, ""),
    hyperModeUsed: asBoolean(data.hyperModeUsed, false),
    pomodoroRounds: asNumber(data.pomodoroRounds, 0),
    missedReason: asString(data.missedReason, ""),
  };
}

export async function saveBlockLog(
  uid: string,
  dateKey: string,
  blockId: string,
  partial: Partial<BlockLog>
): Promise<void> {
  const ref = blockLogDoc(uid, dateKey, blockId);
  const existing = await getDoc(ref);
  const prev = existing.exists() ? existing.data() : {};
  const next: BlockLog = {
    blockId: asString(partial.blockId ?? prev.blockId, blockId),
    date: asString(partial.date ?? prev.date, dateKey),
    completed: asBoolean(partial.completed ?? prev.completed, false),
    skipped: asBoolean(partial.skipped ?? prev.skipped, false),
    skipReason: asString(partial.skipReason ?? prev.skipReason, ""),
    startedAt: asString(partial.startedAt ?? prev.startedAt, ""),
    finishedAt: asString(partial.finishedAt ?? prev.finishedAt, ""),
    hyperModeUsed: asBoolean(partial.hyperModeUsed ?? prev.hyperModeUsed, false),
    pomodoroRounds: asNumber(partial.pomodoroRounds ?? prev.pomodoroRounds, 0),
    missedReason: asString(partial.missedReason ?? prev.missedReason, ""),
  };
  const online = typeof navigator === "undefined" ? true : navigator.onLine;
  const pendingPayload = {
    blockId: next.blockId,
    date: next.date,
    completed: next.completed,
    skipped: next.skipped,
    skipReason: next.skipReason,
    startedAt: next.startedAt,
    finishedAt: next.finishedAt,
    hyperModeUsed: next.hyperModeUsed,
    pomodoroRounds: next.pomodoroRounds,
    missedReason: next.missedReason,
  };
  if (online) {
    try {
      // NEXORA-FIX: U1 — enqueue pending sync on Firestore write failure
      await setDoc(ref, next, { merge: true });
    } catch {
      await enqueuePendingSync({
        id: `${uid}__${dateKey}__${blockId}`,
        collectionPath: `users/${uid}/block_logs`,
        docId: `${dateKey}__${blockId}`,
        payload: pendingPayload,
      });
    }
  } else {
    await enqueuePendingSync({
      id: `${uid}__${dateKey}__${blockId}`,
      collectionPath: `users/${uid}/block_logs`,
      docId: `${dateKey}__${blockId}`,
      payload: pendingPayload,
    });
  }
  await nexoraDb.blockLogs.put({
    id: `${uid}__${dateKey}__${blockId}`,
    entry: next,
    updatedAt: new Date().toISOString(),
    pendingSync: !online,
  });
}

export async function listBlockLogsBetween(
  uid: string,
  fromKey: string,
  toKey: string
): Promise<BlockLog[]> {
  const q = query(
    collection(db(), USERS, uid, "block_logs"),
    where("date", ">=", fromKey),
    where("date", "<=", toKey)
  );
  const snaps = await getDocs(q);
  return snaps.docs.map((docSnap) => {
    const data = docSnap.data();
    return {
      blockId: asString(data.blockId, ""),
      date: asString(data.date, ""),
      completed: asBoolean(data.completed, false),
      skipped: asBoolean(data.skipped, false),
      skipReason: asString(data.skipReason, ""),
      startedAt: asString(data.startedAt, ""),
      finishedAt: asString(data.finishedAt, ""),
      hyperModeUsed: asBoolean(data.hyperModeUsed, false),
      pomodoroRounds: asNumber(data.pomodoroRounds, 0),
      missedReason: asString(data.missedReason, ""),
    };
  });
}

export async function listBlockLogsForDate(
  uid: string,
  dateKey: string
): Promise<BlockLog[]> {
  const q = query(
    collection(db(), USERS, uid, "block_logs"),
    where("date", "==", dateKey)
  );
  const snaps = await getDocs(q);
  return snaps.docs.map((docSnap) => {
    const data = docSnap.data();
    return {
      blockId: asString(data.blockId, ""),
      date: asString(data.date, ""),
      completed: asBoolean(data.completed, false),
      skipped: asBoolean(data.skipped, false),
      skipReason: asString(data.skipReason, ""),
      startedAt: asString(data.startedAt, ""),
      finishedAt: asString(data.finishedAt, ""),
      hyperModeUsed: asBoolean(data.hyperModeUsed, false),
      pomodoroRounds: asNumber(data.pomodoroRounds, 0),
      missedReason: asString(data.missedReason, ""),
    };
  });
}

export interface MergedDayBlock {
  block: Block;
  log: BlockLog;
}

export async function fetchMergedDayBlocks(
  uid: string,
  dateKey: string
): Promise<MergedDayBlock[]> {
  const cfg = await fetchBlocksConfig(uid);
  if (!cfg) return [];
  const date = parseLocalDateKey(dateKey);
  const iso = date.getDay();
  const mapJs = iso === 0 ? 7 : (iso as 1 | 2 | 3 | 4 | 5 | 6 | 7);
  const source =
    cfg.mode === "same"
      ? cfg.items
      : cfg.items.filter((item) => item.dayOfWeek === mapJs);
  const ordered = source.slice().sort((a, b) => a.order - b.order);
  const logs = await listBlockLogsForDate(uid, dateKey);
  const logMap = new Map(logs.map((log) => [log.blockId, log]));
  return ordered.map((block) => ({
    block,
    log:
      logMap.get(block.id) ?? {
        blockId: block.id,
        date: dateKey,
        completed: false,
        skipped: false,
        skipReason: "",
        startedAt: "",
        finishedAt: "",
        hyperModeUsed: false,
        pomodoroRounds: 0,
        missedReason: "",
      },
  }));
}

export function isPendingMissed(log: BlockLog): boolean {
  return !log.completed && log.missedReason.trim() === "";
}

export async function hasPendingHistoryIssues(
  uid: string,
  goalStartDate: string
): Promise<boolean> {
  const today = formatLocalDateKey(new Date());
  const yesterday = addDaysKey(today, -1);
  if (compareDateKeys(yesterday, goalStartDate) < 0) {
    return false;
  }
  const rows = await listBlockLogsBetween(uid, goalStartDate, yesterday);
  return rows.some(isPendingMissed);
}

// NEXORA-FIX: U3 — fetch report journal entries for missed report detection
export async function listReportJournalEntries(
  uid: string
): Promise<ChatJournalEntry[]> {
    const q = query(
      chatCollection(uid),
      where("reportType", "in", ["weekly", "monthly"]),
      orderBy("date", "asc")
    );
    const snaps = await getDocs(q);
    return snaps.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        role: data.role === "assistant" ? "assistant" : "user",
        content: asString(data.content, ""),
        timestamp: asString(data.timestamp, new Date().toISOString()),
        date: asString(data.date, ""),
        reportType:
          data.reportType === "weekly" || data.reportType === "monthly"
            ? data.reportType
            : null,
      };
    });
  }

// NEXORA-FIX: U3 — fetch daily logs for range for report generation
export async function fetchDailyLogsForRange(
  uid: string,
    fromKey: string,
    toKey: string
  ): Promise<DailyLog[]> {
    const logs: DailyLog[] = [];
      const current = parseLocalDateKey(fromKey);
    const end = parseLocalDateKey(toKey);
    while (current <= end) {
      const key = formatLocalDateKey(current);
      const log = await fetchDailyLog(uid, key);
      if (log) {
        logs.push(log);
      }
      current.setDate(current.getDate() + 1);
    }
    return logs;
  }

export async function fetchUserSettings(uid: string): Promise<UserSettings> {
  const snap = await getDoc(settingsDoc(uid));
  if (!snap.exists()) return defaultUserSettings();
  const data = snap.data();
  return {
    theme:
      data.theme === "light" || data.theme === "system" || data.theme === "dark"
        ? data.theme
        : "dark",
    soundOn: asBoolean(data.soundOn, true),
    masterVolume: asNumber(data.masterVolume, 80),
    blockAlarmVol: asNumber(data.blockAlarmVol, 80),
    pomodoroAlarmVol: asNumber(data.pomodoroAlarmVol, 80),
    breakAnimationVol: asNumber(data.breakAnimationVol, 50),
    breakAlarmVol: asNumber(data.breakAlarmVol, 70),
    notificationsOn: asBoolean(data.notificationsOn, false),
  };
}

export async function saveUserSettings(uid: string, settings: UserSettings): Promise<void> {
  await setDoc(settingsDoc(uid), settings, { merge: true });
}

export async function appendChatJournal(
  uid: string,
  entry: Omit<ChatJournalEntry, "id">
): Promise<string> {
  const ref = doc(chatCollection(uid));
  const payload: ChatJournalEntry = {
    id: ref.id,
    ...entry,
    timestamp: entry.timestamp || new Date().toISOString(),
  };
  const online = typeof navigator === "undefined" ? true : navigator.onLine;
  if (online) {
    try {
      // NEXORA-FIX: U1/U3 — enqueue pending sync on chat journal write failure
      await setDoc(ref, payload);
    } catch {
      await enqueuePendingSync({
        id: ref.id,
        collectionPath: `users/${uid}/chat_journal`,
        docId: ref.id,
        payload,
      });
    }
  } else {
    await enqueuePendingSync({
      id: ref.id,
      collectionPath: `users/${uid}/chat_journal`,
      docId: ref.id,
      payload,
    });
  }
  await nexoraDb.chatJournal.put({
    id: `${uid}__${ref.id}`,
    entry: payload,
    updatedAt: new Date().toISOString(),
    pendingSync: !online,
  });
  return ref.id;
}

export async function listRecentChatJournal(
  uid: string,
  max = 50
): Promise<ChatJournalEntry[]> {
  const q = query(chatCollection(uid), orderBy("timestamp", "desc"), limit(max));
  const snaps = await getDocs(q);
  return snaps.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      role: data.role === "assistant" ? "assistant" : "user",
      content: asString(data.content, ""),
      timestamp: asString(data.timestamp, new Date().toISOString()),
      date: asString(data.date, ""),
      reportType:
        data.reportType === "weekly" ||
        data.reportType === "monthly" ||
        data.reportType === "yearly"
          ? data.reportType
          : null,
      readAt: typeof data.readAt === "string" ? data.readAt : null,
    };
  });
}

// NEXORA-FIX: U6 — subscribe to unread chat entries where readAt == null
export function subscribeUnreadChat(
  uid: string,
  onChange: (payload: { count: number; hasReport: boolean }) => void
): Unsubscribe {
  const q = query(chatCollection(uid), where("readAt", "==", null));
  return onSnapshot(q, (snap) => {
    const count = snap.size;
    let hasReport = false;
    for (const d of snap.docs) {
      const data = d.data();
      if (data.reportType === "weekly" || data.reportType === "monthly" || data.reportType === "yearly") {
        hasReport = true;
        break;
      }
    }
    onChange({ count, hasReport });
  });
}

// NEXORA-FIX: U6 — mark a set of chat messages as read (batch)
export async function markMessagesRead(uid: string, ids: string[]): Promise<void> {
  if (!ids.length) return;
  const batch = writeBatch(db());
  ids.forEach((id) => {
    const messageRef = doc(db(), USERS, uid, "chat_journal", id);
    batch.set(messageRef, { readAt: new Date().toISOString() }, { merge: true });
  });
  await batch.commit();
}

// NEXORA-FIX: U4 — batch save missed reasons to block_logs
export async function batchSaveMissedReasons(
  uid: string,
  updates: Array<{ dateKey: string; blockId: string; missedReason: string }>
): Promise<void> {
  if (!updates.length) return;
  const batch = writeBatch(db());
  for (const u of updates) {
    const ref = doc(db(), USERS, uid, "block_logs", `${u.dateKey}__${u.blockId}`);
    batch.set(ref, { missedReason: u.missedReason }, { merge: true });
  }
  await batch.commit();
}

export async function clearChatJournal(uid: string): Promise<void> {
  const snaps = await getDocs(chatCollection(uid));
  const batch = writeBatch(db());
  snaps.docs.forEach((d) => {
    batch.delete(d.ref);
  });
  await batch.commit();
  await nexoraDb.chatJournal.where("id").startsWith(`${uid}__`).delete();
}

export async function countUnreadReports(uid: string): Promise<number> {
  try {
    const items = await listRecentChatJournal(uid, 80);
    return items.filter((row) => row.reportType && row.role === "assistant").length;
  } catch {
    return 0;
  }
}

export async function seedUserDocument(uid: string, email: string): Promise<void> {
  const rootRef = userRoot(uid);
  const rootSnap = await getDoc(rootRef);
  if (!rootSnap.exists()) {
    await setDoc(rootRef, {
      createdAt: Timestamp.now(),
      email,
    });
  }
}

export async function getCachedProfileOffline(uid: string): Promise<UserProfile | null> {
  const row = await nexoraDb.profiles.get(uid);
  return row?.profile ?? null;
}

export async function getCachedBlocksOffline(uid: string): Promise<BlocksConfig | null> {
  const row = await nexoraDb.blocks.get(uid);
  return row?.config ?? null;
}
