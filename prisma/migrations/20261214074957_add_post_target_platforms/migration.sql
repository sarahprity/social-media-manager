-- AlterTable
ALTER TABLE "posts" ADD COLUMN     "target_platforms" "Platform"[] DEFAULT ARRAY[]::"Platform"[];
