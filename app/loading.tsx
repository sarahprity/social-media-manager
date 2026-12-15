import { AppShell, Card } from "@/src/shared/components";

export default function Loading() {
  return (
    <AppShell userName="Owner" userEmail="Loading...">
      <div className="space-y-8">
        <div>
          <div className="h-8 w-56 animate-pulse rounded-lg bg-slate-200" />
          <div className="mt-2 h-4 w-80 max-w-full animate-pulse rounded bg-slate-100" />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="p-5">
              <div className="h-4 w-24 animate-pulse rounded bg-slate-100" />
              <div className="mt-3 h-8 w-16 animate-pulse rounded bg-slate-200" />
              <div className="mt-4 h-3 w-28 animate-pulse rounded bg-slate-100" />
            </Card>
          ))}
        </div>
        <Card className="p-8">
          <div className="h-5 w-40 animate-pulse rounded bg-slate-200" />
          <div className="mt-4 h-24 animate-pulse rounded-xl bg-slate-100" />
        </Card>
      </div>
    </AppShell>
  );
}
