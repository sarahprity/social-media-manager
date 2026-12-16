"use server";

import { revalidatePath } from "next/cache";
import { startAnalyticsRefresh } from "./index";

export type RefreshAnalyticsState = { ok: boolean; message: string };

export async function refreshAnalyticsAction(_prev: RefreshAnalyticsState, formData: FormData): Promise<RefreshAnalyticsState> {
  const platform = String(formData.get("platform") ?? "").trim() || undefined;
  const result = await startAnalyticsRefresh(platform);
  revalidatePath("/analytics");
  return result;
}
