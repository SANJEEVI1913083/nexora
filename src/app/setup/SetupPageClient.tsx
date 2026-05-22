"use client";

import { motion } from "framer-motion";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useEffect, useMemo, useState } from "react";

import type { Block, BlockScheduleMode, UserProfile, WeekdayIndex } from "@/types";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { TimePicker } from "@/components/ui/TimePicker";
import { Modal } from "@/components/ui/Modal";
import { useAuth } from "@/context/AuthContext";
import {
  addMinutesToTime,
  blockDurationMinutes,
  fetchBlocksConfig,
  fetchUserProfile,
  formatLocalDateKey,
  minutesBetween,
  saveBlocksConfig,
  saveUserProfile,
} from "@/lib/data";

const WEEK_DAYS: { id: WeekdayIndex; label: string }[] = [
  { id: 1, label: "Mon" },
  { id: 2, label: "Tue" },
  { id: 3, label: "Wed" },
  { id: 4, label: "Thu" },
  { id: 5, label: "Fri" },
  { id: 6, label: "Sat" },
  { id: 7, label: "Sun" },
];

function createId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `blk_${Math.random().toString(16).slice(2)}`;
}

function defaultBlock(wake: string, index: number, day: WeekdayIndex | null): Block {
  const start = index === 0 ? wake : wake;
  return {
    id: createId(),
    name: `Block ${index + 1}`,
    title: "",
    description: "",
    startTime: start,
    endTime: addMinutesToTime(start, 45),
    pomodoroTime: { studyMinutes: 25, breakMinutes: 5 },
    isBreakBlock: false,
    order: index,
    dayOfWeek: day,
  };
}

function emptyDayMap(wake: string): Record<WeekdayIndex, Block[]> {
  return {
    1: [defaultBlock(wake, 0, 1)],
    2: [defaultBlock(wake, 0, 2)],
    3: [defaultBlock(wake, 0, 3)],
    4: [defaultBlock(wake, 0, 4)],
    5: [defaultBlock(wake, 0, 5)],
    6: [defaultBlock(wake, 0, 6)],
    7: [defaultBlock(wake, 0, 7)],
  };
}

