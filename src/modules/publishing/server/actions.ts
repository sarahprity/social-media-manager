"use server";

import { revalidatePath } from "next/cache";
import { createPublishingJobForPost } from "./jobs";
import { getPlatformLabel, type Platform } from "@/src/modules/social-accounts";

export type PublishPostState = { ok: boolean; message: string; jobId?: string };

const PLATFORMS: Platform[] = ["facebook", "x", "tiktok", "instagram", "linkedin", "youtube"];

function parsePlatform(value: FormDataEntryValue | null): Platform {
  if (typeof value !== "string" || !PLATFORMS.includes(value as Platform)) {
    throw new Error("Invalid platform.");
  }
  return value as Platform;
}

export async function publishPostAction(_prev: PublishPostState, formData: FormData): Promise<PublishPostState> {
  try {
    const postId = String(formData.get("postId") ?? "");
    const platform = parsePlatform(formData.get("platform"));
    const confirm = formData.get("confirm") === "yes";
    if (!postId) return { ok: false, message: "Missing post." };

    const result = await createPublishingJobForPost({ postId, platform, confirm });
    revalidatePath("/");
    revalidatePath("/accounts");
    return result;
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : `Could not start ${getPlatformLabel("facebook")} publish job.` };
  }
}
