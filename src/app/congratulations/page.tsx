"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { useMemo } from "react";

import { Button } from "@/components/ui/Button";
import { useAuth } from "@/context/AuthContext";

export default function CongratulationsPage() {
  const { profile } = useAuth();
  const particles = useMemo(
    () =>
      Array.from({ length: 42 }).map((_, index) => ({
        id: index,
        x: (index * 17) % 100,
        delay: (index % 5) * 0.08,
        duration: 1.8 + (index % 7) * 0.08,
        hue: index % 2 === 0 ? "#FF6B00" : "#FFD700",
      })),
    []
  );

  return (
    <main
      id="main-content"
      className="relative mx-auto flex w-full max-w-3xl flex-1 flex-col items-center gap-6 overflow-hidden px-4 py-16 text-center"
    >
      <div className="pointer-events-none absolute inset-0">
        {particles.map((particle) => (
          <motion.span
            key={particle.id}
            className="absolute h-2 w-2 rounded-full"
            style={{
              left: `${particle.x}%`,
              top: "-10%",
              backgroundColor: particle.hue,
            }}
            initial={{ y: 0, opacity: 1, rotate: 0 }}
            animate={{
              y: "110vh",
              opacity: 0,
              rotate: 360,
            }}
            transition={{
              duration: particle.duration,
              delay: particle.delay,
              ease: "easeIn",
            }}
          />
        ))}
      </div>
      <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
        <p className="font-mono text-xs uppercase tracking-[0.35em] text-muted">Mission closure</p>
        <h1 className="mt-3 text-7xl text-accent-gold">DAY COMPLETE!</h1>
        <p className="mt-4 text-lg text-txt2">
          Well done, {profile?.displayName ?? "operator"}! You sealed another orbit.
        </p>
      </motion.div>
      <div className="relative z-10 w-full rounded-2xl border border-surface2 bg-surface p-6 text-left shadow-card">
        <ul className="space-y-2 text-sm text-muted">
          <li>✓ Blocks completed</li>
          <li>⚡ Pomodoro rounds tracked in logs</li>
          <li>⏭ Skips captured with reasons</li>
          <li>⏱ Total time aggregated in Firestore</li>
        </ul>
      </div>
      <div className="relative z-10 flex w-full flex-col gap-3 md:flex-row md:justify-center">
        <Link href="/morning" className="inline-flex w-full md:w-auto">
          <Button type="button" className="w-full">
            Return to morning entry
          </Button>
        </Link>
      </div>
    </main>
  );
}
