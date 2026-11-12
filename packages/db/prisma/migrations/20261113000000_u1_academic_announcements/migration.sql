-- CreateEnum
CREATE TYPE "AnnouncementCategory" AS ENUM ('HOC_VU', 'LICH_THI', 'DANG_KY_HOC', 'THONG_BAO_CHUNG');

-- CreateTable
CREATE TABLE "academic_announcements" (
    "id" UUID NOT NULL,
    "title" VARCHAR(240) NOT NULL,
    "summary" VARCHAR(500) NOT NULL DEFAULT '',
    "content" TEXT NOT NULL,
    "category" "AnnouncementCategory" NOT NULL DEFAULT 'THONG_BAO_CHUNG',
    "pinned" BOOLEAN NOT NULL DEFAULT false,
    "published_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "author_id" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "academic_announcements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "academic_announcements_pinned_published_at_idx" ON "academic_announcements"("pinned", "published_at");

-- CreateIndex
CREATE INDEX "academic_announcements_category_published_at_idx" ON "academic_announcements"("category", "published_at");

-- AddForeignKey
ALTER TABLE "academic_announcements" ADD CONSTRAINT "academic_announcements_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

