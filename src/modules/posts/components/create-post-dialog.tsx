"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { createPostAction } from "@/src/modules/posts/server/actions";
import type { CreatePostState } from "@/src/modules/auth/types";
import { getPlatformLabel, type Platform } from "@/src/modules/social-accounts";
import { Badge, Button } from "@/src/shared/components";
import { CloseIcon, PlusIcon } from "@/src/shared/components/icons";

const PLATFORMS: Platform[] = ["facebook", "x", "tiktok", "instagram", "linkedin", "youtube"];
const initialState: CreatePostState = { ok: false };

const ACCEPT = "image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime";
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

type MediaItem = {
  id: string;
  localId: string;
  name: string;
  kind: "image" | "video";
  previewUrl: string;
  sizeBytes: number;
  status: "uploading" | "uploaded" | "error";
  progress: number;
  error?: string;
  mediaId?: string;
  remoteUrl?: string;
};

function kindFor(file: File): "image" | "video" | null {
  if (file.type.startsWith("image/")) return "image";
  if (file.type.startsWith("video/")) return "video";
  return null;
}

function validateFile(file: File): string | null {
  const kind = kindFor(file);
  if (!kind) return "Unsupported file type. Use JPG, PNG, WEBP, GIF, MP4, WEBM, or MOV.";
  const max = kind === "image" ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
  if (file.size <= 0) return "File is empty.";
  if (file.size > max) return `${kind === "image" ? "Image" : "Video"} exceeds the ${Math.round(max / (1024 * 1024))}MB limit.`;
  return null;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function uploadFile(
  file: File,
  onProgress: (pct: number) => void,
): Promise<{ ok: true; media: { id: string; url: string } } | { ok: false; error: string }> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/media/upload");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onerror = () => resolve({ ok: false, error: "Network error during upload." });
    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText) as { ok: boolean; error?: string; media?: { id: string; url: string } };
        if (xhr.status >= 200 && xhr.status < 300 && data.ok && data.media) {
          resolve({ ok: true, media: { id: data.media.id, url: data.media.url } });
        } else {
          resolve({ ok: false, error: data.error || "Upload failed." });
        }
      } catch {
        resolve({ ok: false, error: "Upload failed." });
      }
    };
    const fd = new FormData();
    fd.append("file", file);
    xhr.send(fd);
  });
}

