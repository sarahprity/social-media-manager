"use server";

import { revalidatePath } from "next/cache";
import { createPublishingJobsForPost, schedulePublishingJobsForPost, cancelScheduledJobForUser } from "./jobs";
import { type Platform } from "@/src/modules/social-accounts";

export type PublishPostState = { ok: boolean; message: string; jobId?: string };

const PLATFORMS: Platform[] = ["facebook", "x", "tiktok", "instagram", "linkedin", "youtube"];
function parsePlatforms(values: FormDataEntryValue[]): Platform[] {
  const set = new Set<Platform>();
  for (const value of values) {
    if (typeof value === "string" && PLATFORMS.includes(value as Platform)) set.add(value as Platform);
  }
  return Array.from(set);
}

export async function publishPostAction(_prev: PublishPostState, formData: FormData): Promise<PublishPostState> {
  try {
    const postId = String(formData.get("postId") ?? "");
    const platforms = parsePlatforms(formData.getAll("platforms"));
    const confirm = formData.get("confirm") === "yes";
    if (!postId) return { ok: false, message: "Missing post." };

    const result = await createPublishingJobsForPost({ postId, platforms, confirm });
    revalidatePath("/");
    revalidatePath("/accounts");
    return { ok: result.ok, message: result.message, jobId: result.results.find((r) => r.jobId)?.jobId };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Could not start publishing job." };
  }
}

export async function schedulePostAction(_prev: PublishPostState, formData: FormData): Promise<PublishPostState> {
  try {
    const postId = String(formData.get("postId") ?? "");
    const platforms = parsePlatforms(formData.getAll("platforms"));
    const confirm = formData.get("confirm") === "yes";
    const scheduledForLocal = String(formData.get("scheduledForLocal") ?? "");
    const timeZone = String(formData.get("timeZone") ?? "");
    if (!postId) return { ok: false, message: "Missing post." };
    const result = await schedulePublishingJobsForPost({ postId, platforms, scheduledForLocal, timeZone, confirm });
    revalidatePath("/");
    revalidatePath("/accounts");
    return { ok: result.ok, message: result.message, jobId: result.results.find((r) => r.jobId)?.jobId };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Could not schedule post." };
  }
}

export async function cancelScheduledJobAction(_prev: PublishPostState, formData: FormData): Promise<PublishPostState> {
  try {
    const jobId = String(formData.get("jobId") ?? "");
    if (!jobId) return { ok: false, message: "Missing job." };
    const result = await cancelScheduledJobForUser(jobId);
    revalidatePath("/");
    revalidatePath("/accounts");
    return result;
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Could not cancel scheduled job." };
  }
}
