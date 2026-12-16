import "server-only";

import { S3Client, PutObjectCommand, GetObjectCommand, HeadBucketCommand } from "@aws-sdk/client-s3";
import { randomUUID } from "node:crypto";

export type StorageConfig = {
  bucket: string;
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBaseUrl?: string;
};

function env(...names: string[]): string | undefined {
  for (const name of names) {
    const v = process.env[name]?.trim();
    if (v) return v;
  }
  return undefined;
}

export function getStorageConfig(): StorageConfig | null {
  const bucket = env("S3_BUCKET", "NEON_S3_BUCKET", "AWS_S3_BUCKET", "BUCKET_NAME") ?? (env("AWS_ENDPOINT_URL_S3") ? "uploads" : undefined);
  const endpoint = env("S3_ENDPOINT", "AWS_ENDPOINT_URL_S3", "AWS_ENDPOINT_URL");
  const accessKeyId = env("S3_ACCESS_KEY_ID", "AWS_ACCESS_KEY_ID");
  const secretAccessKey = env("S3_SECRET_ACCESS_KEY", "AWS_SECRET_ACCESS_KEY");
  const region = env("S3_REGION", "AWS_REGION") || "auto";
  const publicBaseUrl = env("S3_PUBLIC_BASE_URL");
  if (!bucket || !endpoint || !accessKeyId || !secretAccessKey) return null;
  return { bucket, endpoint, region, accessKeyId, secretAccessKey, publicBaseUrl };
}

export function isStorageConfigured(): boolean {
  return getStorageConfig() !== null;
}

export function getMissingStorageEnv(): string[] {
  const missing: string[] = [];
  if (!env("S3_BUCKET", "NEON_S3_BUCKET", "AWS_S3_BUCKET", "BUCKET_NAME") && !env("AWS_ENDPOINT_URL_S3")) missing.push("S3_BUCKET (or BUCKET_NAME)");
  if (!env("S3_ENDPOINT", "AWS_ENDPOINT_URL_S3", "AWS_ENDPOINT_URL")) missing.push("S3_ENDPOINT (or AWS_ENDPOINT_URL_S3)");
  if (!env("S3_ACCESS_KEY_ID", "AWS_ACCESS_KEY_ID")) missing.push("S3_ACCESS_KEY_ID (or AWS_ACCESS_KEY_ID)");
  if (!env("S3_SECRET_ACCESS_KEY", "AWS_SECRET_ACCESS_KEY")) missing.push("S3_SECRET_ACCESS_KEY (or AWS_SECRET_ACCESS_KEY)");
  return missing;
}

let cachedKey: string | null = null;
let cached: S3Client | null = null;
function getClient(config: StorageConfig): S3Client {
  const key = JSON.stringify([config.endpoint, config.region, config.accessKeyId, config.bucket]);
  if (cached && cachedKey === key) return cached;
  cachedKey = key;
  cached = new S3Client({
    region: config.region,
    endpoint: config.endpoint,
    forcePathStyle: true,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
  return cached;
}

export async function checkStorageConnection(): Promise<void> {
  const config = getStorageConfig();
  if (!config) throw new Error("Storage is not configured.");
  const client = getClient(config);
  await client.send(new HeadBucketCommand({ Bucket: config.bucket }));
}

export function makeObjectKey(ownerId: string, filename: string): string {
  const safe = filename.replace(/[^a-zA-Z0-9._-]+/g, "-").slice(0, 80) || "file";
  return `owners/${ownerId}/${randomUUID()}-${safe}`;
}

export async function uploadObject(args: {
  key: string;
  body: Buffer;
  contentType: string;
}): Promise<{ key: string }> {
  const config = getStorageConfig();
  if (!config) {
    throw new Error("Storage is not configured.");
  }
  const client = getClient(config);
  await client.send(
    new PutObjectCommand({
      Bucket: config.bucket,
      Key: args.key,
      Body: args.body,
      ContentType: args.contentType,
    }),
  );
  return { key: args.key };
}

export async function getObjectBuffer(key: string): Promise<Buffer> {
  const config = getStorageConfig();
  if (!config) throw new Error("Storage is not configured.");
  const client = getClient(config);
  const res = await client.send(new GetObjectCommand({ Bucket: config.bucket, Key: key }));
  const bytes = await res.Body?.transformToByteArray();
  if (!bytes) throw new Error("Empty object body.");
  return Buffer.from(bytes);
}

export function getPublicUrlForKey(key: string): string | null {
  const config = getStorageConfig();
  if (!config?.publicBaseUrl) return null;
  return `${config.publicBaseUrl.replace(/\/$/, "")}/${key}`;
}

export function getBucketName(): string | null {
  return getStorageConfig()?.bucket ?? null;
}
