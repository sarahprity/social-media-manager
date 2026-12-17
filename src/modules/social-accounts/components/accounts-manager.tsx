"use client";

import { useActionState } from "react";
import { Badge, Button, Card } from "@/src/shared/components";
import { getPlatformLabel } from "@/src/modules/social-accounts/platforms";
import { PLATFORM_CONFIGS } from "@/src/modules/social-accounts/platform-config";
import type { AccountConnectionRecord } from "@/src/modules/social-accounts/types";
import { disconnectAction, startConnectAction, verifyConnectionAction, type AccountActionState } from "@/src/modules/social-accounts/server/actions";

const initial: AccountActionState = { ok: false, message: "" };

function StatusBadge({ state }: { state: AccountConnectionRecord["state"] }) {
  if (state === "connected") return <Badge tone="success">Connected</Badge>;
  if (state === "needs_reconnect") return <Badge tone="warning">Needs reconnect</Badge>;
  if (state === "verification_unsupported") return <Badge tone="neutral">Verification limited</Badge>;
  return <Badge tone="neutral">Not connected</Badge>;
}

function AccountRow({ account, selected }: { account: AccountConnectionRecord; selected: boolean }) {
  const [connectState, connectFormAction, connectPending] = useActionState(startConnectAction, initial);
  const [verifyState, verifyFormAction, verifyPending] = useActionState(verifyConnectionAction, initial);
  const [disconnectState, disconnectFormAction, disconnectPending] = useActionState(disconnectAction, initial);
  const config = PLATFORM_CONFIGS[account.platform];
  const messages = [connectState, verifyState, disconnectState].filter((s) => s.message && (s.platform === account.platform || !s.platform));

  return (
    <Card className={`p-5 ${selected ? "border-indigo-300 ring-2 ring-indigo-100" : ""}`} id={account.accountId ? `account-${account.accountId}` : undefined}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-slate-900">{getPlatformLabel(account.platform)}</h2>
            <StatusBadge state={account.state} />
            {config.verification === "limited" ? <Badge tone="warning">Limited detection</Badge> : null}
          </div>
          <p className="mt-1 text-sm text-slate-600">
            {account.displayName ? <span className="font-medium text-slate-800">{account.displayName}</span> : "No verified account"}
            {account.handle ? <span className="text-slate-400"> · {account.handle}</span> : null}
          </p>
          <p className="mt-2 text-xs text-slate-500">{config.notes}</p>
          <p className="mt-1 text-xs text-slate-400">Profile: <span className="font-mono">{account.profilePath}</span></p>
          {account.lastVerifiedAt ? <p className="mt-1 text-xs text-slate-400">Last checked: {new Date(account.lastVerifiedAt).toLocaleString()}</p> : null}
        </div>

        <div className="flex shrink-0 flex-wrap gap-2">
          <form action={connectFormAction}>
            <input type="hidden" name="platform" value={account.platform} />
            <Button type="submit" variant="secondary" disabled={connectPending}>
              {connectPending ? "Starting..." : account.state === "connected" ? "Reconnect" : "Connect"}
            </Button>
          </form>
          <form action={verifyFormAction}>
            <input type="hidden" name="platform" value={account.platform} />
            <Button type="submit" disabled={verifyPending}>
              {verifyPending ? "Verifying..." : "Verify connection"}
            </Button>
          </form>
          <form action={disconnectFormAction}>
            <input type="hidden" name="platform" value={account.platform} />
            <Button type="submit" variant="ghost" disabled={disconnectPending || account.state === "not_connected"}>
              {disconnectPending ? "Disconnecting..." : "Disconnect"}
            </Button>
          </form>
        </div>

        {messages.length > 0 ? (
          <div className="mt-4 space-y-2">
            {messages.map((m, i) => (
              <div key={i} className={`rounded-lg border px-3 py-2 text-sm ${m.ok ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-rose-200 bg-rose-50 text-rose-700"}`}>
                {m.message}
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </Card>
  );
}

export function AccountsManager({ accounts, selectedId }: { accounts: AccountConnectionRecord[]; selectedId?: string }) {
  return (
    <div className="space-y-4">
      {accounts.map((account) => (
        <AccountRow key={account.platform} account={account} selected={!!selectedId && account.accountId === selectedId} />
      ))}
    </div>
  );
}