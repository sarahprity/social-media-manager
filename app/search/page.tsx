import Link from "next/link";
import { AppShell } from "@/src/shared/components";
import { getCurrentUser } from "@/src/modules/auth/server";
import { searchGlobal } from "@/src/modules/search/server";


export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const user = await getCurrentUser();
  const results = q ? await searchGlobal(q, 20) : [];
  const groups = ["Posts", "Media", "Social accounts"] as const;

  return (
    <AppShell userName={user.name} userEmail={user.email}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Search</h1>
          <p className="mt-1 text-sm text-slate-500">Results are loaded from your database posts, media files, and social accounts.</p>
        </div>

        <form action="/search" method="get" className="flex gap-2">
          <input name="q" defaultValue={q} placeholder="Search posts, media, accounts..." aria-label="Search" className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm" />
          <button type="submit" className="shrink-0 rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white hover:bg-indigo-700">Search</button>
        </form>

        {!q ? <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-6 py-10 text-center text-sm text-slate-500">Enter a search term.</p> : results.length === 0 ? <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-6 py-10 text-center text-sm text-slate-500">No matching database records for &ldquo;{q}&rdquo;.</p> : (
          <div className="space-y-6">
            {groups.map((group) => {
              const rows = results.filter((r) => r.group === group);
              if (!rows.length) return null;
              return (
                <section key={group} className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h2 className="text-sm font-semibold text-slate-900">{group} <span className="ml-1 text-xs font-normal text-slate-400">({rows.length})</span></h2>
                  <div className="mt-3 divide-y divide-slate-100">
                    {rows.map((r) => (
                      <Link key={r.id} href={r.href} className="flex items-center justify-between gap-3 py-3 hover:bg-slate-50">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900">{r.title}</p>
                          <p className="truncate text-xs text-slate-500">{r.subtitle}</p>
                        </div>
                        <span className="shrink-0 rounded-md bg-slate-100 px-2 py-1 text-[11px] text-slate-500">{r.meta}</span>
                      </Link>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
