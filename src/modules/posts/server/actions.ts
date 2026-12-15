"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/src/shared/db";
import { getCurrentUser } from "@/src/modules/auth/server";
import type { Platform } from "@/src/modules/social-accounts";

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

export async function createPostAction(
  _prev: CreatePostState,
  formData: FormData,
): Promise<CreatePostState> {
  try {
    const user = await getCurrentUser();

    const title = String(formData.get("title") ?? "").trim();
    const content = String(formData.get("content") ?? "").trim();
    const platforms = parsePlatforms(formData.getAll("platforms"));
    const mediaIds = formData
      .getAll("mediaIds")
      .filter((v): v is string => typeof v === "string" && v.length > 0);

    const fieldErrors: CreatePostState["fieldErrors"] = {};
    if (!content) fieldErrors.content = "Caption is required.";
    if (platforms.length === 0) fieldErrors.platforms = "Select at least one platform.";

    if (Object.keys(fieldErrors).length > 0) {
      return { ok: false, fieldErrors, message: "Please fix the highlighted fields." };
    }

    if (mediaIds.length > 0) {
      const owned = await prisma.mediaFile.findMany({
        where: { id: { in: mediaIds }, ownerId: user.id, postId: null },
        select: { id: true },
      });
      if (owned.length !== mediaIds.length) {
        return { ok: false, message: "One or more selected media files are invalid. Please re-upload." };
      }
    }

    await prisma.$transaction(async (tx) => {
      const post = await tx.post.create({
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
          data: { postId: post.id },
        });
      }
    });

    revalidatePath("/");
    return {
      ok: true,
      message: mediaIds.length > 0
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
