import { AppShell, Badge } from "@/src/shared/components";
import {
  CreatePostButton,
  RecentPostsTable,
  StatusCards,
  demoPostStats,
  demoPosts,
} from "@/src/modules/posts";
import { AccountsSection, demoSocialAccounts } from "@/src/modules/social-accounts";
import {
  PublishingActivity,
  demoPublishingActivity,
} from "@/src/modules/publishing";

export default function DashboardPage() {
  return (
    <AppShell>
      <div className="space-y-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                Dashboard overview
              </h1>
              <Badge tone="brand">Demo data</Badge>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              Track your content pipeline, connected channels, and publishing
              activity.
            </p>
          </div>
          <CreatePostButton />
        </div>

        <StatusCards stats={demoPostStats} />

        <AccountsSection accounts={demoSocialAccounts} />

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <RecentPostsTable posts={demoPosts} />
          </div>
          <div className="lg:col-span-1">
            <PublishingActivity events={demoPublishingActivity} />
          </div>
        </div>

        <p className="text-center text-xs text-slate-400">
          All metrics, posts, accounts, and activity shown are demo data. No
          database or publishing integrations are connected.
        </p>
      </div>
    </AppShell>
  );
}
