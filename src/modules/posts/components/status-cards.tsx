import type { ComponentType, SVGProps } from "react";
import { Card } from "@/src/shared/components";
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  ClockIcon,
  PostsIcon,
} from "@/src/shared/components/icons";
import { cn } from "@/src/shared/utils";
import type { DashboardStats } from "../server/queries";

type Tone = "brand" | "success" | "warning" | "danger";

const toneIconStyles: Record<Tone, string> = {
  brand: "bg-indigo-50 text-indigo-600",
  success: "bg-emerald-50 text-emerald-600",
  warning: "bg-amber-50 text-amber-600",
  danger: "bg-rose-50 text-rose-600",
};

export function StatusCards({ stats }: { stats: DashboardStats }) {
  const cards: Array<{
    label: string;
    value: number;
    hint: string;
    icon: ComponentType<SVGProps<SVGSVGElement>>;
    tone: Tone;
  }> = [
    {
      label: "Total posts",
      value: stats.total,
      hint: stats.drafts > 0 ? `${stats.drafts} draft${stats.drafts === 1 ? "" : "s"} in workspace` : "Across all channels",
      icon: PostsIcon,
      tone: "brand",
    },
    {
      label: "Published",
      value: stats.published,
      hint: "Live posts recorded",
      icon: CheckCircleIcon,
      tone: "success",
    },
    {
      label: "Scheduled",
      value: stats.scheduled,
      hint: "Queued for later",
      icon: ClockIcon,
      tone: "warning",
    },
    {
      label: "Failed",
      value: stats.failed,
      hint: "Needs attention",
      icon: AlertTriangleIcon,
      tone: "danger",
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <Card key={card.label} className="p-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm font-medium text-slate-500">{card.label}</p>
                <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  {card.value}
                </p>
              </div>
              <span
                className={cn(
                  "flex h-11 w-11 items-center justify-center rounded-xl",
                  toneIconStyles[card.tone],
                )}
              >
                <Icon className="h-5 w-5" />
              </span>
            </div>
            <p className="mt-4 text-xs font-medium text-slate-400">{card.hint}</p>
          </Card>
        );
      })}
    </div>
  );
}
