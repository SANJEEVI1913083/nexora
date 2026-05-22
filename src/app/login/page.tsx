"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FirebaseError } from "firebase/app";
import { FormEvent, useEffect, useState } from "react";

import { Button } from "@/components/ui/Button";
import { getAuthErrorMessage } from "@/lib/authErrors";
import { Input } from "@/components/ui/Input";
import { persistProfileDevice, useAuth } from "@/context/AuthContext";
import {
  fetchUserProfile,
  hasPendingHistoryIssues,
  saveUserProfile,
} from "@/lib/data";

export default function LoginPage() {
  const router = useRouter();
  const { user, loading, signInWithGoogle, signInWithEmail, signUpWithEmail, sendPasswordReset } =
    useAuth();
  const [mode, setMode] = useState<"signin" | "signup" | "reset">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [messageIsError, setMessageIsError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [routing, setRouting] = useState(false);

  useEffect(() => {
    if (loading || !user) return;
    const uid = user.uid;
    let cancelled = false;
    async function routeAfterAuth() {
      setRouting(true);
      const latest = await fetchUserProfile(uid);
      if (cancelled) return;
      if (!latest) {
        router.replace("/setup");
        return;
      }
      if (!latest.deviceId) {
        const merged = await persistProfileDevice(uid, latest);
        await saveUserProfile(uid, merged);
      }
      if (!latest.setupComplete) {
        router.replace("/setup");
        return;
      }
      if (latest.goalStartDate) {
        const pending = await hasPendingHistoryIssues(uid, latest.goalStartDate);
        if (pending) {
          router.replace("/history");
          return;
        }
      }
      router.replace("/morning");
    }
    void routeAfterAuth();
    return () => {
      cancelled = true;
    };
  }, [loading, router, user]);

  function setAuthError(error: unknown): void {
    if (error instanceof FirebaseError) {
      setMessage(getAuthErrorMessage(error.code));
    } else {
      setMessage("Something went wrong. Please try again.");
    }
    setMessageIsError(true);
  }

  async function handleGoogle() {
    setBusy(true);
    setMessage(null);
    setMessageIsError(false);
    try {
      await signInWithGoogle();
    } catch (error) {
      setAuthError(error);
    } finally {
      setBusy(false);
    }
  }

  async function handleEmail(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    setMessageIsError(false);
    try {
      if (mode === "signup") {
        await signUpWithEmail(email, password);
      } else if (mode === "signin") {
        await signInWithEmail(email, password);
      } else {
        await sendPasswordReset(email);
        setMessage("Password reset email sent.");
        setMessageIsError(false);
      }
    } catch (error) {
      setAuthError(error);
    } finally {
      setBusy(false);
    }
  }

  if (!loading && user) {
    return (
      <main
        id="main-content"
        className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center"
      >
        <p className="font-mono text-xs uppercase tracking-[0.35em] text-muted">
          {routing ? "Syncing profile" : "Restoring session"}
        </p>
        <p className="text-sm text-muted">Hang tight while we route you.</p>
      </main>
    );
  }

  return (
    <main
      id="main-content"
      className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-8 px-6 py-16"
    >
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: "easeOut" }}
        className="flex flex-col gap-6 rounded-3xl border border-surface2 bg-surface/80 p-8 shadow-card backdrop-blur"
      >
        <div className="text-center">
          <h1 className="text-6xl text-accent-orange">NEXORA</h1>
          <p className="mt-2 text-sm uppercase tracking-[0.35em] text-muted">
            Your AI Behavioral Operating System
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          loading={busy}
          onClick={() => void handleGoogle()}
          className="w-full"
        >
          Continue with Google
        </Button>
        <div className="relative text-center text-xs uppercase tracking-[0.3em] text-muted">
          <span className="relative z-10 bg-surface px-3">or email</span>
          <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-surface2" />
        </div>
        <form className="flex flex-col gap-4" onSubmit={(event) => void handleEmail(event)}>
          <Input
            label="Email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
          {mode !== "reset" ? (
            <Input
              label="Password"
              type="password"
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          ) : null}
          {message ? (
            <motion.div
              role="alert"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              className={[
                "flex items-start justify-between gap-3 rounded-xl px-4 py-3 text-sm",
                messageIsError ? "bg-accent-red text-bg" : "bg-accent-green/20 text-accent-green",
              ].join(" ")}
            >
              <span>{message}</span>
              <button
                type="button"
                className="shrink-0 font-semibold underline-offset-2 hover:underline"
                onClick={() => {
                  setMessage(null);
                  setMessageIsError(false);
                }}
                aria-label="Dismiss message"
              >
                Dismiss
              </button>
            </motion.div>
          ) : null}
          <Button type="submit" className="w-full" loading={busy}>
            {mode === "signup"
              ? "Create secure account"
              : mode === "reset"
                ? "Send reset link"
                : "Sign in with email"}
          </Button>
        </form>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <button
            type="button"
            className="underline-offset-4 hover:text-accent-orange hover:underline"
            onClick={() => setMode(mode === "signup" ? "signin" : "signup")}
          >
            {mode === "signup" ? "Already registered?" : "Need an account?"}
          </button>
          <button
            type="button"
            className="underline-offset-4 hover:text-accent-orange hover:underline"
            onClick={() => setMode(mode === "reset" ? "signin" : "reset")}
          >
            {mode === "reset" ? "Back to sign in" : "Forgot password?"}
          </button>
        </div>
        <p className="text-center text-xs text-muted">
          Protected discipline stack. By continuing you agree to operate with intent.
        </p>
        <p className="text-center text-xs text-muted">
          Need offline access?{" "}
          <Link className="text-accent-cyan underline-offset-4 hover:underline" href="/setup">
            Continue setup
          </Link>
        </p>
      </motion.div>
    </main>
  );
}
