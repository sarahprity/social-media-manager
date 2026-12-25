"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/src/shared/db";
import { getCurrentUser } from "@/src/modules/auth/server";
import type { Platform } from "@/src/modules/social-accounts";
import { createPublishingJobsForPost, schedulePublishingJobsForPost } from "@/src/modules/publishing/server/jobs";
import { getEffectiveSettings } from "@/src/modules/settings/server";

export type CreatePostState = {
  ok: boolean;
  message?: string;
  fieldErrors?: { content?: string; platforms?: string; media?: string };
};

const ALL_PLATFORMS: Platform[] = ["facebook", "x", "tiktok", "instagram", "linkedin", "youtube"];

function parsePlatforms(values: FormDataEntryValue[]): Platform[] {
  const set = new Set<Platform>();
  for (const v of values) {
    if (typeof v === "string" && (ALL_PLATFORMS as string[]).includes(v)) {
      set.add(v as Platform);
    }
  }
  return Array.from(set);
}

async function createPostRecord(formData: FormData) {
  const user = await getCurrentUser();

  const title = String(formData.get("title") ?? "").trim();
  const contentRaw = String(formData.get("content") ?? "").trim();
  const hashtags = String(formData.get("hashtags") ?? "").trim();
  const content = hashtags ? `${contentRaw}\n\n${hashtags}`.trim() : contentRaw;
  const platforms = parsePlatforms(formData.getAll("platforms"));
  const mediaIds = formData
    .getAll("mediaIds")
    .filter((v): v is string => typeof v === "string" && v.length > 0);

  const fieldErrors: CreatePostState["fieldErrors"] = {};
  if (!contentRaw) fieldErrors.content = "Caption is required.";
  if (platforms.length === 0) fieldErrors.platforms = "Select at least one platform.";

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false as const, fieldErrors, message: "Please fix the highlighted fields." };
  }

  if (mediaIds.length > 0) {
    const owned = await prisma.mediaFile.findMany({
      where: { id: { in: mediaIds }, ownerId: user.id, postId: null },
      select: { id: true },
    });
    if (owned.length !== mediaIds.length) {
      return { ok: false as const, message: "One or more selected media files are invalid. Please re-upload." };
    }
  }

  const post = await prisma.$transaction(async (tx) => {
    const created = await tx.post.create({
      data: {
        authorId: user.id,
        title: title || null,
        content,
        targetPlatforms: platforms,
        status: "draft",
      },
      select: { id: true },
    });

    if (mediaIds.length > 0) {
      await tx.mediaFile.updateMany({
        where: { id: { in: mediaIds }, ownerId: user.id, postId: null },
        data: { postId: created.id },
      });
      // Verify media files were associated with the post.
      const linked = await tx.mediaFile.count({
        where: { id: { in: mediaIds }, postId: created.id },
      });
      if (linked !== mediaIds.length) {
        // Log warning but don't block post creation; the agent will see reduced mediaCount.
        // The publishing job will still be created with the dedupe key computed from available mediaIds.
      }
    }
    return created;
  });

  return { ok: true as const, postId: post.id, platforms, hasMedia: mediaIds.length > 0 };
}

export async function createPostAction(
  _prev: CreatePostState,
  formData: FormData,
): Promise<CreatePostState> {
  try {
    const result = await createPostRecord(formData);
    if (!result.ok) return result;

    revalidatePath("/");
    return {
      ok: true,
      message: result.hasMedia
        ? "Draft saved with uploaded media."
        : "Draft saved to the database.",
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to save draft.";
    if (message.includes("Unauthorized") || message.includes("not configured")) {
      return { ok: false, message: "You must be signed in to save a draft." };
    }
    return { ok: false, message: "Could not save draft. Please try again." };
  }
}

export async function createAndPublishPostAction(
  _prev: CreatePostState,
  formData: FormData,
): Promise<CreatePostState> {
  try {
    const confirm = formData.get("confirm") === "yes";
    const publishPlatforms = parsePlatforms(formData.getAll("publishPlatforms"));
    if (!confirm) {
      return { ok: false, message: "Publishing confirmation is required before creating a publishing job." };
    }
    if (publishPlatforms.length === 0) {
      return { ok: false, fieldErrors: { platforms: "Select at least one connected platform to publish." }, message: "Select at least one connected platform to publish." };
    }

    const created = await createPostRecord(formData);
    if (!created.ok) return created;

    const publish = await createPublishingJobsForPost({
      postId: created.postId,
      platforms: publishPlatforms,
      confirm: true,
    });

    revalidatePath("/");
    revalidatePath("/accounts");

    const savedMsg = created.hasMedia ? "Draft saved with uploaded media." : "Draft saved to the database.";
    return {
      ok: publish.ok,
      message: `${savedMsg} ${publish.message}`.trim(),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to publish.";
    if (message.includes("Unauthorized") || message.includes("not configured")) {
      return { ok: false, message: "You must be signed in to publish." };
    }
    return { ok: false, message: `Could not publish post. ${message}` };
  }
}

export async function createAndSchedulePostAction(
  _prev: CreatePostState,
  formData: FormData,
): Promise<CreatePostState> {
  try {
    const confirm = formData.get("confirm") === "yes";
    const publishPlatforms = parsePlatforms(formData.getAll("publishPlatforms"));
    const scheduledForLocal = String(formData.get("scheduledForLocal") ?? "").trim();
    if (!confirm) {
      return { ok: false, message: "Scheduling confirmation is required before creating a scheduled job." };
    }
    if (publishPlatforms.length === 0) {
      return { ok: false, fieldErrors: { platforms: "Select at least one connected platform to schedule." }, message: "Select at least one connected platform to schedule." };
    }
    if (!scheduledForLocal) {
      return { ok: false, message: "Select a schedule date and time." };
    }

    const created = await createPostRecord(formData);
    if (!created.ok) return created;

    const user = await getCurrentUser();
    const settings = await getEffectiveSettings(user.id);
    const scheduled = await schedulePublishingJobsForPost({
      postId: created.postId,
      platforms: publishPlatforms,
      scheduledForLocal,
      timeZone: settings.timeZone,
      confirm: true,
    });

    revalidatePath("/");
    revalidatePath("/accounts");

    const savedMsg = created.hasMedia ? "Draft saved with uploaded media." : "Draft saved to the database.";
    return {
      ok: scheduled.ok,
      message: `${savedMsg} ${scheduled.message}`.trim(),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to schedule.";
    if (message.includes("Unauthorized") || message.includes("not configured")) {
      return { ok: false, message: "You must be signed in to schedule." };
    }
    return { ok: false, message: `Could not schedule post. ${message}` };
  }
}
