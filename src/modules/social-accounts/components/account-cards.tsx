import type { ComponentType, SVGProps } from "react";
import { Badge, Card } from "@/src/shared/components";
import {
  AccountsIcon,
  FacebookIcon,
  TikTokIcon,
  XIcon,
} from "@/src/shared/components/icons";
import { cn, formatCompactNumber } from "@/src/shared/utils";
import { getPlatformLabel } from "../platforms";
import type { Platform } from "../types";
import type { DashboardAccount } from "@/src/modules/posts/server/queries";

const platformIcons: Partial<
  Record<Platform, ComponentType<SVGProps<SVGSVGElement>>>
> = {
  facebook: FacebookIcon,
  x: XIcon,
  tiktok: TikTokIcon,
};

const platformStyles: Partial<Record<Platform, string>> = {
  facebook: "bg-blue-50 text-blue-600",
  x: "bg-slate-100 text-slate-900",
  tiktok: "bg-slate-900 text-white",
};

const fallbackIconStyle = "bg-slate-100 text-slate-600";

export function AccountsSection({ accounts }: { accounts: DashboardAccount[] }) {
  return (
    <section>
      <div className="mb-4 flex items-end justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">
            Connected accounts
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Channels connected to this workspace.
          </p>
        </div>
        <span className="text-sm font-medium text-slate-400">Read only</span>
      </div>

      {accounts.length === 0 ? (
        <Card className="p-8 text-center">
          <p className="text-sm font-medium text-slate-900">No connected accounts</p>
          <p className="mt-1 text-sm text-slate-500">
            Connect a social account to prepare platform-specific publishing later. No third-party API integration is enabled.
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {accounts.map((account) => {
            const Icon = platformIcons[account.platform] ?? AccountsIcon;
            const iconStyle = platformStyles[account.platform] ?? fallbackIconStyle;
            const connected = account.status === "connected";

            return (
              <Card key={account.id} className="p-5">
                <div className="flex items-center gap-3">
                  <span
                    className={cn(
                      "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl",
                      iconStyle,
                    )}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {account.displayName}
                    </p>
                    <p className="truncate text-xs text-slate-500">{account.handle}</p>
                  </div>
                  <Badge
                    tone={connected ? "success" : "danger"}
                    className="ml-auto shrink-0"
                  >
                    {connected ? "Connected" : "Reconnect"}
                  </Badge>
                </div>

                <div className="mt-4 flex items-end justify-between border-t border-slate-100 pt-4">
                  <div>
                    <p className="text-xl font-semibold tracking-tight text-slate-900">
                      {formatCompactNumber(account.followers)}
                    </p>
                    <p className="text-xs text-slate-500">followers</p>
                  </div>
                  <span className="text-xs font-medium text-slate-400">
                    {getPlatformLabel(account.platform)}
                  </span>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}
