"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";

export type BreakAnimationStage = 1 | 2 | 3 | 4 | 5;

export interface PomodoroBreakAnimationProps {
  /** Current break minute (1–5) mapped from elapsed break time. */
  stage: BreakAnimationStage;
  /** When false, animations pause. */
  active: boolean;
}

export function PomodoroBreakAnimation({ stage, active }: PomodoroBreakAnimationProps) {
  const [breathPhase, setBreathPhase] = useState(0);

  useEffect(() => {
    if (!active || stage !== 1) return;
    const id = window.setInterval(() => {
      setBreathPhase((p) => (p + 1) % 3);
    }, 4000);
    return () => window.clearInterval(id);
  }, [active, stage]);

  const breathLabel = useMemo(() => {
    if (breathPhase === 0) return "Breathe In (4s)…";
    if (breathPhase === 1) return "Hold (4s)…";
    return "Breathe Out (4s)…";
  }, [breathPhase]);

  return (
    <div className="flex min-h-[200px] flex-col items-center justify-center gap-4 rounded-2xl border border-accent-purple/40 bg-accent-purple/10 px-4 py-6">
      <AnimatePresence mode="wait">
        {stage === 1 ? (
          <motion.div
            key="breathe"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-col items-center gap-4"
          >
            <motion.div
              animate={
                active
                  ? {
                      scale: [1, 1.18, 1],
                    }
                  : { scale: 1 }
              }
              transition={{ duration: 4, repeat: active ? Infinity : 0, ease: "easeInOut" }}
              className="h-28 w-28 rounded-full border-2 border-accent-purple/80 bg-accent-purple/20 shadow-glow-purple"
            />
            <p className="text-center text-sm font-semibold text-txt2">{breathLabel}</p>
          </motion.div>
        ) : null}
        {stage === 2 ? (
          <motion.div
            key="walk"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex flex-col items-center gap-3 text-accent-green"
          >
            <svg width="120" height="120" viewBox="0 0 120 120" aria-hidden className="text-accent-green">
              <motion.g
                animate={active ? { y: [0, -6, 0] } : {}}
                transition={{ duration: 0.45, repeat: active ? Infinity : 0, ease: "easeInOut" }}
              >
                <circle cx="60" cy="22" r="10" fill="currentColor" />
                <line x1="60" y1="32" x2="60" y2="70" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
                <line x1="60" y1="45" x2="40" y2="62" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
                <line x1="60" y1="45" x2="80" y2="62" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
                <motion.line
                  x1="60"
                  y1="70"
                  x2="48"
                  y2="98"
                  stroke="currentColor"
                  strokeWidth="4"
                  strokeLinecap="round"
                  animate={active ? { x2: [48, 55, 48], y2: [98, 96, 98] } : {}}
                  transition={{ duration: 0.45, repeat: active ? Infinity : 0, ease: "easeInOut" }}
                />
                <motion.line
                  x1="60"
                  y1="70"
                  x2="72"
                  y2="98"
                  stroke="currentColor"
                  strokeWidth="4"
                  strokeLinecap="round"
                  animate={active ? { x2: [72, 65, 72], y2: [98, 96, 98] } : {}}
                  transition={{ duration: 0.45, repeat: active ? Infinity : 0, ease: "easeInOut", delay: 0.22 }}
                />
              </motion.g>
            </svg>
            <p className="text-center text-sm font-semibold text-txt2">
              Take a short walk. Move your body.
            </p>
          </motion.div>
        ) : null}
        {stage === 3 ? (
          <motion.div
            key="water"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-col items-center gap-3"
          >
            <div className="relative h-32 w-20 overflow-hidden rounded-b-2xl border-2 border-accent-cyan/70 bg-surface2/60">
              <motion.div
                className="absolute bottom-0 left-0 right-0 bg-accent-cyan/70"
                initial={{ height: "0%" }}
                animate={{ height: active ? "85%" : "40%" }}
                transition={{ duration: 4, ease: "easeInOut", repeat: active ? Infinity : 0, repeatType: "reverse" }}
              />
            </div>
            <p className="text-center text-sm font-semibold text-txt2">Drink some water.</p>
          </motion.div>
        ) : null}
        {stage === 4 ? (
          <motion.div
            key="rest"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-col items-center gap-3 text-muted"
          >
            <motion.svg
              width="100"
              height="100"
              viewBox="0 0 100 100"
              aria-hidden
              animate={active ? { scale: [1, 1.05, 1] } : {}}
              transition={{ duration: 2.4, repeat: active ? Infinity : 0 }}
            >
              <rect x="38" y="20" width="24" height="44" rx="6" fill="currentColor" opacity="0.35" />
              <rect x="42" y="26" width="16" height="30" rx="4" fill="currentColor" opacity="0.55" />
              <circle cx="50" cy="78" r="6" fill="currentColor" opacity="0.45" />
            </motion.svg>
            <p className="text-center text-sm font-semibold text-txt2">Take a quick break.</p>
          </motion.div>
        ) : null}
        {stage === 5 ? (
          <motion.div
            key="stars"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-col items-center gap-3 text-accent-gold"
          >
            <div className="relative h-24 w-32">
              {[0, 1, 2].map((i) => (
                <motion.span
                  key={i}
                  className="absolute text-lg"
                  style={{ left: `${20 + i * 22}%`, top: `${10 + (i % 2) * 18}px` }}
                  animate={active ? { opacity: [0.3, 1, 0.3], y: [0, -4, 0] } : {}}
                  transition={{
                    duration: 2.8,
                    repeat: active ? Infinity : 0,
                    delay: i * 0.3,
                    ease: "easeInOut",
                  }}
                  aria-hidden
                >
                  ✦
                </motion.span>
              ))}
            </div>
            <p className="text-center text-sm font-semibold text-txt2">Almost back to focus…</p>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
