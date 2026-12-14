import { Card } from "@/src/shared/components";
import { getPlatformLabel } from "@/src/modules/social-accounts";
import { cn } from "@/src/shared/utils";
import type { DashboardActivity } from "@/src/modules/posts/server/queries";

const kindStyles: Record<
  DashboardActivity["kind"],
  { dot: string; label: string; text: string }
> = {
  published: { dot: "bg-emerald-500", label: "Published", text: "text-emerald-600" },
  scheduled: { dot: "bg-blue-500", label: "Scheduled", text: "text-blue-600" },
  queued: { dot: "bg-indigo-500", label: "Queued", text: "text-indigo-600" },
  action_required: { dot: "bg-amber-500", label: "Action required", text: "text-amber-700" },
  failed: { dot: "bg-rose-500", label: "Failed", text: "text-rose-600" },
};

function formatWhen(value: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(value);
}

export function PublishingActivity({ events }: { events: DashboardActivity[] }) {
  return (
    <Card className="flex h-full flex-col">
      <div className="border-b border-slate-100 p-5">
        <h2 className="text-base font-semibold text-slate-900">Publishing activity</h2>
        <p className="mt-1 text-sm text-slate-500">Real publishing job history.</p>
      </div>

      {events.length === 0 ? (
        <div className="flex flex-1 items-center justify-center px-5 py-12 text-center">
          <div>
            <p className="text-sm font-medium text-slate-900">No publishing activity</p>
            <p className="mt-1 text-sm text-slate-500">
              Publishing jobs will appear here when the publishing agent is used.
            </p>
          </div>
        </div>
      ) : (
        <ul className="flex-1 divide-y divide-slate-100 p-2">
          {events.map((event) => {
            const style = kindStyles[event.kind];
            return (
              <li
                key={event.id}
                className="flex items-start gap-3 rounded-lg p-3 transition-colors hover:bg-slate-50"
              >
                <span className="mt-1.5 flex h-2.5 w-2.5 shrink-0 items-center justify-center">
                  <span className={cn("h-2.5 w-2.5 rounded-full", style.dot)} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900">
                    {event.title}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    <span className={cn("font-medium", style.text)}>{style.label}</span>
                    <span className="text-slate-300"> · </span>
                    {getPlatformLabel(event.platform)}
                  </p>
                </div>
                <span className="shrink-0 text-xs text-slate-400">{formatWhen(event.timestamp)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

