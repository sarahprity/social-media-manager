import { AppShell, Badge } from "@/src/shared/components";
import {
  CreatePostDialog,
  RecentPostsTable,
  StatusCards,
  getDashboardData,
} from "@/src/modules/posts";
import { AccountsSection } from "@/src/modules/social-accounts";
import { PublishingActivity } from "@/src/modules/publishing";
import { checkLocalPublishingAgent } from "@/src/modules/publishing/server/agent-check";
import { getEffectiveSettings } from "@/src/modules/settings/server";
import { getCurrentUser } from "@/src/modules/auth/server";

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ post?: string | string[] }> }) {
  const params = await searchParams;
  const focusedPostId = typeof params.post === "string" ? params.post : undefined;
  const user = await getCurrentUser();
  const { stats, recentPosts, accounts, activity } = await getDashboardData({ postId: focusedPostId });
  const agentStatus = checkLocalPublishingAgent();
  const settings = await getEffectiveSettings(user.id);

  return (
    <AppShell userName={user.name} userEmail={user.email}>
      <div className="space-y-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                Dashboard overview
              </h1>
              <Badge tone="brand">Private workspace</Badge>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              Track your content pipeline, connected channels, and publishing
              activity.
            </p>
          </div>
          <CreatePostDialog
            accounts={accounts.map((a) => ({ platform: a.platform, status: a.status, displayName: a.displayName }))}
            agentStatus={agentStatus}
            timeZone={settings.timeZone}
            defaultPlatforms={settings.defaultPlatforms}
          />
        </div>

        <StatusCards stats={stats} />

        <AccountsSection accounts={accounts} />

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <RecentPostsTable posts={recentPosts} focusId={focusedPostId} timeZone={settings.timeZone} />
          </div>
          <div className="lg:col-span-1">
            <PublishingActivity events={activity} />
          </div>
        </div>

        <p className="text-center text-xs text-slate-400">
          Statistics and posts are loaded from the configured database. Facebook publishing uses a local browser agent and requires explicit owner approval; no automated publish is performed without confirmation.
        </p>
      </div>
    </AppShell>
  );
}
