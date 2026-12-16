-- CreateTable
CREATE TABLE "user_settings" (
    "user_id" TEXT NOT NULL,
    "display_name" TEXT,
    "time_zone" TEXT NOT NULL DEFAULT 'Asia/Dhaka',
    "default_platforms" JSONB,
    "require_confirmation" BOOLEAN NOT NULL DEFAULT true,
    "auto_start_agent" BOOLEAN NOT NULL DEFAULT true,
    "notify_publish_success" BOOLEAN NOT NULL DEFAULT true,
    "notify_publish_failure" BOOLEAN NOT NULL DEFAULT true,
    "notify_schedule_changes" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_settings_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "owner_credentials" (
    "user_id" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "algorithm" TEXT NOT NULL DEFAULT 'scrypt',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "owner_credentials_pkey" PRIMARY KEY ("user_id")
);

-- AddForeignKey
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "owner_credentials" ADD CONSTRAINT "owner_credentials_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
