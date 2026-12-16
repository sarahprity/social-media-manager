-- CreateTable
CREATE TABLE "analytics_snapshots" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "social_account_id" TEXT,
    "post_id" TEXT,
    "publishing_job_id" TEXT,
    "platform" "Platform" NOT NULL,
    "captured_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "likes" INTEGER,
    "comments" INTEGER,
    "shares" INTEGER,
    "views" INTEGER,
    "engagement_rate" DOUBLE PRECISION,
    "status" TEXT NOT NULL DEFAULT 'collected',
    "source" TEXT NOT NULL DEFAULT 'browser_agent',
    "message" TEXT,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "analytics_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "analytics_snapshots_user_id_captured_at_idx" ON "analytics_snapshots"("user_id", "captured_at");

-- CreateIndex
CREATE INDEX "analytics_snapshots_social_account_id_idx" ON "analytics_snapshots"("social_account_id");

-- CreateIndex
CREATE INDEX "analytics_snapshots_post_id_idx" ON "analytics_snapshots"("post_id");

-- CreateIndex
CREATE INDEX "analytics_snapshots_publishing_job_id_idx" ON "analytics_snapshots"("publishing_job_id");

-- CreateIndex
CREATE INDEX "analytics_snapshots_platform_captured_at_idx" ON "analytics_snapshots"("platform", "captured_at");

-- AddForeignKey
ALTER TABLE "analytics_snapshots" ADD CONSTRAINT "analytics_snapshots_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "analytics_snapshots" ADD CONSTRAINT "analytics_snapshots_social_account_id_fkey" FOREIGN KEY ("social_account_id") REFERENCES "social_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "analytics_snapshots" ADD CONSTRAINT "analytics_snapshots_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "analytics_snapshots" ADD CONSTRAINT "analytics_snapshots_publishing_job_id_fkey" FOREIGN KEY ("publishing_job_id") REFERENCES "publishing_jobs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
