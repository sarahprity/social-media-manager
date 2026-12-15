-- AlterEnum
ALTER TYPE "PublishingJobStatus" ADD VALUE IF NOT EXISTS 'action_required';

-- AlterTable
ALTER TABLE "publishing_jobs" ADD COLUMN "publish_url" TEXT;
ALTER TABLE "publishing_jobs" ADD COLUMN "dedupe_key" TEXT;

-- Backfill existing rows (if any) with a stable unique value
UPDATE "publishing_jobs" SET "dedupe_key" = 'legacy-' || "id" WHERE "dedupe_key" IS NULL;

-- Enforce required + unique
ALTER TABLE "publishing_jobs" ALTER COLUMN "dedupe_key" SET NOT NULL;
CREATE UNIQUE INDEX "publishing_jobs_dedupe_key_key" ON "publishing_jobs"("dedupe_key");
