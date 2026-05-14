"use client";

import { forwardRef, type InputHTMLAttributes } from "react";

export interface TimePickerProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  label: string;
  hint?: string;
  error?: string;
}

export const TimePicker = forwardRef<HTMLInputElement, TimePickerProps>(
  function TimePicker({ label, hint, error, id, className = "", ...rest }, ref) {
    const inputId = id ?? rest.name ?? label.replace(/\s+/g, "-").toLowerCase();
    return (
      <div className="flex w-full flex-col gap-1.5">
        <label
          htmlFor={inputId}
          className="text-xs font-semibold uppercase tracking-wide text-muted"
        >
          {label}
        </label>
        <input
          ref={ref}
          id={inputId}
          type="time"
          className={[
            "w-full rounded-xl border border-surface2 bg-surface px-3 py-2.5 font-mono text-sm text-txt shadow-inner shadow-black/30 outline-none transition",
            "focus:border-accent-cyan focus:ring-2 focus:ring-accent-cyan/40",
            error ? "border-accent-red focus:border-accent-red focus:ring-accent-red/40" : "",
            className,
          ].join(" ")}
          {...rest}
        />
        {hint && !error ? <p className="text-xs text-muted">{hint}</p> : null}
        {error ? <p className="text-xs text-accent-red">{error}</p> : null}
      </div>
    );
  }
);
