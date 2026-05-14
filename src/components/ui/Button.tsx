"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-accent-orange text-bg shadow-glow hover:shadow-card-hover focus-visible:ring-2 focus-visible:ring-accent-cyan",
  secondary:
    "bg-surface3 text-txt border border-surface2 hover:border-accent-orange/60 focus-visible:ring-2 focus-visible:ring-accent-cyan",
  ghost:
    "bg-transparent text-txt2 hover:text-txt hover:bg-surface2/80 focus-visible:ring-2 focus-visible:ring-accent-cyan",
  danger:
    "bg-accent-red/90 text-bg hover:bg-accent-red focus-visible:ring-2 focus-visible:ring-accent-yellow",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

export function Button({
  variant = "primary",
  loading = false,
  leftIcon,
  rightIcon,
  className = "",
  children,
  disabled,
  type = "button",
  ...rest
}: ButtonProps) {
  const isDisabled = Boolean(disabled || loading);
  return (
    <button
      type={type}
      className={[
        "inline-flex min-h-touch min-w-touch items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold tracking-wide transition-transform transition-colors",
        "disabled:cursor-not-allowed disabled:opacity-50",
        !isDisabled ? "enabled:hover:scale-[1.04] enabled:hover:-translate-y-px enabled:active:scale-[0.98]" : "",
        variantClasses[variant],
        className,
      ].join(" ")}
      disabled={isDisabled}
      {...rest}
    >
      {loading ? (
        <span className="font-mono text-xs uppercase tracking-[0.2em] text-current">
          Loading
        </span>
      ) : (
        <>
          {leftIcon ? <span className="flex items-center">{leftIcon}</span> : null}
          <span>{children}</span>
          {rightIcon ? <span className="flex items-center">{rightIcon}</span> : null}
        </>
      )}
    </button>
  );
}
