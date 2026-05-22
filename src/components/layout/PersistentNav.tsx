"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Brain, Clock, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo, useState } from "react";

import { useApp } from "@/context/AppContext";
import { useAuth } from "@/context/AuthContext";
import { SettingsModal } from "@/components/layout/SettingsModal";

export function PersistentNav() {
  const pathname = usePathname();
  const { user, profile } = useAuth();
  const { unreadAiReports, unreadHasReport } = useApp();
  const [settingsOpen, setSettingsOpen] = useState(false);

  const displayName = useMemo(() => {
    if (profile?.displayName) return profile.displayName;
    if (user?.displayName) return user.displayName;
    if (user?.email) return user.email.split("@")[0] ?? "Operator";
    return "Guest";
  }, [profile, user]);

  const showChatBadge = unreadAiReports > 0;
  const hideOnLogin = pathname === "/login";

  if (hideOnLogin) {
    return null;
  }

  return (
    <>
      <header className="pointer-events-none fixed inset-x-0 top-0 z-40 flex items-start justify-between px-4 pt-4">
        <div className="pointer-events-auto rounded-full border border-surface2 bg-surface/90 px-4 py-2 text-sm font-semibold text-txt shadow-card backdrop-blur">
          {displayName}
        </div>
        <div className="pointer-events-auto flex items-center gap-2">
          <Link
            href="/history"
            aria-label="Open history"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-surface2 bg-surface/90 text-txt shadow-card backdrop-blur transition hover:border-accent-orange/60 hover:text-accent-orange focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
          >
            <Clock className="h-5 w-5" aria-hidden />
          </Link>
        </div>
      </header>

      <footer className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex items-end justify-between px-4 pb-4">
        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          aria-label="Open settings"
          className="pointer-events-auto flex h-12 w-12 items-center justify-center rounded-full border border-surface2 bg-surface/90 text-txt shadow-card backdrop-blur transition hover:border-accent-orange/60 hover:text-accent-orange focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
        >
          <Settings className="h-5 w-5" aria-hidden />
        </button>
        <div className="pointer-events-auto relative">
          <Link
            href="/chat"
            aria-label="Open AI coach chat"
            className="flex h-12 w-12 items-center justify-center rounded-full border border-accent-orange/60 bg-surface/90 text-accent-orange shadow-glow backdrop-blur transition hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
          >
            <Brain className="h-5 w-5" aria-hidden />
          </Link>
          <AnimatePresence>
              {showChatBadge ? (
              <motion.span
                initial={{ scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.6, opacity: 0 }}
                className={[
                  "absolute -right-1 -top-1 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full px-1 text-[10px] font-bold text-bg shadow-glow",
                  unreadHasReport ? "bg-[#FF6B00]" : "bg-accent-orange",
                ].join(" ")}
              >
                {unreadAiReports > 9 ? "9+" : unreadAiReports}
              </motion.span>
            ) : null}
          </AnimatePresence>
          {showChatBadge ? (
            <span className="pointer-events-none absolute inset-0 -m-1 animate-pulse-ring rounded-full" />
          ) : null}
        </div>
      </footer>

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </>
  );
}
