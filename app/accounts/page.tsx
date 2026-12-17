import { redirect } from "next/navigation";
import { AppShell, Badge, Card } from "@/src/shared/components";
import { getCurrentUser } from "@/src/modules/auth/server";
import { getAccountsForOwner, getProfileRootForDisplay } from "@/src/modules/social-accounts/server/accounts";
import { getPlatformLabel } from "@/src/modules/social-accounts/platforms";
import { AccountsManager } from "@/src/modules/social-accounts/components/accounts-manager";

export default async function AccountsPage({ searchParams }: { searchParams: Promise<{ account?: string | string[] }> }) {
  const params = await searchParams;
  const selectedId = typeof params.account === "string" ? params.account : undefined;
  const user = await getCurrentUser();
  const accounts = await getAccountsForOwner();
  const profileRoot = await getProfileRootForDisplay();

  const connectedCount = accounts.filter((a) => a.state === "connected").length;

  return (
    <AppShell userName={user.name} userEmail={user.email}>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Social accounts</h1>
              <Badge tone="brand">Local browser agent</Badge>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              Connect accounts by signing in manually in a visible local browser. No passwords are stored in Social Studio.
            </p>
          </div>
        </div>

        <Card className="p-4 sm:p-5">
          <div className="grid gap-3 text-sm text-slate-600 sm:grid-cols-3">
            <div>
              <p className="font-medium text-slate-900">1. Connect</p>
              <p className="mt-1 text-xs text-slate-500">Opens the official platform site in a visible Chromium window on this Windows PC.</p>
            </div>
            <div>
              <p className="font-medium text-slate-900">2. Log in manually</p>
              <p className="mt-1 text-xs text-slate-500">Complete login yourself. Social Studio never asks for or stores your social password.</p>
            </div>
            <div>
              <p className="font-medium text-slate-900">3. Verify</p>
              <p className="mt-1 text-xs text-slate-500">We check the local browser session and store only verified account status/info in PostgreSQL.</p>
            </div>
          </div>
          <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Publishing is disabled. This phase only connects/verifies accounts. Respect platform terms and restrictions; CAPTCHA/2FA must be completed manually by you.
          </p>
          <p className="mt-2 text-xs text-slate-400">Local profile root (private, git-ignored): <span className="font-mono">{profileRoot}</span></p>
        </Card>

        {/* Render accounts from database directly - always visible, not blocked by browser agent */}
        <div className="mt-6">
          <h2 className="text-base font-semibold text-slate-900">Accounts ({connectedCount} connected)</h2>
          {accounts.length === 0 ? (
            <p className="text-slate-500">No accounts found. Use the Connect buttons to add accounts.</p>
          ) : (
            <div className="grid gap-3 text-sm text-slate-600 sm:grid-cols-3">
              {accounts.map((account) => (
                <div key={account.platform} className="p-4 border rounded-md bg-slate-50">
                  <div className="flex items-center gap-3">
                    <span className="font-medium text-slate-900">{getPlatformLabel(account.platform)}</span>
                    <Badge tone={account.state === "connected" ? "success" : account.state === "needs_reconnect" ? "warning" : "neutral"}>
                      {account.state}
                    </Badge>
                  </div>
                  <p className="mt-1 text-sm text-slate-600">
                    {account.displayName ? <span className="font-medium text-slate-800">{account.displayName}</span> : "No verified account"}
                    {account.handle ? <span className="text-slate-400"> · {account.handle}</span> : null}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">Followers: {account.followerCount}</p>
                  <p className="mt-1 text-xs text-slate-500">Status: {account.status || "not_connected"}</p>
                  <p className="mt-1 text-xs text-slate-500">Profile: <span className="font-mono">{account.profilePath}</span></p>
                  {account.message && <p className="mt-1 text-xs text-amber-800">{account.message}</p>}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* AccountsManager for management actions - renders below account cards */}
        <AccountsManager accounts={accounts} selectedId={selectedId} />
      </div>
    </AppShell>
  );
}