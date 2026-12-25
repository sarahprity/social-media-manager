import { AppShell, Badge, Button, Card } from "@/src/shared/components";
import { getPublishingJobsForUser } from "@/src/modules/publishing/server/index";
import { getDashboardData } from "@/src/modules/posts/server/queries";
import { cancelScheduledJobAction } from "@/src/modules/publishing/server/actions";
import { getCurrentUser } from "@/src/modules/auth/server";
import { checkLocalPublishingAgent } from "@/src/modules/publishing/server/agent-check";

export default async function PublishingPage() {
  const user = await getCurrentUser();
  const [jobs, dashboard] = await Promise.all([getPublishingJobsForUser(), getDashboardData({})]);
  const agent = checkLocalPublishingAgent();
  const isVercel = Boolean(process.env.VERCEL);

  return (
    <AppShell userName={user.name} userEmail={user.email}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Publishing</h1>
          <p className="mt-1 text-sm text-slate-500">Publishing jobs and post history.</p>
        </div>

        <Card className="border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          Publishing uses local browser agents running on this Windows PC. Jobs are queued here; the local agent picks them up. Facebook requires manual final confirmation in the opened browser. No post is marked published without verification.
          <p className="mt-2 text-xs text-amber-900">
            Local agent status: {isVercel ? "Vercel runtime (queue only)" : agent.ok ? "Available for local pickup" : "Offline/unavailable for auto-start"}.
            {!isVercel && !agent.ok ? " Use the manual worker command on this PC." : ""}
          </p>
        </Card>

        <Card className="p-4">
          <h2 className="text-base font-semibold text-slate-900">Publishing Jobs</h2>
          {jobs.length === 0 ? (
            <p className="mt-2 text-slate-500">No publishing jobs yet. Create a post and select platforms to publish.</p>
          ) : (
            <div className="mt-4 space-y-4">
              {jobs.map((job) => {
                const canQueue = ["scheduled", "action_required", "failed"].includes(job.status);

                return (
                  <div key={job.id} className="rounded-md border border-slate-200 bg-slate-50 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">{job.socialAccount?.platform}</span>
                      <Badge tone={job.status === "published" ? "success" : job.status === "failed" ? "danger" : job.status === "publishing" ? "warning" : job.status === "pending" ? "info" : "neutral"}>
                        {job.status === "pending" ? "Queued" : job.status}
                      </Badge>
                    </div>

                    <p className="mt-1 text-xs text-slate-500">
                      Post: {job.post.title?.trim() || "Untitled"} · {job.attempts}/{job.maxAttempts} attempts
                    </p>

                    {job.errorMessage ? <p className="mt-1 text-[11px] text-rose-600">{job.errorMessage}</p> : null}
                    {job.publishUrl ? (
                      <a className="mt-1 text-[11px] text-indigo-600 underline" href={job.publishUrl} target="_blank" rel="noreferrer">
                        Published link
                      </a>
                    ) : null}

                    {job.status === "pending" ? (
                      <p className="mt-2 text-sm text-slate-600">
                        <span className="font-medium">Agent:</span> Waiting for local pickup. Run <code className="rounded bg-amber-100 px-1 text-xs text-amber-900">npm run agent -- publish {job.id}</code> or <code className="rounded bg-amber-100 px-1 text-xs text-amber-900">npm run agent -- worker</code>.
                      </p>
                    ) : null}

                    {job.status === "publishing" ? (
                      <p className="mt-2 text-sm text-amber-800"><span className="font-medium">Running:</span> Local browser agent is processing this job.</p>
                    ) : null}

                    {canQueue ? (
                      <div className="mt-2 flex gap-2">
                        <form action={`/api/publish/${job.id}?confirm=yes`} method="POST" className="flex items-center gap-2">
                          <Button type="submit" size="sm" variant="secondary">Queue for agent</Button>
                        </form>
                        <form action={async () => { "use server"; const fd = new FormData(); fd.set("jobId", job.id); await cancelScheduledJobAction({ ok: false, message: "" }, fd); }}>
                          <Button type="submit" size="sm" variant="ghost">Cancel</Button>
                        </form>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card className="p-4">
          <h2 className="text-base font-semibold text-slate-900">Dashboard Stats</h2>
          <div className="mt-2 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            <div>Published: {dashboard.stats.published}</div>
            <div>Scheduled: {dashboard.stats.scheduled}</div>
            <div>Failed: {dashboard.stats.failed}</div>
            <div>Drafts: {dashboard.stats.drafts}</div>
          </div>
        </Card>
      </div>
    </AppShell>
  );
}