"use client";

import { useActionState, useState } from "react";
import { Badge, Button, Card } from "@/src/shared/components";
import { getPlatformLabel } from "@/src/modules/social-accounts";
import type { BadgeTone } from "@/src/shared/components";
import type { DashboardPost } from "../server/queries";
import { publishPostAction, schedulePostAction, cancelScheduledJobAction, type PublishPostState } from "@/src/modules/publishing/server/actions";
import { APP_TIME_ZONE as FALLBACK_TIME_ZONE, formatDateTimeLocalInTimeZone, formatInTimeZone } from "@/src/shared/lib/timezone";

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
  publishing: "Processing/Publishing",
  action_required: "Manual action required",
};

function postTitle(post: DashboardPost): string {
  const t = post.title?.trim();
  if (t) return t;
  const trimmed = post.content.trim();
  if (!trimmed) return "Untitled draft";
  return trimmed.length > 60 ? `${trimmed.slice(0, 60)}...` : trimmed;
};

const initial: PublishPostState = { ok: false, message: "" };

type InteractionState = { likes: number; comments: number; replyText: string };

function InteractionCount({ post }: { post: DashboardPost }) {
  const [interactions, setInteractions] = useState<InteractionState>({ likes: post.likes ?? 0, comments: post.comments ?? 0, replyText: "" });
  return (
    <div className="text-[11px] text-slate-500">
      <span className="me-2">
        <span className="h-2 w-2 rounded-full bg-emerald-500"></span>
        {interactions.likes}
      </span>
      <span className="me-2">
        <span className="h-2 w-2 rounded-full bg-emerald-500"></span>
        {interactions.comments}
      </span>
      <button className="ml-2 text-[11px] text-slate-600 hover:text-emerald-600 transition" onClick={() => {
        navigator.clipboard.writeText(post.latestJob?.publishUrl || "");
        setInteractions((prev) => ({ ...prev, replyText: "Link copied!" }));
        setTimeout(() => setInteractions((prev) => ({ ...prev, replyText: "" })), 2000);
      }}>
        Share link
      </button>
    </div>
  );
}

