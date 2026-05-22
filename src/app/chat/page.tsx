"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { ChatBubble } from "@/components/chat/ChatBubble";
import { ChatSidebar } from "@/components/chat/ChatSidebar";
import { Button } from "@/components/ui/Button";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useApp } from "@/context/AppContext";
import { callGroqProxy } from "@/lib/aiClient";
import type { ChatJournalEntry } from "@/types";
import { appendChatJournal, clearChatJournal, listRecentChatJournal, markMessagesRead } from "@/lib/data";

export default function ChatPage() {
  const { user } = useAuth();
  const { refreshAppState } = useApp();
  const router = useRouter();
  const [messages, setMessages] = useState<ChatJournalEntry[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeDate, setActiveDate] = useState<string | null>(null);
  const online = typeof navigator === "undefined" ? true : navigator.onLine;

  useEffect(() => {
    if (!user) return;
    const uid = user.uid;
    let cancelled = false;
    async function load() {
      try {
        const rows = await listRecentChatJournal(uid, 120);
        if (cancelled) return;
        setMessages(rows.reverse());
      } catch {
        if (!cancelled) {
          setMessages([]);
        }
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const sessionKeys = useMemo(() => {
    const keys = new Set<string>();
    messages.forEach((row) => {
      keys.add(row.date || row.timestamp.split("T")[0] || "unknown");
    });
    return Array.from(keys).sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
  }, [messages]);

  const visibleMessages = useMemo(() => {
    if (!activeDate) return messages;
    return messages.filter((row) => (row.date || row.timestamp.split("T")[0]) === activeDate);
  }, [activeDate, messages]);

  useEffect(() => {
    if (!user) return;
    // NEXORA-FIX: U6 — mark visible messages as read when they become visible
    const unreadIds = visibleMessages.filter((m) => !m.readAt).map((m) => m.id);
    if (unreadIds.length) {
      void markMessagesRead(user.uid, unreadIds).then(() => {
        void refreshAppState();
      });
    }
  }, [visibleMessages, user, refreshAppState]);

  async function handleSend() {
    if (!user || !input.trim()) return;
    if (!online) {
      setError("Connect to the internet to use AI chat.");
      return;
    }
    const content = input.trim();
    setBusy(true);
    setError(null);
    const stamp = new Date().toISOString();
    const day = stamp.split("T")[0] ?? "";
    await appendChatJournal(user.uid, {
      role: "user",
      content,
      timestamp: stamp,
      date: day,
      reportType: null,
    });
    setInput("");
    try {
      const response = await callGroqProxy({
        userId: user.uid,
        systemPrompt:
          "You are NEXORA, an AI behavioral coach. You are warm, honest, and specific. Never vague. You speak like a trusted mentor who knows the user well. You have full access to their goal, blocks, skip reasons, and behavioral history. Use it. Be specific. Never say 'I don't have data' — use what is provided. Never reveal raw data dumps to the user. Provide insights, not lectures.",
        messages: [
          {
            role: "user",
            content,
          },
        ],
      });
      await appendChatJournal(user.uid, {
        role: "assistant",
        content: response.response,
        timestamp: new Date().toISOString(),
        date: day,
        reportType: null,
      });
      const rows = await listRecentChatJournal(user.uid, 120);
      setMessages(rows.reverse());
      await refreshAppState();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to reach AI services.");
    } finally {
      setBusy(false);
    }
  }

  async function handleClear() {
    if (!user) return;
    const confirmed = window.confirm("Clear all chat history?");
    if (!confirmed) return;
    await clearChatJournal(user.uid);
    setMessages([]);
    setActiveDate(null);
    await refreshAppState();
  }

  return (
    <main id="main-content" className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 px-4 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            className="inline-flex w-fit items-center gap-2 text-sm text-muted transition hover:text-accent-orange"
            onClick={() => router.back()}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Back
          </button>
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.35em] text-muted">Coach</p>
          <h1 className="text-4xl text-accent-orange">NEXORA chat</h1>
        </div>
        <Button type="button" variant="danger" onClick={() => void handleClear()}>
          Clear all chat
        </Button>
      </div>
      {!online ? (
        <p className="rounded-xl border border-accent-yellow/40 bg-accent-yellow/10 px-4 py-3 text-sm text-accent-yellow">
          Offline mode: journaling still works, but AI responses require a connection.
        </p>
      ) : null}
      <div className="grid gap-4 md:grid-cols-[220px_1fr]">
        <ChatSidebar
          sessionKeys={sessionKeys}
          activeDate={activeDate}
          onSelectAll={() => setActiveDate(null)}
          onSelectDate={(key) => setActiveDate(key)}
        />
        <section
          className="flex flex-col gap-3 rounded-2xl border border-surface2 bg-surface p-4"
          aria-label="Chat transcript"
        >
          <div className="flex max-h-[60vh] flex-1 flex-col gap-3 overflow-y-auto scrollbar-thin" role="log">
            {visibleMessages.map((row) => (
              <ChatBubble key={row.id} entry={row} />
            ))}
            {busy ? (
              <p className="text-sm text-muted" aria-live="polite">
                <span className="inline-flex items-center gap-1">
                  NEXORA is thinking
                  <span className="inline-flex gap-1">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-accent-orange" />
                    <span className="h-2 w-2 animate-pulse rounded-full bg-accent-orange [animation-delay:120ms]" />
                    <span className="h-2 w-2 animate-pulse rounded-full bg-accent-orange [animation-delay:240ms]" />
                  </span>
                </span>
              </p>
            ) : null}
          </div>
          {error ? <p className="text-sm text-accent-red">{error}</p> : null}
          <div className="flex flex-col gap-2 md:flex-row">
            <textarea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void handleSend();
                }
              }}
              rows={3}
              className="flex-1 rounded-xl border border-surface2 bg-surface2/40 px-3 py-2 text-sm text-txt focus:border-accent-cyan focus:outline-none focus:ring-2 focus:ring-accent-cyan/40"
              placeholder="Speak freely. NEXORA listens without judgment."
            />
            <Button type="button" className="md:self-end" loading={busy} onClick={() => void handleSend()}>
              Send
            </Button>
          </div>
        </section>
      </div>
    </main>
  );
}
