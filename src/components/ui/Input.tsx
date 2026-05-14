"use client";

import { forwardRef, type InputHTMLAttributes, type ReactNode } from "react";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string;
  adornment?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, hint, error, id, adornment, className = "", ...rest },
  ref
) {
  const inputId = id ?? rest.name ?? label.replace(/\s+/g, "-").toLowerCase();
  return (
    <div className="flex w-full flex-col gap-1.5">
      <label
        htmlFor={inputId}
        className="text-xs font-semibold uppercase tracking-wide text-muted"
      >
        {label}
      </label>
      <div className="relative flex items-center">
        <input
          ref={ref}
          id={inputId}
          className={[
            "w-full rounded-xl border border-surface2 bg-surface px-3 py-2.5 text-sm text-txt shadow-inner shadow-black/30 outline-none transition",
            "placeholder:text-muted focus:border-accent-cyan focus:ring-2 focus:ring-accent-cyan/40",
            adornment ? "pr-12" : "",
            error ? "border-accent-red focus:border-accent-red focus:ring-accent-red/40" : "",
            className,
          ].join(" ")}
          {...rest}
        />
        {adornment ? (
          <div className="pointer-events-none absolute right-3 flex items-center text-muted">
            {adornment}
          </div>
        ) : null}
      </div>
      {hint && !error ? <p className="text-xs text-muted">{hint}</p> : null}
      {error ? <p className="text-xs text-accent-red">{error}</p> : null}
    </div>
  );
});