export function CreatePostDialog() {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Platform[]>([]);
  const [caption, setCaption] = useState("");
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [storageConfigured, setStorageConfigured] = useState<boolean | null>(null);
  const [storageMessage, setStorageMessage] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [state, setState] = useState<CreatePostState>(initialState);
  const [pending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const mediaItemsRef = useRef<MediaItem[]>([]);

  const allSelected = selected.length === PLATFORMS.length;
  useEffect(() => {
    mediaItemsRef.current = mediaItems;
  }, [mediaItems]);

  useEffect(() => {
    return () => {
      for (const item of mediaItemsRef.current) URL.revokeObjectURL(item.previewUrl);
    };
  }, []);

  useEffect(() => {
    if (!open || storageConfigured !== null) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/media/upload", { method: "GET" });
        const data = (await res.json()) as { configured?: boolean; missing?: string[]; error?: string };
        if (cancelled) return;
        if (!res.ok) {
          setStorageConfigured(false);
          setStorageMessage(data.error || "Unable to check storage configuration.");
          return;
        }
        setStorageConfigured(Boolean(data.configured));
        if (!data.configured) {
          const missing = data.missing?.length ? ` Missing: ${data.missing.join(", ")}.` : "";
          setStorageMessage(`Persistent media storage is not configured.${missing}`);
        }
      } catch {
        if (!cancelled) {
          setStorageConfigured(false);
          setStorageMessage("Unable to check storage configuration.");
        }
      }
    })();
    return () => { cancelled = true; };
  }, [open, storageConfigured]);

  function revokeAll(items: MediaItem[]) {
    for (const item of items) URL.revokeObjectURL(item.previewUrl);
  }

  function resetForm() {
    formRef.current?.reset();
    setCaption("");
    setSelected([]);
    setMediaItems((prev) => { revokeAll(prev); return []; });
  }

  function closeDialog() {
    setOpen(false);
    setState(initialState);
  }

  function togglePlatform(p: Platform) {
    setSelected((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]));
  }

  function toggleAll() {
    setSelected(allSelected ? [] : [...PLATFORMS]);
  }

  function addFiles(files: File[]) {
    for (const file of files) {
      const err = validateFile(file);
      const kind = kindFor(file) ?? "image";
      const localId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const previewUrl = URL.createObjectURL(file);
      const item: MediaItem = {
        id: localId,
        localId,
        name: file.name || "upload",
        kind,
        previewUrl,
        sizeBytes: file.size,
        status: err ? "error" : "uploading",
        progress: err ? 0 : 0,
        error: err ?? undefined,
      };
      setMediaItems((prev) => [...prev, item]);

      if (err) continue;
      if (!storageConfigured) {
        setMediaItems((prev) => prev.map((m) => m.localId === localId ? { ...m, status: "error", error: "Storage is not configured. Upload was not started." } : m));
        continue;
      }

      void (async () => {
        const result = await uploadFile(file, (pct) => {
          setMediaItems((prev) => prev.map((m) => m.localId === localId ? { ...m, progress: pct } : m));
        });
        setMediaItems((prev) => prev.map((m) => {
          if (m.localId !== localId) return m;
          if (result.ok) {
            return { ...m, status: "uploaded", progress: 100, mediaId: result.media.id, remoteUrl: result.media.url, error: undefined };
          }
          return { ...m, status: "error", error: result.error };
        }));
      })();
    }
  }

  function onFilesChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length) addFiles(files);
    e.target.value = "";
  }

  function onDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragActive(false);
    const files = Array.from(e.dataTransfer.files ?? []);
    if (files.length) addFiles(files);
  }

  function removeMedia(localId: string) {
    setMediaItems((prev) => {
      const item = prev.find((m) => m.localId === localId);
      if (item) URL.revokeObjectURL(item.previewUrl);
      return prev.filter((m) => m.localId !== localId);
    });
  }

  function handleSubmit(formData: FormData) {
    const uploading = mediaItems.some((m) => m.status === "uploading");
    if (uploading) {
      setState({ ok: false, message: "Wait for uploads to finish or remove them before saving." });
      return;
    }
    const hasErrors = mediaItems.some((m) => m.status === "error");
    if (hasErrors) {
      setState({ ok: false, message: "Remove failed uploads before saving the draft." });
      return;
    }
    for (const m of mediaItems) {
      if (m.mediaId) formData.append("mediaIds", m.mediaId);
    }

    startTransition(async () => {
      const result = await createPostAction(state, formData);
      setState(result);
      if (result.ok) {
        resetForm();
        setTimeout(() => {
          setOpen(false);
          setState(initialState);
        }, 900);
      }
    });
  }

  const platformSummary = useMemo(() => {
    if (selected.length === 0) return "No platforms selected";
    if (allSelected) return "All platforms selected";
    return `${selected.length} platform${selected.length === 1 ? "" : "s"} selected`;
  }, [selected, allSelected]);

  const hasUploading = mediaItems.some((m) => m.status === "uploading");

  return (
    <>
      <Button onClick={() => { setState(initialState); setOpen(true); }}>
        <PlusIcon className="h-4 w-4" />
        Create post
      </Button>

      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Close dialog"
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            onClick={closeDialog}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Create post"
            className="relative z-10 flex max-h-[calc(100vh-2rem)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-semibold text-slate-900">Create post</h2>
                  <Badge tone="neutral">Draft only</Badge>
                </div>
                <p className="mt-1 text-sm text-slate-500">
                  Save a draft to the database. Automatic publishing is disabled.
                </p>
              </div>
              <button type="button" onClick={closeDialog} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Close">
                <CloseIcon className="h-5 w-5" />
              </button>
            </div>

            <form ref={formRef} action={handleSubmit} className="overflow-y-auto px-5 py-5 sm:px-6">
              <div className="grid gap-5 lg:grid-cols-2">
                <div className="space-y-4">
                  <label className="block">
                    <span className="mb-1.5 block text-sm font-medium text-slate-700">Title (optional)</span>
                    <input name="title" type="text" maxLength={120} className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none ring-indigo-500 transition focus:ring-2" placeholder="Campaign name or internal title" />
                  </label>

                  <label className="block">
                    <span className="mb-1.5 block text-sm font-medium text-slate-700">Caption</span>
                    <textarea name="content" required rows={6} value={caption} onChange={(e) => setCaption(e.target.value)} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none ring-indigo-500 transition focus:ring-2" placeholder="Write your caption..." />
                    <span className="mt-1 block text-xs text-slate-400">{caption.length} characters</span>
                  </label>

                  <label className="block">
                    <span className="mb-1.5 block text-sm font-medium text-slate-700">Hashtags</span>
                    <input name="hashtags" type="text" className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none ring-indigo-500 transition focus:ring-2" placeholder="#launch #social #studio" />
                    <span className="mt-1 block text-xs text-slate-400">Optional. Add them to your caption before saving if you want them posted.</span>
                  </label>
                </div>

                <div className="space-y-4">
                  <div>
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <span className="block text-sm font-medium text-slate-700">Platforms</span>
                      <button type="button" onClick={toggleAll} className="text-xs font-medium text-indigo-600 hover:text-indigo-500">
                        {allSelected ? "Clear all" : "Select all"}
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {PLATFORMS.map((p) => {
                        const checked = selected.includes(p);
                        return (
                          <label key={p} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2.5 text-sm transition ${checked ? "border-indigo-200 bg-indigo-50 text-indigo-800" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}>
                            <input type="checkbox" name="platforms" value={p} checked={checked} onChange={() => togglePlatform(p)} className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" />
                            <span className="font-medium">{getPlatformLabel(p)}</span>
                          </label>
                        );
                      })}
                    </div>
                    <p className="mt-2 text-xs text-slate-400">{platformSummary}</p>
                    {state.fieldErrors?.platforms ? <p className="mt-1 text-xs text-rose-600">{state.fieldErrors.platforms}</p> : null}
                  </div>

                  <div>
                    <span className="mb-1.5 block text-sm font-medium text-slate-700">Images or videos</span>
                    <div
                      onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
                      onDragLeave={() => setDragActive(false)}
                      onDrop={onDrop}
                      className={`rounded-xl border border-dashed px-4 py-5 text-center transition ${dragActive ? "border-indigo-400 bg-indigo-50" : "border-slate-300 bg-slate-50/60"}`}
                    >
                      <p className="text-sm text-slate-700">
                        <span className="font-medium">Drag & drop</span> files here, or{" "}
                        <label className="cursor-pointer font-medium text-indigo-600 hover:text-indigo-500">
                          browse
                          <input type="file" accept={ACCEPT} multiple onChange={onFilesChange} className="sr-only" />
                        </label>
                      </p>
                      <p className="mt-1 text-xs text-slate-400">JPG, PNG, WEBP, GIF up to 10MB · MP4, WEBM, MOV up to 100MB</p>
                    </div>
                    {storageConfigured === false && storageMessage ? (
                      <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                        {storageMessage} Uploads are disabled until storage is configured. No files will be pretended as uploaded.
                      </p>
                    ) : null}
                  </div>
                </div>
              </div>

              {mediaItems.length > 0 ? (
                <div className="mt-5">
                  <p className="mb-2 text-sm font-medium text-slate-700">Media</p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {mediaItems.map((m) => (
                      <div key={m.localId} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                        <div className="flex gap-3 p-3">
                          <div className="h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                            {m.kind === "image" ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={m.previewUrl} alt={m.name} className="h-full w-full object-cover" />
                            ) : (
                              <video src={m.previewUrl} className="h-full w-full object-cover" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-slate-800" title={m.name}>{m.name}</p>
                            <p className="mt-0.5 text-xs text-slate-400">{formatBytes(m.sizeBytes)}</p>
                            {m.status === "uploading" ? (
                              <div className="mt-2">
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                                  <div className="h-full rounded-full bg-indigo-500 transition-all" style={{ width: `${m.progress}%` }} />
                                </div>
                                <p className="mt-1 text-[11px] text-slate-500">Uploading {m.progress}%</p>
                              </div>
                            ) : m.status === "uploaded" ? (
                              <p className="mt-2 text-[11px] font-medium text-emerald-600">Uploaded</p>
                            ) : (
                              <p className="mt-2 text-[11px] text-rose-600">{m.error || "Upload failed."}</p>
                            )}
                          </div>
                          <button type="button" onClick={() => removeMedia(m.localId)} className="self-start rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label={`Remove ${m.name}`}>
                            <CloseIcon className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {state.message ? (
                <div className={`mt-5 rounded-lg border px-3 py-2 text-sm ${state.ok ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-rose-200 bg-rose-50 text-rose-700"}`} role="status">
                  {state.message}
                </div>
              ) : null}

              <div className="mt-6 flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-slate-400">Publishing is manual/disabled until the browser publishing agent is implemented.</p>
                <div className="flex items-center gap-2">
                  <Button type="button" variant="secondary" onClick={closeDialog}>Cancel</Button>
                  <Button type="submit" disabled={pending || hasUploading}>
                    {pending ? "Saving..." : hasUploading ? "Uploading..." : "Save draft"}
                  </Button>
                </div>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