function PublishNow({ post, timeZone }: { post: DashboardPost; timeZone: string }) {
  const [state, action, pending] = useActionState(publishPostAction, initial);
  const [scheduleState, scheduleAction, schedulePending] = useActionState(schedulePostAction, initial);
  const [cancelState, cancelAction, cancelPending] = useActionState(cancelScheduledJobAction, initial);
  const [confirm, setConfirm] = useState(false);
  const [selected, setSelected] = useState<string[]>(post.platforms.includes("facebook") ? ["facebook"] : post.platforms.slice(0, 1));
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleLocal, setScheduleLocal] = useState(() => {
    const d = new Date(Date.now() + 30 * 60 * 1000);
    return formatDateTimeLocalInTimeZone(d, timeZone);
  });

  function toggle(platform: string) {
    setSelected((prev) => prev.includes(platform) ? prev.filter((p) => p !== platform) : [...prev, platform]);
  }

  return (
    <div className="space-y-2">
      <form action={action} className="space-y-2">
        <input type="hidden" name="postId" value={post.id} />
        <input type="hidden" name="confirm" value={confirm ? "yes" : "no"} />
        <div className="flex flex-wrap gap-1.5">
          {post.platforms.length === 0 ? <span className="text-[11px] text-slate-400">No platforms selected</span> : post.platforms.map((platform) => (
            <label key={platform} className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] ${selected.includes(platform) ? "border-indigo-200 bg-indigo-50 text-indigo-700" : "border-slate-200 text-slate-500"}`}>
              <input type="checkbox" name="platforms" value={platform} checked={selected.includes(platform)} onChange={() => toggle(platform)} className="h-3 w-3 rounded border-slate-300 text-indigo-600" />
              {getPlatformLabel(platform)}
            </label>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-[11px] text-slate-500">
            <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600" />
            I approve
          </label>
          <Button type="submit" size="sm" variant="secondary" disabled={pending || !confirm || selected.length === 0}>
            {pending ? "Starting..." : "Publish now"}
          </Button>
          <Button type="button" size="sm" variant="secondary" disabled={!confirm || selected.length === 0} onClick={() => setScheduleOpen((v) => !v)}>
            {scheduleOpen ? "Hide schedule" : "Schedule post"}
          </Button>
        </div>
      </form>

      {scheduleOpen ? (
        <form action={scheduleAction} className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
          <input type="hidden" name="postId" value={post.id} />
          <input type="hidden" name="confirm" value={confirm ? "yes" : "no"} />
          <input type="hidden" name="timeZone" value={timeZone} />
          {selected.map((p) => <input key={p} type="hidden" name="platforms" value={p} />)}
          <label className="block text-[11px] text-slate-600">
            Schedule time ({timeZone})
            <input type="datetime-local" name="scheduledForLocal" value={scheduleLocal} onChange={(e) => setScheduleLocal(e.target.value)} className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-xs" />
          </label>
          <div className="flex items-center gap-2">
            <Button type="submit" size="sm" disabled={schedulePending || !confirm || selected.length === 0 || !scheduleLocal}>
              {schedulePending ? "Scheduling..." : post.latestJob?.status === "scheduled" ? "Reschedule" : "Save schedule"}
            </Button>
            <span className="text-[11px] text-slate-400">Saved in DB; local agent/worker executes due jobs.</span>
          </div>
        </form>
      ) : null}

      {post.latestJob?.status === "scheduled" ? (
        <form action={cancelAction} className="flex items-center gap-2">
          <input type="hidden" name="jobId" value={post.latestJob.id} />
          <Button type="submit" size="sm" variant="ghost" disabled={cancelPending}>{cancelPending ? "Cancelling..." : "Cancel schedule"}</Button>
        </form>
      ) : null}

      <p className="text-[11px] text-slate-400">Facebook uses local browser agent + manual final confirmation. No post is marked published without verification. Missed schedules run when the local worker/agent is available.</p>
      {state.message ? <p className={`text-[11px] whitespace-pre-wrap ${state.ok ? "text-emerald-700" : "text-rose-700"}`}>{state.message}</p> : null}
      {scheduleState.message ? <p className={`text-[11px] whitespace-pre-wrap ${scheduleState.ok ? "text-emerald-700" : "text-rose-700"}`}>{scheduleState.message}</p> : null}
      {cancelState.message ? <p className={`text-[11px] whitespace-pre-wrap ${cancelState.ok ? "text-emerald-700" : "text-rose-700"}`}>{cancelState.message}</p> : null}
      {post.latestJob ? (
        <div className="text-[11px] text-slate-500">
          <span className="font-medium">{getPlatformLabel(post.latestJob.platform)}</span>: {statusLabel[post.latestJob.status]}
          {post.latestJob.scheduledFor ? <span> • Scheduled for {formatInTimeZone(new Date(post.latestJob.scheduledFor), timeZone)} ({timeZone})</span> : null}
          {post.latestJob.publishUrl ? <> <a className="text-indigo-600 underline" href={post.latestJob.publishUrl} target="_blank" rel="noreferrer">Published link</a></> : null}
          {post.latestJob.errorMessage ? <p className="mt-0.5 text-rose-700">{post.latestJob.errorMessage}</p> : null}
        </div>
      ) : null}
    </div>
  );
}

export function RecentPostsTable({ posts, focusId, timeZone = FALLBACK_TIME_ZONE }: { posts: DashboardPost[]; focusId?: string; timeZone?: string }) {
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between gap-4 border-b border-slate-100 p-5">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Recent posts</h2>
          <p className="mt-1 text-sm text-slate-500">Real posts and publishing jobs from your database.</p>
        </div>
        <span className="shrink-0 text-sm font-medium text-slate-400">Post history</span>
      </div>

      {posts.length === 0 ? (
        <div className="px-5 py-12 text-center">
          <p className="text-sm font-medium text-slate-900">No posts yet</p>
          <p className="mt-1 text-sm text-slate-500">Create your first draft and it will appear here.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead>
              <tr className="text-xs uppercase tracking-wide text-slate-400">
                <th className="px-5 py-3 font-medium">Post</th>
                <th className="px-5 py-3 font-medium">Channels</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium">Publish / Schedule</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {posts.map((post) => (
                <tr key={post.id} id={`post-${post.id}`} className={`align-top transition-colors hover:bg-slate-50 ${focusId === post.id ? "bg-indigo-50/70 ring-1 ring-inset ring-indigo-100" : ""}`}>
                  <td className="px-5 py-4">
                    <p className="font-medium text-slate-900">{postTitle(post)}</p>
                    <p className="mt-0.5 max-w-md truncate text-xs text-slate-400">{post.content}</p>
                    <InteractionCount post={post} />
                    <p className="mt-1 text-[11px] text-slate-400">Created {formatInTimeZone(new Date(post.createdAt), timeZone)} ({timeZone})</p>
                  </td>
                  <td className="px-5 py-4">
                    {post.platforms.length === 0 ? <span className="text-xs text-slate-400">No platforms</span> : (
                      <div className="flex flex-wrap gap-1.5">
                        {post.platforms.map((platform) => <span key={platform} className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">{getPlatformLabel(platform)}</span>)}
                      </div>
                    )}
                  </td>
                  <td className="px-5 py-4"><Badge tone={statusTone[post.status]}>{statusLabel[post.status]}</Badge></td>
                  <td className="px-5 py-4"><PublishNow post={post} timeZone={timeZone} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
