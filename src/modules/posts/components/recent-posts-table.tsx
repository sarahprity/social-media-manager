import { Badge, Card } from "@/src/shared/components";
import { getPlatformLabel } from "@/src/modules/social-accounts";
import type { BadgeTone } from "@/src/shared/components";
import type { PostStatus, PostSummary } from "../types";

const statusTone: Record<PostStatus, BadgeTone> = {
  published: "success",
  scheduled: "info",
  failed: "danger",
  draft: "neutral",
};

const statusLabel: Record<PostStatus, string> = {
  published: "Published",
  scheduled: "Scheduled",
  failed: "Failed",
  draft: "Draft",
};

export function RecentPostsTable({ posts }: { posts: PostSummary[] }) {
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between gap-4 border-b border-slate-100 p-5">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Recent posts</h2>
          <p className="mt-1 text-sm text-slate-500">
            Latest content across your channels. Demo data.
          </p>
        </div>
        <span className="shrink-0 text-sm font-medium text-indigo-600">View all</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead>
            <tr className="text-xs uppercase tracking-wide text-slate-400">
              <th className="px-5 py-3 font-medium">Post</th>
              <th className="px-5 py-3 font-medium">Channels</th>
              <th className="px-5 py-3 font-medium">Scheduled</th>
              <th className="px-5 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {posts.map((post) => (
              <tr key={post.id} className="transition-colors hover:bg-slate-50">
                <td className="px-5 py-4">
                  <p className="font-medium text-slate-900">{post.title}</p>
                  <p className="mt-0.5 text-xs text-slate-400">{post.id}</p>
                </td>
                <td className="px-5 py-4">
                  <div className="flex flex-wrap gap-1.5">
                    {post.platforms.map((platform) => (
                      <span
                        key={platform}
                        className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600"
                      >
                        {getPlatformLabel(platform)}
                      </span>
                    ))}
                  </div>
                </td>
                <td className="px-5 py-4 text-slate-500">
                  {post.scheduledFor ?? "—"}
                </td>
                <td className="px-5 py-4">
                  <Badge tone={statusTone[post.status]}>
                    {statusLabel[post.status]}
                  </Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