export default function SetupPageClient() {
  const router = useRouter();
  const params = useSearchParams();
  const editMode = params.get("mode") === "edit";
  const returnTo = params.get("returnTo") ?? "/";
  const { user, loading } = useAuth();
  const [step, setStep] = useState(1);
  const [hydrated, setHydrated] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [baselineCreatedAt, setBaselineCreatedAt] = useState("");

  const [displayName, setDisplayName] = useState("Operator");
  const [email, setEmail] = useState("");
  const [dob, setDob] = useState("");

  const [goalText, setGoalText] = useState("");
  const [goalStartDate, setGoalStartDate] = useState(formatLocalDateKey(new Date()));

  const [wakeTime, setWakeTime] = useState("06:00");
  const [sleepTime, setSleepTime] = useState("22:00");

  const [mode, setMode] = useState<BlockScheduleMode>("same");
  const [sameBlocks, setSameBlocks] = useState<Block[]>([defaultBlock("06:00", 0, null)]);
  const [perDayBlocks, setPerDayBlocks] = useState<Record<WeekdayIndex, Block[]>>(
    emptyDayMap("06:00")
  );

  const [commonAllOpen, setCommonAllOpen] = useState(false);
  const [commonSelectedOpen, setCommonSelectedOpen] = useState(false);
  const [commonCount, setCommonCount] = useState(3);
  const [commonDuration, setCommonDuration] = useState(45);
  const [commonTitle, setCommonTitle] = useState("");
  const [selectedDays, setSelectedDays] = useState<Record<WeekdayIndex, boolean>>({
    1: true,
    2: true,
    3: true,
    4: true,
    5: true,
    6: false,
    7: false,
  });

  useEffect(() => {
    if (!user) return;
    const uid = user.uid;
    const fallbackName = user.displayName ?? "";
    const fallbackEmail = user.email ?? "";
    let cancelled = false;
    async function load() {
      const profile = await fetchUserProfile(uid);
      const blocks = await fetchBlocksConfig(uid);
      if (cancelled) return;
      if (profile) {
        setDisplayName(profile.displayName || fallbackName || "Operator");
        setEmail(profile.email || fallbackEmail || "");
        setDob(profile.dob || "");
        setGoalText(profile.goalText || "");
        setGoalStartDate(profile.goalStartDate || formatLocalDateKey(new Date()));
        setWakeTime(profile.wakeTime || "06:00");
        setSleepTime(profile.sleepTime || "22:00");
        setBaselineCreatedAt(profile.createdAt || new Date().toISOString());
      } else {
        setDisplayName(fallbackName || fallbackEmail.split("@")[0] || "Operator");
        setEmail(fallbackEmail || "");
        setBaselineCreatedAt(new Date().toISOString());
      }
      if (blocks) {
        setMode(blocks.mode);
        const wake = profile?.wakeTime || "06:00";
        if (blocks.mode === "same") {
          setSameBlocks(
            blocks.items.length ? blocks.items : [defaultBlock(wake, 0, null)]
          );
        } else {
          const next = emptyDayMap(wake);
          WEEK_DAYS.forEach(({ id }) => {
            const forDay = blocks.items
              .filter((b) => b.dayOfWeek === id)
              .slice()
              .sort((a, b) => a.order - b.order)
              .map((block, index) => ({ ...block, order: index }));
            if (forDay.length) {
              next[id] = forDay;
            }
          });
          setPerDayBlocks(next);
        }
      }
      setHydrated(true);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const sleepGapOk = useMemo(() => minutesBetween(wakeTime, sleepTime) >= 7 * 60, [
    sleepTime,
    wakeTime,
  ]);

  function updateSameBlock(index: number, patch: Partial<Block>) {
    setSameBlocks((prev) =>
      prev.map((block, idx) => (idx === index ? { ...block, ...patch } : block))
    );
  }

  function addSameBlock() {
    setSameBlocks((prev) => {
      const last = prev[prev.length - 1];
      const nextStart = last ? last.endTime : wakeTime;
      const next: Block = {
        id: createId(),
        name: `Block ${prev.length + 1}`,
        title: "",
        description: "",
        startTime: nextStart,
        endTime: addMinutesToTime(nextStart, 45),
        pomodoroTime: { studyMinutes: 25, breakMinutes: 5 },
        isBreakBlock: false,
        order: prev.length,
        dayOfWeek: null,
      };
      return [...prev, next];
    });
  }

  function updateDayBlock(day: WeekdayIndex, index: number, patch: Partial<Block>) {
    setPerDayBlocks((prev) => ({
      ...prev,
      [day]: prev[day].map((block, idx) => (idx === index ? { ...block, ...patch } : block)),
    }));
  }

  function addDayBlock(day: WeekdayIndex) {
    setPerDayBlocks((prev) => {
      const list = prev[day];
      const last = list[list.length - 1];
      const nextStart = last ? last.endTime : wakeTime;
      const next: Block = {
        id: createId(),
        name: `Block ${list.length + 1}`,
        title: "",
        description: "",
        startTime: nextStart,
        endTime: addMinutesToTime(nextStart, 45),
        pomodoroTime: { studyMinutes: 25, breakMinutes: 5 },
        isBreakBlock: false,
        order: list.length,
        dayOfWeek: day,
      };
      return { ...prev, [day]: [...list, next] };
    });
  }

  function applyCommonBlocks(targetDays: WeekdayIndex[]) {
    const titleBase = commonTitle.trim() || "Focused block";
    targetDays.forEach((day) => {
      const blocks: Block[] = [];
      let cursor = wakeTime;
      for (let i = 0; i < commonCount; i += 1) {
        const start = cursor;
        const end = addMinutesToTime(start, commonDuration);
        blocks.push({
          id: createId(),
          name: `Block ${i + 1}`,
          title: `${titleBase} ${i + 1}`,
          description: "",
          startTime: start,
          endTime: end,
          pomodoroTime:
            commonDuration >= 30 ? { studyMinutes: 25, breakMinutes: 5 } : null,
          isBreakBlock: false,
          order: i,
          dayOfWeek: mode === "per_day" ? day : null,
        });
        cursor = end;
      }
      if (mode === "per_day") {
        setPerDayBlocks((prev) => ({ ...prev, [day]: blocks }));
      }
    });
    if (mode === "same") {
      setSameBlocks(
        Array.from({ length: commonCount }).map((_, index) => {
          const start =
            index === 0
              ? wakeTime
              : addMinutesToTime(wakeTime, commonDuration * index);
          const end = addMinutesToTime(start, commonDuration);
          return {
            id: createId(),
            name: `Block ${index + 1}`,
            title: `${titleBase} ${index + 1}`,
            description: "",
            startTime: start,
            endTime: end,
            pomodoroTime:
              commonDuration >= 30 ? { studyMinutes: 25, breakMinutes: 5 } : null,
            isBreakBlock: false,
            order: index,
            dayOfWeek: null,
          };
        })
      );
    }
  }

  function validateStep(current: number): string | null {
    if (current === 1) {
      if (!displayName.trim()) return "Display name is required.";
      if (!email.trim()) return "Email is required.";
    }
    if (current === 2) {
      if (!goalText.trim()) return "Goal narrative is required.";
      if (!goalStartDate) return "Goal start date is required.";
    }
    if (current === 3) {
      if (!sleepGapOk) return "Sleep time must be at least seven hours after wake time.";
    }
    if (current === 5) {
      const blocks =
        mode === "same" ? sameBlocks : WEEK_DAYS.flatMap((d) => perDayBlocks[d.id]);
      for (const block of blocks) {
        if (!block.title.trim()) return "Every block needs a title.";
        if (!block.startTime || !block.endTime) return "Each block requires start and end times.";
        if (minutesBetween(block.startTime, block.endTime) < 5) {
          return "Each block must be at least five minutes long.";
        }
        const duration = blockDurationMinutes(block);
        if (!block.isBreakBlock && duration >= 30 && !block.pomodoroTime) {
          return "Blocks longer than thirty minutes require Pomodoro timing.";
        }
      }
    }
    return null;
  }

  function goNext() {
    const err = validateStep(step);
    if (err) {
      setErrorBanner(err);
      return;
    }
    setErrorBanner(null);
    setStep((prev) => Math.min(5, prev + 1));
  }

  function goBack() {
    setErrorBanner(null);
    setStep((prev) => Math.max(1, prev - 1));
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    if (!user) return;
    const err = validateStep(5);
    if (err) {
      setErrorBanner(err);
      return;
    }
    const profile: UserProfile = {
      displayName: displayName.trim(),
      email: email.trim(),
      dob,
      deviceId:
        typeof window !== "undefined"
          ? window.localStorage.getItem("nexora_device_id") || ""
          : "",
      setupComplete: true,
      createdAt: baselineCreatedAt || new Date().toISOString(),
      goalText: goalText.trim(),
      goalStartDate,
      wakeTime,
      sleepTime,
    };
    const items =
      mode === "same"
        ? sameBlocks.map((block, index) => ({ ...block, order: index, dayOfWeek: null }))
        : WEEK_DAYS.flatMap((day) =>
            perDayBlocks[day.id].map((block, index) => ({
              ...block,
              order: index,
              dayOfWeek: day.id,
            }))
          );
    await saveUserProfile(user.uid, profile);
    await saveBlocksConfig(user.uid, { mode, items });
    // NEXORA-FIX: BUG-3 — edit mode returns directly without morning/mismatch flow
    if (editMode) {
      router.replace(returnTo);
    } else {
      router.replace("/morning");
    }
  }

  if (loading || !user) {
    return (
      <main id="main-content" className="flex flex-1 items-center justify-center px-6">
        <p className="text-sm text-muted">Authenticating…</p>
      </main>
    );
  }

  if (!hydrated) {
    return (
      <main id="main-content" className="flex flex-1 items-center justify-center px-6">
        <p className="text-sm text-muted">Loading your configuration…</p>
      </main>
    );
  }

  return (
    <main id="main-content" className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-10">
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
        <p className="font-mono text-xs uppercase tracking-[0.35em] text-muted">
          {editMode ? "Edit mode" : "Onboarding"}
        </p>
        <h1 className="mt-2 text-4xl text-accent-orange">Build your operating rhythm</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Step {step} of 5 — complete each stage before advancing. NEXORA enforces disciplined
          inputs so your AI coach receives trustworthy context.
        </p>
      </motion.div>

      {errorBanner ? (
        <div className="rounded-xl border border-accent-red/40 bg-accent-red/10 px-4 py-3 text-sm text-accent-red">
          {errorBanner}
        </div>
      ) : null}

      <form className="flex flex-col gap-8" onSubmit={(event) => void handleSave(event)}>
        {step === 1 ? (
          <section className="grid gap-4 rounded-2xl border border-surface2 bg-surface p-6 shadow-card">
            <Input
              label="Display name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
            />
            <Input
              label="Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <Input label="Date of birth (optional)" type="date" value={dob} onChange={(e) => setDob(e.target.value)} />
          </section>
        ) : null}

        {step === 2 ? (
          <section className="grid gap-4 rounded-2xl border border-surface2 bg-surface p-6 shadow-card">
            <label
              className="flex flex-col gap-2 text-xs font-semibold uppercase tracking-wide text-muted"
              htmlFor="goalText"
            >
              Goal narrative
              <textarea
                id="goalText"
                required
                value={goalText}
                onChange={(event) => setGoalText(event.target.value)}
                rows={6}
                className="rounded-xl border border-surface2 bg-surface2/40 px-3 py-3 text-sm text-txt focus:border-accent-cyan focus:outline-none focus:ring-2 focus:ring-accent-cyan/40"
                placeholder="Describe the future you are building with obsessive specificity."
              />
            </label>
            <Input
              label="Goal start date"
              type="date"
              value={goalStartDate}
              onChange={(e) => setGoalStartDate(e.target.value)}
              required
            />
          </section>
        ) : null}

        {step === 3 ? (
          <section className="grid gap-4 rounded-2xl border border-surface2 bg-surface p-6 shadow-card md:grid-cols-2">
            <TimePicker label="Planned wake time" value={wakeTime} onChange={(e) => setWakeTime(e.target.value)} required />
            <TimePicker label="Planned sleep time" value={sleepTime} onChange={(e) => setSleepTime(e.target.value)} required />
            {!sleepGapOk ? (
              <p className="text-sm text-accent-yellow md:col-span-2">
                Your sleep window must provide at least seven hours of recovery.
              </p>
            ) : null}
          </section>
        ) : null}

        {step === 4 ? (
          <section className="grid gap-4 rounded-2xl border border-surface2 bg-surface p-6 shadow-card md:grid-cols-2">
            <button
              type="button"
              onClick={() => setMode("same")}
              className={[
                "rounded-2xl border px-4 py-6 text-left transition",
                mode === "same"
                  ? "border-accent-orange bg-accent-orange/10 text-accent-orange"
                  : "border-surface2 hover:border-accent-orange/50",
              ].join(" ")}
            >
              <h3 className="text-2xl">Mode A</h3>
              <p className="mt-2 text-sm text-muted">Same blocks every single day.</p>
            </button>
            <button
              type="button"
              onClick={() => setMode("per_day")}
              className={[
                "rounded-2xl border px-4 py-6 text-left transition",
                mode === "per_day"
                  ? "border-accent-orange bg-accent-orange/10 text-accent-orange"
                  : "border-surface2 hover:border-accent-orange/50",
              ].join(" ")}
            >
              <h3 className="text-2xl">Mode B</h3>
              <p className="mt-2 text-sm text-muted">Different blocks for each weekday column.</p>
            </button>
          </section>
        ) : null}

        {step === 5 && mode === "same" ? (
          <section className="flex flex-col gap-4 rounded-2xl border border-surface2 bg-surface p-6 shadow-card">
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="secondary" onClick={() => setCommonAllOpen(true)}>
                Add common blocks (all days)
              </Button>
            </div>
            <div className="flex flex-col gap-4">
              {sameBlocks.map((block, index) => (
                <div key={block.id} className="rounded-xl border border-surface2 bg-surface2/30 p-4">
                  <p className="font-mono text-xs uppercase tracking-[0.3em] text-muted">{block.name}</p>
                  <div className="mt-3 grid gap-3 md:grid-cols-2">
                    <Input
                      label="Title"
                      value={block.title}
                      maxLength={50}
                      required
                      onChange={(e) => updateSameBlock(index, { title: e.target.value })}
                    />
                    <Input
                      label="Description"
                      value={block.description}
                      maxLength={100}
                      onChange={(e) => updateSameBlock(index, { description: e.target.value })}
                    />
                    <TimePicker label="Start" value={block.startTime} onChange={(e) => updateSameBlock(index, { startTime: e.target.value })} required />
                    <TimePicker label="End" value={block.endTime} onChange={(e) => updateSameBlock(index, { endTime: e.target.value })} required />
                  </div>
                  <label className="mt-3 flex items-center gap-2 text-sm text-muted">
                    <input
                      type="checkbox"
                      checked={block.isBreakBlock}
                      onChange={(event) =>
                        updateSameBlock(index, {
                          isBreakBlock: event.target.checked,
                          pomodoroTime: event.target.checked ? null : block.pomodoroTime,
                        })
                      }
                      className="h-4 w-4 accent-accent-orange"
                    />
                    Break label (disables Pomodoro)
                  </label>
                  {!block.isBreakBlock && blockDurationMinutes(block) >= 30 ? (
                    <div className="mt-3 grid gap-3 md:grid-cols-2">
                      <Input
                        label="Pomodoro study minutes"
                        type="number"
                        min={15}
                        value={block.pomodoroTime?.studyMinutes ?? 25}
                        onChange={(event) =>
                          updateSameBlock(index, {
                            pomodoroTime: {
                              studyMinutes: Number.parseInt(event.target.value, 10),
                              breakMinutes: block.pomodoroTime?.breakMinutes ?? 5,
                            },
                          })
                        }
                      />
                      <Input
                        label="Pomodoro break minutes"
                        type="number"
                        min={3}
                        value={block.pomodoroTime?.breakMinutes ?? 5}
                        onChange={(event) =>
                          updateSameBlock(index, {
                            pomodoroTime: {
                              studyMinutes: block.pomodoroTime?.studyMinutes ?? 25,
                              breakMinutes: Number.parseInt(event.target.value, 10),
                            },
                          })
                        }
                      />
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
            <Button type="button" variant="ghost" onClick={addSameBlock}>
              Add more blocks
            </Button>
          </section>
        ) : null}

        {step === 5 && mode === "per_day" ? (
          <section className="flex flex-col gap-4 rounded-2xl border border-surface2 bg-surface p-6 shadow-card">
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="secondary" onClick={() => setCommonAllOpen(true)}>
                Add common blocks for all days
              </Button>
              <Button type="button" variant="secondary" onClick={() => setCommonSelectedOpen(true)}>
                Add common blocks for selected days
              </Button>
            </div>
            <div className="flex gap-4 overflow-x-auto pb-2">
              {WEEK_DAYS.map((day) => (
                <div key={day.id} className="min-w-[240px] flex-1 rounded-xl border border-surface2 bg-surface2/30 p-3">
                  <p className="text-center text-sm font-semibold text-accent-cyan">{day.label}</p>
                  <div className="mt-3 flex flex-col gap-3">
                    {perDayBlocks[day.id].map((block, index) => (
                      <div key={block.id} className="rounded-lg border border-surface2/80 bg-surface/60 p-3">
                        <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted">{block.name}</p>
                        <Input label="Title" value={block.title} maxLength={50} required onChange={(e) => updateDayBlock(day.id, index, { title: e.target.value })} />
                        <Input label="Description" value={block.description} maxLength={100} onChange={(e) => updateDayBlock(day.id, index, { description: e.target.value })} />
                        <TimePicker label="Start" value={block.startTime} onChange={(e) => updateDayBlock(day.id, index, { startTime: e.target.value })} />
                        <TimePicker label="End" value={block.endTime} onChange={(e) => updateDayBlock(day.id, index, { endTime: e.target.value })} />
                        <label className="flex items-center gap-2 text-xs text-muted">
                          <input
                            type="checkbox"
                            checked={block.isBreakBlock}
                            onChange={(event) =>
                              updateDayBlock(day.id, index, {
                                isBreakBlock: event.target.checked,
                                pomodoroTime: event.target.checked ? null : block.pomodoroTime,
                              })
                            }
                            className="h-4 w-4 accent-accent-orange"
                          />
                          Break label
                        </label>
                        {!block.isBreakBlock && blockDurationMinutes(block) >= 30 ? (
                          <div className="mt-2 grid gap-2">
                            <Input
                              label="Study min"
                              type="number"
                              min={15}
                              value={block.pomodoroTime?.studyMinutes ?? 25}
                              onChange={(event) =>
                                updateDayBlock(day.id, index, {
                                  pomodoroTime: {
                                    studyMinutes: Number.parseInt(event.target.value, 10),
                                    breakMinutes: block.pomodoroTime?.breakMinutes ?? 5,
                                  },
                                })
                              }
                            />
                            <Input
                              label="Break min"
                              type="number"
                              min={3}
                              value={block.pomodoroTime?.breakMinutes ?? 5}
                              onChange={(event) =>
                                updateDayBlock(day.id, index, {
                                  pomodoroTime: {
                                    studyMinutes: block.pomodoroTime?.studyMinutes ?? 25,
                                    breakMinutes: Number.parseInt(event.target.value, 10),
                                  },
                                })
                              }
                            />
                          </div>
                        ) : null}
                      </div>
                    ))}
                    <Button type="button" variant="ghost" onClick={() => addDayBlock(day.id)}>
                      Add {day.label} block
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button type="button" variant="ghost" onClick={goBack} disabled={step === 1}>
            Back
          </Button>
          {step < 5 ? (
            <Button type="button" onClick={goNext}>
              Continue
            </Button>
          ) : (
            <Button type="submit">{editMode ? "Save & return" : "Save and enter NEXORA"}</Button>
          )}
        </div>
      </form>

      <Modal
        open={commonAllOpen}
        title="Common blocks for all days"
        onClose={() => setCommonAllOpen(false)}
        footer={
          <Button
            type="button"
            onClick={() => {
              applyCommonBlocks(WEEK_DAYS.map((d) => d.id));
              setCommonAllOpen(false);
            }}
          >
            Generate
          </Button>
        }
      >
        <div className="grid gap-3">
          <Input label="Number of blocks" type="number" min={1} value={commonCount} onChange={(e) => setCommonCount(Number.parseInt(e.target.value, 10))} />
          <Input label="Duration (minutes)" type="number" min={5} value={commonDuration} onChange={(e) => setCommonDuration(Number.parseInt(e.target.value, 10))} />
          <Input label="Optional shared title" value={commonTitle} onChange={(e) => setCommonTitle(e.target.value)} />
        </div>
      </Modal>

      <Modal
        open={commonSelectedOpen}
        title="Common blocks for selected days"
        onClose={() => setCommonSelectedOpen(false)}
        footer={
          <Button
            type="button"
            onClick={() => {
              const days = WEEK_DAYS.map((d) => d.id).filter((id) => selectedDays[id]);
              if (!days.length) {
                setErrorBanner("Select at least one day.");
                return;
              }
              applyCommonBlocks(days);
              setCommonSelectedOpen(false);
            }}
          >
            Generate
          </Button>
        }
      >
        <div className="grid gap-3">
          <Input label="Number of blocks" type="number" min={1} value={commonCount} onChange={(e) => setCommonCount(Number.parseInt(e.target.value, 10))} />
          <Input label="Duration (minutes)" type="number" min={5} value={commonDuration} onChange={(e) => setCommonDuration(Number.parseInt(e.target.value, 10))} />
          <Input label="Optional shared title" value={commonTitle} onChange={(e) => setCommonTitle(e.target.value)} />
          <div className="grid grid-cols-2 gap-2 text-sm text-muted">
            {WEEK_DAYS.map((day) => (
              <label key={day.id} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={selectedDays[day.id]}
                  onChange={(event) =>
                    setSelectedDays((prev) => ({ ...prev, [day.id]: event.target.checked }))
                  }
                  className="h-4 w-4 accent-accent-orange"
                />
                {day.label}
              </label>
            ))}
          </div>
        </div>
      </Modal>
    </main>
  );
}
