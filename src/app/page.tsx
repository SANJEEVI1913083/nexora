"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { useAuth } from "@/context/AuthContext";

export default function Home() {
  const router = useRouter();
  const { user, loading, profile, pendingHistory } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (!profile || !profile.setupComplete) {
      router.replace("/setup");
      return;
    }
    if (pendingHistory) {
      router.replace("/history");
      return;
    }
    router.replace("/morning");
  }, [loading, pendingHistory, profile, router, user]);

  return (
    <main
      id="main-content"
      className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center"
    >
      <p className="font-mono text-xs uppercase tracking-[0.35em] text-muted">
        Initialising NEXORA
      </p>
      <h1 className="text-4xl text-accent-orange">NEXORA</h1>
      <p className="max-w-md text-sm text-muted">
        Calibrating your behavioral operating system. Hold steady.
      </p>
    </main>
  );
}
