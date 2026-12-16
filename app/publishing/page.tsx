import { AppShell, Badge, Card } from "@/src/shared/components";
import { getPublishingJobsForUser } from "@/src/modules/publishing/server/index";
import { getDashboardData } from "@/src/modules/posts/server/queries";

export default async function PublishingPage() {
  const jobs = await getPublishingJobsForUser();
  const { stats } = await getDashboardData({});

  return (
    <AppShell userName="Owner" userEmail="sarahprity840@gmail.com">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Publishing</h1>
          <p className="mt-1 text-sm text-slate-500">Publishing jobs and post history.</p>
        </div>

        <Card className="border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          Publishing uses local browser agents. Facebook requires manual final confirmation in the opened browser. No post is marked published without verification.
        </Card>

        <Card className="p-4">
          <h2 className="text-base font-semibold text-slate-900">Publishing Jobs</h2>
          {jobs.length === 0 ? (
            <p className="text-slate-500">No publishing jobs yet. Create a post and select platforms to publish.</p>
          ) : (
            <div className="space-y-4">
              {jobs.map((job) => (
                <div key={job.id} className="p-3 border rounded-md bg-slate-50">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{job.socialAccount?.platform}</span>
                    <Badge tone={job.status === "published" ? "success" : job.status === "failed" ? "danger" : "info"}>
                      {job.status}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Post: {job.post.title?.trim() || "Untitled"} • {job.attempts}/3 attempts
                  </p>
                  {job.errorMessage && (
                    <p className="mt-1 text-rose-600 text-[11px]">{job.errorMessage}</p>
                  )}
                  {job.publishUrl && (
                    <a className="mt-1 text-indigo-600 underline text-[11px]" href={job.publishUrl} target="_blank" rel="noreferrer">
                      Published link
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-4">
          <h2 className="text-base font-semibold text-slate-900">Dashboard Stats</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div>{stats.published}</div>
            <div>{stats.scheduled}</div>
            <div>{stats.failed}</div>
            <div>{stats.drafts}</div>
          </div>
        </Card>
      </div>
    </AppShell>
  );
}