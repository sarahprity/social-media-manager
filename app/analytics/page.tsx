import { AppShell, Badge, Card } from "@/src/shared/components";
import { loadAnalyticsPageData } from "@/src/modules/analytics/server/page-data";
import { RefreshAnalyticsButton, TrendChart } from "@/src/modules/analytics/components";
import { getPlatformLabel, type Platform } from "@/src/modules/social-accounts";
import { getCurrentUser } from "@/src/modules/auth/server";

function fmt(value: number | null, suffix = "") {
  if (value === null || value === undefined) return "N/A";
  return `${new Intl.NumberFormat().format(value)}${suffix}`;
}
function fmtRate(value: number | null) {
  if (value === null || value === undefined) return "N/A";
  return `${value.toFixed(2)}%`;
}
function fmtDate(iso: string | null) {
  if (!iso) return "Never";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Never";
  return d.toLocaleString();
}

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ platform?: string; start?: string; end?: string }>;
}) {
  const sp = await searchParams;
  const user = await getCurrentUser();
  const filter = { platform: sp.platform, startDate: sp.start, endDate: sp.end };
  const { data } = await loadAnalyticsPageData(filter);

  return (
    <AppShell userName={user.name} userEmail={user.email}>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Analytics</h1>
              <Badge tone="brand">Real data only</Badge>
            </div>
            <p className="mt-1 text-sm text-slate-500">Accessible post metrics collected by the local browser agent. Unavailable metrics are shown as N/A.</p>
          </div>
          <RefreshAnalyticsButton platform={filter.platform} />
        </div>

        <Card className="p-4">
          <form className="grid gap-3 sm:grid-cols-4">
            <label className="text-sm text-slate-700">Platform
              <select name="platform" defaultValue={filter.platform || ""} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm">
                <option value="">All platforms</option>
                {data.platforms.map((p) => <option key={p} value={p}>{getPlatformLabel(p as Platform)}</option>)}
              </select>
            </label>
            <label className="text-sm text-slate-700">Start date
              <input type="date" name="start" defaultValue={filter.startDate || ""} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm" />
            </label>
            <label className="text-sm text-slate-700">End date
              <input type="date" name="end" defaultValue={filter.endDate || ""} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm" />
            </label>
            <div className="flex items-end">
              <button type="submit" className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">Apply filters</button>
            </div>
          </form>
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            {data.accountStatuses.length === 0 ? <span className="text-slate-500">No connected social accounts.</span> : data.accountStatuses.map((a) => (
              <span key={a.platform} className={`rounded-full px-2.5 py-1 ring-1 ring-inset ${a.status === "connected" ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20" : "bg-rose-50 text-rose-700 ring-rose-600/20"}`}>
                {getPlatformLabel(a.platform as Platform)}: {a.status}
              </span>
            ))}
            <span className={`rounded-full px-2.5 py-1 ring-1 ring-inset ${data.agent.ok ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20" : "bg-amber-50 text-amber-800 ring-amber-600/20"}`}>Local agent: {data.agent.ok ? "available" : "unavailable"}</span>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-600 ring-1 ring-inset ring-slate-500/20">Last sync: {fmtDate(data.summary.lastSyncAt)}</span>
          </div>
          {data.warnings.length > 0 ? <div className="mt-3 space-y-1">{data.warnings.map((w, i) => <p key={i} className="text-xs text-amber-800">{w}</p>)}</div> : null}
        </Card>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {[
            ["Likes / reactions", fmt(data.summary.likes)],
            ["Comments", fmt(data.summary.comments)],
            ["Shares", fmt(data.summary.shares)],
            ["Views", fmt(data.summary.views)],
            ["Engagement rate", fmtRate(data.summary.engagementRate)],
          ].map(([label, value]) => (
            <Card key={label} className="p-5"><p className="text-sm font-medium text-slate-500">{label}</p><p className="mt-2 text-2xl font-semibold text-slate-900">{value}</p></Card>
          ))}
        </div>

        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between gap-4"><div><h2 className="text-base font-semibold text-slate-900">Engagement trend</h2><p className="mt-1 text-sm text-slate-500">Daily totals from collected snapshots. Missing values are not plotted as zero.</p></div><span className="text-xs text-slate-400">{data.summary.postsTracked} tracked post(s)</span></div>
          <TrendChart data={data.trend} />
        </Card>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <Card className="overflow-hidden">
            <div className="border-b border-slate-100 p-5"><h2 className="text-base font-semibold text-slate-900">Top-performing posts</h2><p className="mt-1 text-sm text-slate-500">Ranked by latest collected interactions/views; N/A means not accessible.</p></div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead><tr className="text-xs uppercase tracking-wide text-slate-400"><th className="px-5 py-3 font-medium">Post</th><th className="px-5 py-3 font-medium">Platform</th><th className="px-5 py-3 font-medium">Likes</th><th className="px-5 py-3 font-medium">Comments</th><th className="px-5 py-3 font-medium">Shares</th><th className="px-5 py-3 font-medium">Views</th><th className="px-5 py-3 font-medium">Rate</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {data.topPosts.length === 0 ? <tr><td className="px-5 py-8 text-sm text-slate-500" colSpan={7}>No analytics snapshots yet.</td></tr> : data.topPosts.map((p) => (
                    <tr key={p.postId}><td className="px-5 py-3"><div className="font-medium text-slate-900">{p.title}</div>{p.publishUrl ? <a className="text-xs text-indigo-600 underline" href={p.publishUrl} target="_blank" rel="noreferrer">Published link</a> : <div className="text-xs text-slate-400">No URL</div>}</td><td className="px-5 py-3 text-slate-600">{getPlatformLabel(p.platform as Platform)}</td><td className="px-5 py-3">{fmt(p.likes)}</td><td className="px-5 py-3">{fmt(p.comments)}</td><td className="px-5 py-3">{fmt(p.shares)}</td><td className="px-5 py-3">{fmt(p.views)}</td><td className="px-5 py-3">{fmtRate(p.engagementRate)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="border-b border-slate-100 p-5"><h2 className="text-base font-semibold text-slate-900">Recent snapshots</h2><p className="mt-1 text-sm text-slate-500">History stored in PostgreSQL. Failed/unavailable collections are visible.</p></div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead><tr className="text-xs uppercase tracking-wide text-slate-400"><th className="px-5 py-3 font-medium">Captured</th><th className="px-5 py-3 font-medium">Platform</th><th className="px-5 py-3 font-medium">Status</th><th className="px-5 py-3 font-medium">Metrics</th><th className="px-5 py-3 font-medium">Note</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {data.snapshots.length === 0 ? <tr><td className="px-5 py-8 text-sm text-slate-500" colSpan={5}>No snapshots stored.</td></tr> : data.snapshots.map((s) => (
                    <tr key={s.id}><td className="px-5 py-3 text-slate-600">{fmtDate(s.capturedAt)}</td><td className="px-5 py-3">{getPlatformLabel(s.platform as Platform)}</td><td className="px-5 py-3"><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${s.status === "collected" ? "bg-emerald-50 text-emerald-700" : s.status === "failed" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-700"}`}>{s.status}</span></td><td className="px-5 py-3 text-xs text-slate-600">L:{fmt(s.likes)} C:{fmt(s.comments)} S:{fmt(s.shares)} V:{fmt(s.views)} ER:{fmtRate(s.engagementRate)}</td><td className="px-5 py-3 text-xs text-slate-500">{s.message || ""}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
