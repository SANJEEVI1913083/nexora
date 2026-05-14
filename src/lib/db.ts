import Dexie, { type Table } from "dexie";

import type {
  BlockLog,
  BlocksConfig,
  ChatJournalEntry,
  DailyLog,
  UserProfile,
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

class NexoraDexie extends Dexie {
  profiles!: Table<CachedProfileRow, string>;
  blocks!: Table<CachedBlocksRow, string>;
  dailyLogs!: Table<CachedDailyLogRow, string>;
  blockLogs!: Table<CachedBlockLogRow, string>;
  chatJournal!: Table<CachedChatRow, string>;

  constructor() {
    super("nexora_db");
    this.version(1).stores({
      profiles: "id, updatedAt",
      blocks: "id, updatedAt",
      dailyLogs: "id, updatedAt",
      blockLogs: "id, updatedAt, pendingSync",
      chatJournal: "id, updatedAt, pendingSync",
    });
  }
}

export const nexoraDb = new NexoraDexie();
