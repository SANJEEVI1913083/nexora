import type { Metadata } from "next";
import { Suspense } from "react";

import SetupPageClient from "./SetupPageClient";

export const metadata: Metadata = {
  title: "Setup",
};

export const dynamic = "force-dynamic";

export default function SetupPage() {
  return (
    <Suspense
      fallback={
        <main id="main-content" className="flex flex-1 items-center justify-center px-6 py-16">
          <p className="text-sm text-muted">Preparing setup…</p>
        </main>
      }
    >
      <SetupPageClient />
    </Suspense>
  );
}
