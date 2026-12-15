import "server-only";

import { prisma } from "@/src/shared/db";
import { getCurrentUser } from "@/src/modules/auth/server";
import {
  getBucketName,
  getMissingStorageEnv,
  isStorageConfigured,
  makeObjectKey,
  uploadObject,
} from "./storage";

export const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
export const ALLOWED_VIDEO_TYPES = new Set(["video/mp4", "video/webm", "video/quicktime"]);
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

export type UploadMediaResult =
  | { ok: true; media: { id: string; kind: "image" | "video"; url: string; mimeType: string; sizeBytes: number; name: string } }
  | { ok: false; error: string };

function detectKind(mimeType: string): "image" | "video" | null {
  if (ALLOWED_IMAGE_TYPES.has(mimeType)) return "image";
  if (ALLOWED_VIDEO_TYPES.has(mimeType)) return "video";
  return null;
}

export function getMediaConfigStatus() {
  const configured = isStorageConfigured();
  return {
    configured,
    missing: configured ? [] : getMissingStorageEnv(),
    bucket: getBucketName(),
    maxImageBytes: MAX_IMAGE_BYTES,
    maxVideoBytes: MAX_VIDEO_BYTES,
    allowedImageTypes: Array.from(ALLOWED_IMAGE_TYPES),
    allowedVideoTypes: Array.from(ALLOWED_VIDEO_TYPES),
  };
}

export async function uploadMediaFile(file: File): Promise<UploadMediaResult> {
  const user = await getCurrentUser();

  if (!isStorageConfigured()) {
    return { ok: false, error: "Persistent media storage is not configured." };
  }

  const kind = detectKind(file.type);
  if (!kind) {
    return { ok: false, error: "Unsupported file type. Use JPG, PNG, WEBP, GIF, MP4, WEBM, or MOV." };
  }

  const max = kind === "image" ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
  if (file.size <= 0) return { ok: false, error: "File is empty." };
  if (file.size > max) {
    const limitMb = Math.round(max / (1024 * 1024));
    return { ok: false, error: `${kind === "image" ? "Image" : "Video"} exceeds the ${limitMb}MB limit.` };
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const key = makeObjectKey(user.id, file.name || `${kind}`);
  await uploadObject({ key, body: bytes, contentType: file.type });

  const url = `s3://${key}`;

  const media = await prisma.mediaFile.create({
    data: {
      ownerId: user.id,
      kind,
      url,
      mimeType: file.type,
      sizeBytes: file.size,
    },
    select: { id: true, kind: true, url: true, mimeType: true, sizeBytes: true },
  });

  return { ok: true, media: { ...media, kind, name: file.name || "upload" } };
}
