"use server";
import { revalidatePath } from "next/cache";
import { markAllNotificationsRead, markNotificationRead } from "./index";

export async function markNotificationReadAction(id: string): Promise<void> {
  await markNotificationRead(id);
  revalidatePath("/");
}

export async function markAllNotificationsReadAction(): Promise<void> {
  await markAllNotificationsRead();
  revalidatePath("/");
}
