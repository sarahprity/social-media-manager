"use server";

import { DeleteObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { revalidatePath } from "next/cache";
import { prisma } from "@/src/shared/db";
import { getCurrentUser } from "@/src/modules/auth/server";

function env(...names: string[]): string | undefined {
  for (const name of names) { const v = process.env[name]?.trim(); if (v) return v; }
  return undefined;
}
function getS3() {
  const endpoint = env("S3_ENDPOINT", "AWS_ENDPOINT_URL_S3", "AWS_ENDPOINT_URL") || (env("NEON_S3_ENDPOINT_HOST") ? `https://${env("NEON_S3_ENDPOINT_HOST")}` : undefined);
  const region = env("S3_REGION", "AWS_REGION") || "auto";
  const accessKeyId = env("S3_ACCESS_KEY_ID", "AWS_ACCESS_KEY_ID");
  const secretAccessKey = env("S3_SECRET_ACCESS_KEY", "AWS_SECRET_ACCESS_KEY");
  const bucket = env("S3_BUCKET", "NEON_S3_BUCKET", "AWS_S3_BUCKET", "BUCKET_NAME", "AWS_BUCKET_NAME") ?? (env("AWS_ENDPOINT_URL_S3", "S3_ENDPOINT") ? "uploads" : undefined);
  if (!endpoint || !accessKeyId || !secretAccessKey || !bucket) return null;
  return { bucket, client: new S3Client({ region, endpoint, forcePathStyle: true, credentials: { accessKeyId, secretAccessKey } }) };
}

export async function deleteMediaAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  const id = String(formData.get("mediaId") ?? "");
  if (!id) return;
  const media = await prisma.mediaFile.findFirst({ where: { id, ownerId: user.id }, select: { id: true, postId: true, url: true } });
  if (!media) return;
  if (media.postId) return; // safe delete: do not delete media attached to posts

  const key = media.url.startsWith("s3://") ? media.url.slice("s3://".length) : null;
  const s3 = getS3();
  if (key && s3) {
    try { await s3.client.send(new DeleteObjectCommand({ Bucket: s3.bucket, Key: key })); } catch { /* keep DB record if object delete fails */ return; }
  }
  await prisma.mediaFile.delete({ where: { id: media.id } }).catch(() => {});
  revalidatePath("/media");
  revalidatePath("/");
}
