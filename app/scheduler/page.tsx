import { AppShell, Badge, Card } from "@/src/shared/components";
import { getPublishingJobsForUser, cancelScheduledJobForUser } from "@/src/modules/publishing/server/index";
import { formatInTimeZone, APP_TIME_ZONE } from "@/src/shared/lib/timezone";
import { getDashboardData } from "@/src/modules/posts/server/queries";

export default async function SchedulerPage() {
  const jobs = await getPublishingJobsForUser();
  const { stats } = await getDashboardData({});

  return (
    <AppShell userName="Owner" userEmail="sarahprity840@gmail.com">
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Scheduler</h1>
        <p className="mt-1 text-sm text-slate-500">Scheduled publishing jobs and management.</p>

        <Card className="p-4">
          <h2 className="text-base font-semibold text-slate-900">Scheduled Jobs</h2>
          {jobs.length === 0 ? (
            <p className="text-slate-500">No scheduled jobs. Schedule a post from the Dashboard or Recent Posts table.</p>
          ) : (
            <div className="space-y-4">
              {jobs.map((job) => {
                if (job.status !== "scheduled") return null;
                return (
                  <div key={job.id} className="p-3 border rounded-md bg-slate-50">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">{job.socialAccount?.platform}</span>
                      <Badge tone="info">scheduled</Badge>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Post: {job.post.title?.trim() || "Untitled"} • {job.scheduledFor ? formatInTimeZone(new Date(job.scheduledFor), APP_TIME_ZONE) : "No schedule"}
                    </p>
                    <button
                      onClick={() => cancelScheduledJobForUser(job.id)}
                      className="mt-1 text-rose-600 text-[11px] hover:underline"
                    >
                      Cancel
                    </button>
                  </div>
                );
              })}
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