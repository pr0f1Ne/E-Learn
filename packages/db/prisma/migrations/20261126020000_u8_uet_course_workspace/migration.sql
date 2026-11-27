-- AlterTable: Course outcomes
ALTER TABLE "courses" ADD COLUMN "outcomes" JSONB NOT NULL DEFAULT '[]';

-- CreateTable: CourseAnnouncement
CREATE TABLE "course_announcements" (
    "id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "title" VARCHAR(240) NOT NULL,
    "content" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "course_announcements_pkey" PRIMARY KEY ("id")
);

-- CreateTable: CourseAnnouncementReply
CREATE TABLE "course_announcement_replies" (
    "id" UUID NOT NULL,
    "announcement_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "content" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "course_announcement_replies_pkey" PRIMARY KEY ("id")
);

-- CreateTable: CourseDiscussion
CREATE TABLE "course_discussions" (
    "id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "title" VARCHAR(240) NOT NULL,
    "content" TEXT NOT NULL,
    "pinned" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "course_discussions_pkey" PRIMARY KEY ("id")
);

-- CreateTable: CourseDiscussionPost
CREATE TABLE "course_discussion_posts" (
    "id" UUID NOT NULL,
    "discussion_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "content" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "course_discussion_posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable: CourseModuleLink
CREATE TABLE "course_module_links" (
    "id" UUID NOT NULL,
    "module_id" UUID NOT NULL,
    "title" VARCHAR(240) NOT NULL,
    "url" VARCHAR(1000) NOT NULL,
    "category" VARCHAR(40) NOT NULL DEFAULT 'EXTERNAL_LINK',
    "position" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "course_module_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable: StudentCourseNote
CREATE TABLE "student_course_notes" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "content" TEXT NOT NULL DEFAULT '',
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "student_course_notes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "course_announcements_course_id_created_at_idx" ON "course_announcements"("course_id", "created_at");
CREATE INDEX "course_announcement_replies_announcement_id_created_at_idx" ON "course_announcement_replies"("announcement_id", "created_at");
CREATE INDEX "course_discussions_course_id_pinned_created_at_idx" ON "course_discussions"("course_id", "pinned", "created_at");
CREATE INDEX "course_discussion_posts_discussion_id_created_at_idx" ON "course_discussion_posts"("discussion_id", "created_at");
CREATE INDEX "course_module_links_module_id_position_idx" ON "course_module_links"("module_id", "position");
CREATE UNIQUE INDEX "student_course_notes_user_id_course_id_key" ON "student_course_notes"("user_id", "course_id");

-- AddForeignKey
ALTER TABLE "course_announcements" ADD CONSTRAINT "course_announcements_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "course_announcements" ADD CONSTRAINT "course_announcements_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "course_announcement_replies" ADD CONSTRAINT "course_announcement_replies_announcement_id_fkey" FOREIGN KEY ("announcement_id") REFERENCES "course_announcements"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "course_announcement_replies" ADD CONSTRAINT "course_announcement_replies_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "course_discussions" ADD CONSTRAINT "course_discussions_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "course_discussions" ADD CONSTRAINT "course_discussions_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "course_discussion_posts" ADD CONSTRAINT "course_discussion_posts_discussion_id_fkey" FOREIGN KEY ("discussion_id") REFERENCES "course_discussions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "course_discussion_posts" ADD CONSTRAINT "course_discussion_posts_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "course_module_links" ADD CONSTRAINT "course_module_links_module_id_fkey" FOREIGN KEY ("module_id") REFERENCES "course_modules"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "student_course_notes" ADD CONSTRAINT "student_course_notes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "student_course_notes" ADD CONSTRAINT "student_course_notes_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
