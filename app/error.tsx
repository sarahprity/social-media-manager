"use client";

import { Button, Card } from "@/src/shared/components";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const message = error.message?.includes("DATABASE_URL")
    ? "Database connection is not configured."
    : "The dashboard could not load its data.";

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <Card className="w-full max-w-lg p-6 text-center sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-rose-600">Something went wrong</p>
        <h1 className="mt-2 text-xl font-semibold text-slate-900">Unable to load dashboard</h1>
        <p className="mt-2 text-sm text-slate-500">{message}</p>
        <p className="mt-2 text-xs text-slate-400">Check your database configuration and try again.</p>
        <div className="mt-6 flex justify-center gap-3">
          <Button onClick={() => reset()}>Try again</Button>
          <a href="/login" className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">
            Go to sign in
          </a>
        </div>
      </Card>
    </main>
  );
}
