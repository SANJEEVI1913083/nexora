"use client";

import { Menu, X } from "lucide-react";
import { useState } from "react";

export interface ChatSidebarProps {
  sessionKeys: string[];
  activeDate: string | null;
  onSelectAll: () => void;
  onSelectDate: (dateKey: string) => void;
}

function labelForKey(key: string): string {
  if (key === "unknown") return "Unknown date";
  const today = new Date().toISOString().split("T")[0] ?? "";
  const yesterday = new Date(Date.now() - 86400000).toISOString().split("T")[0] ?? "";
  if (key === today) return "Today";
  if (key === yesterday) return "Yesterday";
  try {
    const [y, m, d] = key.split("-").map((n) => Number.parseInt(n, 10));
    const dt = new Date(y, m - 1, d);
    return new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(dt);
  } catch {
    return key;
  }
}

export function ChatSidebar({
  sessionKeys,
  activeDate,
  onSelectAll,
  onSelectDate,
}: ChatSidebarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const nav = (
    <nav aria-label="Chat sessions by date" className="flex flex-col gap-1">
      <button
        type="button"
        onClick={() => {
          onSelectAll();
          setMobileOpen(false);
        }}
        className={[
          "w-full rounded-lg px-3 py-2 text-left text-sm font-semibold transition",
          activeDate === null
            ? "bg-accent-orange/15 text-accent-orange"
            : "text-muted hover:bg-surface2 hover:text-txt",
        ].join(" ")}
      >
        All messages
      </button>
      {sessionKeys.map((key) => (
        <button
          key={key}
          type="button"
          onClick={() => {
            onSelectDate(key);
            setMobileOpen(false);
          }}
          className={[
            "w-full rounded-lg px-3 py-2 text-left text-sm transition",
            activeDate === key
              ? "bg-accent-orange/15 text-accent-orange"
              : "text-muted hover:bg-surface2 hover:text-txt",
          ].join(" ")}
        >
          {labelForKey(key)}
        </button>
      ))}
    </nav>
  );

  return (
    <>
      <div className="flex items-center justify-between md:hidden">
        <p className="text-xs font-semibold uppercase tracking-wide text-accent-cyan">Sessions</p>
        <button
          type="button"
          onClick={() => setMobileOpen((open) => !open)}
          className="flex h-11 w-11 items-center justify-center rounded-full border border-surface2 text-txt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
          aria-expanded={mobileOpen}
          aria-controls="chat-sidebar-panel"
          aria-label={mobileOpen ? "Close session list" : "Open session list"}
        >
          {mobileOpen ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
        </button>
      </div>
      <aside
        id="chat-sidebar-panel"
        className={[
          "rounded-2xl border border-surface2 bg-surface p-4 text-sm text-muted md:block",
          mobileOpen ? "block" : "hidden md:block",
        ].join(" ")}
      >
        <p className="hidden text-xs uppercase tracking-wide text-accent-cyan md:block">Sessions</p>
        <div className="mt-0 md:mt-3">{nav}</div>
      </aside>
    </>
  );
}
