"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { BellIcon } from "@/src/shared/components/icons";
import { markAllNotificationsReadAction, markNotificationReadAction } from "../server/actions";
import type { NotificationItem } from "../types";

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function NotificationsMenu({ initialItems = [], initialUnreadCount = 0 }: { initialItems?: NotificationItem[]; initialUnreadCount?: number }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(initialItems);
  const [unreadCount, setUnreadCount] = useState(initialUnreadCount);
  const [readPending, startRead] = useTransition();
  const [readAllPending, startReadAll] = useTransition();
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void fetch("/api/notifications", { cache: "no-store" })
      .then((r) => r.ok ? r.json() : null)
      .then((data: { items: NotificationItem[]; unreadCount: number } | null) => {
        if (data) { setItems(data.items); setUnreadCount(data.unreadCount); }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!open) return;
    function onDown(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  function onRead(id: string) {
    setItems((prev) => prev.map((n) => n.id === id ? { ...n, readAt: new Date().toISOString() } : n));
    setUnreadCount((c) => Math.max(0, c - 1));
    startRead(async () => { await markNotificationReadAction(id); });
  }

  return (
    <div className="relative" ref={menuRef}>
      <button type="button" onClick={() => setOpen((v) => !v)} className="relative rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Notifications" aria-expanded={open}>
        <BellIcon className="h-5 w-5" />
        {unreadCount > 0 ? <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-semibold text-white ring-2 ring-white">{unreadCount > 99 ? "99+" : unreadCount}</span> : null}
      </button>

      {open ? (
        <div className="absolute right-0 top-11 z-50 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
            <p className="text-sm font-semibold text-slate-900">Notifications</p>
            {unreadCount > 0 ? <button type="button" disabled={readAllPending} onClick={() => { setItems((prev) => prev.map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() }))); setUnreadCount(0); startReadAll(async () => { await markAllNotificationsReadAction(); }); }} className="text-xs font-medium text-indigo-600 hover:underline disabled:opacity-50">Mark all read</button> : null}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {items.length === 0 ? <p className="px-4 py-8 text-center text-sm text-slate-500">No notifications yet.</p> : items.map((n) => (
              <div key={n.id} className={`border-b border-slate-50 px-3 py-3 last:border-0 ${n.readAt ? "" : "bg-indigo-50/40"}`}>
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium text-slate-900">{n.title}</p>
                  {!n.readAt ? <button type="button" disabled={readPending} onClick={() => onRead(n.id)} className="shrink-0 text-[11px] font-medium text-indigo-600 hover:underline disabled:opacity-50">Mark read</button> : null}
                </div>
                <p className="mt-1 text-xs text-slate-600">{n.message}</p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-400">{timeAgo(n.createdAt)}</span>
                  {n.href ? <Link href={n.href} onClick={() => { if (!n.readAt) onRead(n.id); setOpen(false); }} className="text-[11px] font-medium text-indigo-600 hover:underline">Open</Link> : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
