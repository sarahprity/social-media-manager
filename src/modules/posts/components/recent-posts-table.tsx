"use client";

import { useActionState, useState, useMemo } from "react";
import { Badge, Button, Card } from "@/src/shared/components";
import { getPlatformLabel } from "@/src/modules/social-accounts";
import type { BadgeTone } from "@/src/shared/components";
import type { DashboardPost } from "../server/queries";
import { publishPostAction, type PublishPostState } from "@/src/modules/publishing/server/actions";

const statusTone: Record<DashboardPost["status"], BadgeTone> = {
  published: "success",
  scheduled: "info",
  failed: "danger",
  draft: "neutral",
  pending: "warning",
  publishing: "brand",
  action_required: "warning",
};

const statusLabel: Record<DashboardPost["status"], string> = {
  published: "Published",
  scheduled: "Scheduled",
  failed: "Failed",
  draft: "Draft",
  pending: "Pending",
  publishing: "Publishing",
  action_required: "Action required",
};

function formatDate(value: Date | null): string {
  if (!value) return "-";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(value);
}

function postTitle(post: DashboardPost): string {
  const t = post.title?.trim();
  if (t) return t;
  const trimmed = post.content.trim();
  if (!trimmed) return "Untitled draft";
  return trimmed.length > 60 ? `${trimmed.slice(0, 60)}...` : trimmed;
}

const initial: PublishPostState = { ok: false, message: "" };

function PublishNow({ post }: { post: DashboardPost }) {
  const platforms = useMemo(() => post.platforms, [post.platforms]);
  const platform = platforms.includes("facebook") ? "facebook" : platforms[0] || "facebook";
  const canPublish = platform === "facebook";

  const [state, action, pending] = useActionState(publishPostAction, initial);
  const [confirm, setConfirm] = useState(false);

  return (
    <div className="space-y-2">
      <form action={action} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="postId" value={post.id} />
        <input type="hidden" name="platform" value={platform} />
        <input type="hidden" name="confirm" value={confirm ? "yes" : "no"} />
        <label className="flex items-center gap-1.5 text-[11px] text-slate-500">
          <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600" />
          I approve
        </label>
        <Button type="submit" size="sm" variant="secondary" disabled={pending || !canPublish || !platform}>
          {pending ? "Starting..." : post.latestJob?.status === "failed" && post.latestJob.platform === "facebook" ? "Retry" : "Publish now"}
        </Button>
      </form>
      {!canPublish ? (
        <p className="text-[11px] text-slate-400">Facebook only in Phase 2.</p>
      ) : null}
      {state.message ? (
        <p className={`text-[11px] ${state.ok ? "text-emerald-700" : "text-rose-700"}`}>
          {state.message}
        </p>
      ) : null}
      {post.latestJob ? (
        <div className="text-[11px] text-slate-500">
          <span className="font-medium">{getPlatformLabel(post.latestJob.platform)}</span>: {statusLabel[post.latestJob.status]}
          {post.latestJob.publishUrl ? (
            <>
              <a
                className="text-indigo-600 underline"
                href={post.latestJob.publishUrl}
                target="_blank"
                rel="noreferrer"
              >
                Published link
              </a>
            </>
          ) : null}
          {post.latestJob.errorMessage ? (
            <p className="mt-0.5 text-rose-700">{post.latestJob.errorMessage}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function RecentPostsTable({ posts }: { posts: DashboardPost[] }) {
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between gap-4 border-b border-slate-100 p-5">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Recent posts</h2>
          <p className="mt-1 text-sm text-slate-500">
            Real posts and publishing jobs from your database.
          </p>
        </div>
        <span className="shrink-0 text-sm font-medium text-slate-400">Post history</span>
      </div>

      {posts.length === 0 ? (
        <div className="px-5 py-12 text-center">
          <p className="text-sm font-medium text-slate-900">No posts yet</p>
          <p className="mt-1 text-sm text-slate-500">
            Create your first draft and it will appear here.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead>
              <tr className="text-xs uppercase tracking-wide text-slate-400">
                <th className="px-5 py-3 font-medium">Post</th>
                <th className="px-5 py-3 font-medium">Channels</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium">Publish (Facebook)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {posts.map((post) => {
                const applicablePlatform = post.platforms.length > 0 ? post.platforms[0] : "facebook";
                return (
                  <tr key={post.id} className="align-top transition-colors hover:bg-slate-50">
                    <td className="px-5 py-4">
                      <p className="font-medium text-slate-900">{postTitle(post)}</p>
                      <p className="mt-0.5 max-w-md truncate text-xs text-slate-400">{post.content}</p>
                      <p className="mt-1 text-[11px] text-slate-400">Created {formatDate(post.createdAt)}</p>
                    </td>
                    <td className="px-5 py-4">
                      {post.platforms.length === 0 ? (
                        <span className="text-xs text-slate-400">No platforms</span>
                      ) : (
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
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <Badge tone={statusTone[post.status]}>
                        {statusLabel[post.status]}
                      </Badge>
                    </td>
                    <td className="px-5 py-4">
                      <PublishNow post={post} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
