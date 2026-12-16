"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { MediaLibraryItem } from "../server/queries";
import { deleteMediaAction } from "../server/actions";

function fmtBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function MediaLibrary({ items, selectedId }: { items: MediaLibraryItem[]; selectedId?: string }) {
  const [query, setQuery] = useState("");
  const [activeId, setActiveId] = useState<string | null>(selectedId ?? null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((i) => [i.id, i.mimeType, i.kind, i.postTitle ?? "", i.postId ?? ""].join(" ").toLowerCase().includes(q));
  }, [items, query]);

  const active = filtered.find((i) => i.id === activeId) ?? filtered[0] ?? null;

  function onDelete(id: string) {
    const fd = new FormData();
    fd.set("mediaId", id);
    startTransition(async () => {
      await deleteMediaAction(fd);
      router.refresh();
    });
  }

  return (
    <div className="grid gap-6 xl:grid-cols-3">
      <div className="xl:col-span-2 space-y-4">
        <div className="flex items-center gap-3">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by type, post, id..." className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm" />
          <span className="text-xs text-slate-500 whitespace-nowrap">{filtered.length} item(s)</span>
        </div>
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-6 py-12 text-center text-sm text-slate-500">No media found.</div>
        ) : (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
            {filtered.map((item) => (
              <button key={item.id} id={`media-${item.id}`} type="button" onClick={() => setActiveId(item.id)} className={`overflow-hidden rounded-xl border bg-white text-left ${active?.id === item.id ? "border-indigo-300 ring-2 ring-indigo-100" : "border-slate-200"}`}>
                <div className="aspect-video bg-slate-100">
                  {item.kind === "image" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.url} alt={item.postTitle || "Uploaded image"} className="h-full w-full object-cover" loading="lazy" />
                  ) : item.kind === "video" ? (
                    <video src={item.url} className="h-full w-full object-cover" muted />
                  ) : (
                    <div className="flex h-full items-center justify-center text-xs text-slate-500">Document</div>
                  )}
                </div>
                <div className="p-2">
                  <p className="truncate text-xs font-medium text-slate-800">{item.postTitle || item.kind}</p>
                  <p className="mt-0.5 text-[11px] text-slate-400">{fmtBytes(item.sizeBytes)} • {item.kind}</p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-900">Preview</h2>
        {!active ? <p className="mt-3 text-sm text-slate-500">Select a media item.</p> : (
          <div className="mt-3 space-y-3">
            <div className="overflow-hidden rounded-xl bg-slate-100">
              {active.kind === "image" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={active.url} alt={active.postTitle || "Preview"} className="max-h-80 w-full object-contain" />
              ) : active.kind === "video" ? (
                <video src={active.url} controls className="max-h-80 w-full" />
              ) : (
                <div className="p-8 text-center text-sm text-slate-500">No preview</div>
              )}
            </div>
            <dl className="space-y-1 text-xs text-slate-600">
              <div><dt className="inline font-medium text-slate-700">Type: </dt><dd className="inline">{active.kind} ({active.mimeType})</dd></div>
              <div><dt className="inline font-medium text-slate-700">Size: </dt><dd className="inline">{fmtBytes(active.sizeBytes)}</dd></div>
              <div><dt className="inline font-medium text-slate-700">Used by: </dt><dd className="inline">{active.postTitle || "Not attached to a post"}</dd></div>
              <div><dt className="inline font-medium text-slate-700">Created: </dt><dd className="inline">{new Date(active.createdAt).toLocaleString()}</dd></div>
            </dl>
            <div className="flex flex-wrap gap-2">
              <a href={active.url} target="_blank" rel="noreferrer" className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">Open</a>
              <a href={`${active.url}?download=1`} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">Download</a>
              <button type="button" disabled={pending || !!active.postId} onClick={() => onDelete(active.id)} className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50">
                {active.postId ? "Attached (safe delete disabled)" : pending ? "Deleting..." : "Delete"}
              </button>
            </div>
            {active.postId ? <p className="text-[11px] text-slate-500">Safe delete is disabled for media attached to posts. Remove/unlink from post first.</p> : <p className="text-[11px] text-slate-500">Delete removes the DB record and storage object for unattached media.</p>}
          </div>
        )}
      </div>
    </div>
  );
}
