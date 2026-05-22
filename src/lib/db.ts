import Dexie, { type Table } from "dexie";

import type {
  BlockLog,
  BlocksConfig,
  ChatJournalEntry,
  DailyLog,
  UserProfile,
  UserTimerState,
} from "@/types";

export interface CachedProfileRow {
  id: string;
  profile: UserProfile;
  updatedAt: string;
}

export interface CachedBlocksRow {
  id: string;
  config: BlocksConfig;
  updatedAt: string;
}

export interface CachedDailyLogRow {
  id: string;
  log: DailyLog;
  updatedAt: string;
}

export interface CachedBlockLogRow {
  id: string;
  entry: BlockLog;
  updatedAt: string;
  pendingSync: boolean;
}

export interface CachedChatRow {
  id: string;
  entry: ChatJournalEntry;
  updatedAt: string;
  pendingSync: boolean;
}

export interface PendingSyncRow {
  id: string;
  collectionPath: string;
  docId: string;
  payload: Record<string, unknown>;
  updatedAt: string;
}

export interface UserTimerStateRecord extends UserTimerState {
  id?: number;
}

class NexoraDexie extends Dexie {
  profiles!: Table<CachedProfileRow, string>;
  blocks!: Table<CachedBlocksRow, string>;
  blocksConfig!: Table<CachedBlocksRow, string>;
  dailyLogs!: Table<CachedDailyLogRow, string>;
  daily_logs!: Table<CachedDailyLogRow, string>;
  blockLogs!: Table<CachedBlockLogRow, string>;
  block_logs!: Table<CachedBlockLogRow, string>;
  chatJournal!: Table<CachedChatRow, string>;
  chat_journal!: Table<CachedChatRow, string>;
  pendingSync!: Table<PendingSyncRow, string>;
  pending_sync!: Table<PendingSyncRow, string>;
  userTimerState!: Table<UserTimerStateRecord, number>;
  user_timer_state!: Table<UserTimerStateRecord, number>;

  constructor() {
    super("nexora_db");
    this.version(2).stores({
      profiles: "id, updatedAt",
      blocks_config: "id, updatedAt",
      daily_logs: "id, updatedAt",
      block_logs: "id, updatedAt, pendingSync",
      chat_journal: "id, updatedAt, pendingSync",
      pending_sync: "id, collectionPath, updatedAt",
      user_timer_state: "++id, uid, date",
    });
    this.blocks = this.table("blocks_config") as Table<CachedBlocksRow, string>;
    this.blocksConfig = this.table("blocks_config") as Table<CachedBlocksRow, string>;
    this.dailyLogs = this.table("daily_logs") as Table<CachedDailyLogRow, string>;
    this.daily_logs = this.table("daily_logs") as Table<CachedDailyLogRow, string>;
    this.blockLogs = this.table("block_logs") as Table<CachedBlockLogRow, string>;
    this.block_logs = this.table("block_logs") as Table<CachedBlockLogRow, string>;
    this.chatJournal = this.table("chat_journal") as Table<CachedChatRow, string>;
    this.chat_journal = this.table("chat_journal") as Table<CachedChatRow, string>;
    this.pendingSync = this.table("pending_sync") as Table<PendingSyncRow, string>;
    this.pending_sync = this.table("pending_sync") as Table<PendingSyncRow, string>;
    this.userTimerState = this.table("user_timer_state") as Table<UserTimerStateRecord, number>;
    this.user_timer_state = this.table("user_timer_state") as Table<UserTimerStateRecord, number>;
  }
}

export const nexoraDb = new NexoraDexie();
