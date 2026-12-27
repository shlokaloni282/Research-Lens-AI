import { Suspense } from "react";
import { DashboardClient } from "@/components/DashboardClient";

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-paper font-mono text-xs uppercase tracking-[0.14em] text-ink-soft">
          Initializing Research Lab...
        </div>
      }
    >
      <DashboardClient />
    </Suspense>
  );
}
