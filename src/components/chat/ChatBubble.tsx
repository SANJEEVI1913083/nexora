"use client";

import { motion } from "framer-motion";

import type { ChatJournalEntry } from "@/types";

export interface ChatBubbleProps {
  entry: ChatJournalEntry;
}

export function ChatBubble({ entry }: ChatBubbleProps) {
  const isUser = entry.role === "user";
  return (
    <motion.article
      initial={{ opacity: 0, x: isUser ? 24 : -24 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ type: "spring", stiffness: 420, damping: 32 }}
      className={[
        "max-w-[85%] rounded-2xl px-4 py-3 text-sm shadow-card",
        isUser
          ? "ml-auto bg-accent-orange text-bg"
          : "mr-auto border border-surface2 bg-surface2 text-txt2",
      ].join(" ")}
      aria-label={isUser ? "You said" : "NEXORA said"}
    >
      <p className="whitespace-pre-wrap break-words">{entry.content}</p>
      {entry.reportType ? (
        <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.2em] text-muted">
          Report · {entry.reportType}
        </p>
      ) : null}
    </motion.article>
  );
}
