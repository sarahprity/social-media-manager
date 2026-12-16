import "server-only";
import { prisma } from "@/src/shared/db";
import { getCurrentUser } from "@/src/modules/auth/server";
import type { Prisma } from "@/prisma/generated/client";
import { getEffectiveSettings } from "@/src/modules/settings/server";
import { notificationEnabled } from "@/src/modules/settings/lib/preferences";

export async function createNotification(input: { userId: string; type: string; title: string; message: string; href?: string | null; metadata?: Prisma.InputJsonValue }) {
  try {
    const settings = await getEffectiveSettings(input.userId).catch(() => null);
    if (settings && !notificationEnabled(settings, input.type)) return;
    await prisma.notification.create({ data: { userId: input.userId, type: input.type, title: input.title, message: input.message, href: input.href ?? null, metadata: input.metadata } });
  } catch (e) {
    console.error("[notifications] could not store notification:", e instanceof Error ? e.message : "unknown error");
  }
}

export async function getNotificationsForUser(userId: string, limit = 20) {
  const [items, unreadCount] = await Promise.all([
    prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: limit }),
    prisma.notification.count({ where: { userId, readAt: null } }),
  ]);
  return {
    unreadCount,
    items: items.map((n) => ({ id: n.id, type: n.type, title: n.title, message: n.message, href: n.href, readAt: n.readAt?.toISOString() ?? null, createdAt: n.createdAt.toISOString() })),
  };
}

export async function getNotificationsForCurrentUser(limit = 20) {
  const user = await getCurrentUser();
  return getNotificationsForUser(user.id, limit);
}

export async function markNotificationReadForUser(userId: string, id: string) {
  await prisma.notification.updateMany({ where: { id, userId, readAt: null }, data: { readAt: new Date() } });
}

export async function markNotificationRead(id: string) {
  const user = await getCurrentUser();
  await markNotificationReadForUser(user.id, id);
}

export async function markAllNotificationsReadForUser(userId: string) {
  await prisma.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } });
}

export async function markAllNotificationsRead() {
  const user = await getCurrentUser();
  await markAllNotificationsReadForUser(user.id);
}
