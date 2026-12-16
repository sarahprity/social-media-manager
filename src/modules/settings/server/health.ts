import "server-only";

import { prisma } from "@/src/shared/db";
import { checkLocalPublishingAgent } from "@/src/modules/publishing/server/agent-check";
import { checkStorageConnection, getMissingStorageEnv, isStorageConfigured } from "@/src/modules/media/server/storage";
import type { HealthStatus } from "../types";

function failed(message: string, details?: string[]): HealthStatus {
  return { ok: false, message, checkedAt: new Date().toISOString(), details };
}

function succeeded(message: string): HealthStatus {
  return { ok: true, message, checkedAt: new Date().toISOString() };
}

async function databaseHealth(): Promise<HealthStatus> {
  try {
    await prisma.$queryRaw`SELECT 1 AS ok`;
    return succeeded("PostgreSQL connection and query succeeded.");
  } catch {
    return failed("PostgreSQL connection could not be verified. The app may be running without database access.");
  }
}

async function storageHealth(): Promise<HealthStatus> {
  const checkedAt = new Date().toISOString();
  if (!isStorageConfigured()) {
    return { ok: false, message: "Object storage is not configured. Uploads and downloads are unavailable.", checkedAt, details: getMissingStorageEnv() };
  }
  try {
    await Promise.race([
      checkStorageConnection(),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), 5000)),
    ]);
    return succeeded("Object storage bucket responded successfully.");
  } catch {
    return { ok: false, message: "Object storage is configured but the bucket did not respond. Check the storage service and its configuration.", checkedAt };
  }
}

export function getSettingsHealth(): { database: Promise<HealthStatus>; storage: Promise<HealthStatus>; agent: HealthStatus } {
  const agentCheck = checkLocalPublishingAgent();
  return {
    database: databaseHealth(),
    storage: storageHealth(),
    agent: {
      ok: agentCheck.ok,
      message: agentCheck.message,
      checkedAt: new Date().toISOString(),
    },
  };
}
