import { AppShell, Badge, Card } from "@/src/shared/components";
import { SettingsForm } from "@/src/modules/settings/components/settings-form";
import { getSettingsView } from "@/src/modules/settings/server";
import { getCurrentUser } from "@/src/modules/auth/server";

export default async function SettingsPage() {
  await getCurrentUser();
  const settings = await getSettingsView();

  return (
    <AppShell userName={settings.profile.displayName} userEmail={settings.profile.email}>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Settings</h1>
              <Badge tone="brand">Database-backed</Badge>
            </div>
            <p className="mt-1 text-sm text-slate-500">Manage your profile, publishing defaults, notification rules, password, and live system health.</p>
          </div>
        </div>

        <Card className="border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          Security: publishing and scheduling always require explicit confirmation. Social platform restrictions are never bypassed and credentials are never shown.
        </Card>

        <SettingsForm settings={settings} />
      </div>
    </AppShell>
  );
}
