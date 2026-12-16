"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { SearchIcon } from "@/src/shared/components/icons";
import { searchGlobalAction } from "../server/actions";
import type { GlobalSearchResult } from "../server";

export function GlobalSearch() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GlobalSearchResult[]>([]);
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const boxRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    const q = query.trim();
    if (!q) return;
    const timer = setTimeout(() => {
      startTransition(async () => {
        const rows = await searchGlobalAction(q).catch(() => []);
        setResults(rows);
        setOpen(true);
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    function onDown(event: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const q = query.trim();
    if (q) router.push(`/search?q=${encodeURIComponent(q)}`);
    setOpen(false);
  }

  const groups = ["Posts", "Media", "Social accounts"] as const;

  return (
    <div className="relative w-full max-w-md" ref={boxRef}>
      <form onSubmit={submit} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
        <SearchIcon className="h-4 w-4 shrink-0 text-slate-400" />
        <input
          value={query}
          onChange={(e) => { const v = e.target.value; setQuery(v); if (!v.trim()) { setResults([]); setOpen(false); } }}
          onFocus={() => { if (results.length) setOpen(true); }}
          placeholder="Search posts, media, accounts..."
          aria-label="Global search"
          className="w-full bg-transparent text-slate-700 outline-none placeholder:text-slate-400"
        />
        {pending ? <span className="text-[11px] text-slate-400">Searching...</span> : null}
      </form>
      {open && query.trim() ? (
        <div className="absolute left-0 right-0 top-11 z-50 max-h-96 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
          {results.length === 0 ? <p className="px-4 py-6 text-center text-sm text-slate-500">{pending ? "Searching..." : "No matching database records."}</p> : groups.map((group) => {
            const rows = results.filter((r) => r.group === group);
            if (!rows.length) return null;
            return (
              <div key={group}>
                <p className="border-b border-slate-100 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">{group}</p>
                {rows.map((r) => (
                  <Link key={r.id} href={r.href} onClick={() => setOpen(false)} className="block border-b border-slate-50 px-3 py-2 last:border-0 hover:bg-indigo-50/50">
                    <p className="truncate text-sm font-medium text-slate-900">{r.title}</p>
                    <p className="truncate text-xs text-slate-500">{r.subtitle}</p>
                  </Link>
                ))}
              </div>
            );
          })}
          <button type="button" onClick={submit} className="w-full border-t border-slate-100 px-3 py-2 text-left text-xs font-medium text-indigo-600 hover:bg-slate-50">View all results for &ldquo;{query.trim()}&rdquo;</button>
        </div>
      ) : null}
    </div>
  );
}
