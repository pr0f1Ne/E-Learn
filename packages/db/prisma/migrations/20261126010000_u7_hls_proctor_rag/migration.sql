-- CreateEnum
CREATE TYPE "ProctorEventType" AS ENUM ('TAB_HIDDEN', 'WINDOW_BLUR', 'FULLSCREEN_EXIT', 'COPY_PASTE_BLOCKED', 'DEVTOOLS_SHORTCUT');

-- AlterTable: MediaAsset HLS fields
ALTER TABLE "media_assets" ADD COLUMN "hls_manifest_key" VARCHAR(512);
ALTER TABLE "media_assets" ADD COLUMN "hls_variants" JSONB NOT NULL DEFAULT '[]';

-- AlterTable: Quiz Anti-Cheat settings
ALTER TABLE "quizzes" ADD COLUMN "shuffle_questions" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "quizzes" ADD COLUMN "shuffle_options" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "quizzes" ADD COLUMN "require_fullscreen" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "quizzes" ADD COLUMN "max_violations" INTEGER NOT NULL DEFAULT 3;

-- AlterTable: QuizAttempt Anti-Cheat tracking
ALTER TABLE "quiz_attempts" ADD COLUMN "violation_count" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "quiz_attempts" ADD COLUMN "auto_submitted_by_anti_cheat" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable: QuizProctorEvent
CREATE TABLE "quiz_proctor_events" (
    "id" UUID NOT NULL,
    "attempt_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "event_type" "ProctorEventType" NOT NULL,
    "details" VARCHAR(300) NOT NULL DEFAULT '',
    "occurred_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quiz_proctor_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable: CourseKnowledgeChunk (AI RAG)
CREATE TABLE "course_knowledge_chunks" (
    "id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "lesson_id" UUID,
    "source_title" VARCHAR(240) NOT NULL,
    "source_type" VARCHAR(40) NOT NULL DEFAULT 'PDF_SYLLABUS',
    "page_number" INTEGER,
    "chunk_index" INTEGER NOT NULL DEFAULT 0,
    "content" TEXT NOT NULL,
    "keywords" JSONB NOT NULL DEFAULT '[]',
    "embedding" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "course_knowledge_chunks_pkey" PRIMARY KEY ("id")
);

-- CreateTable: AiTutorChat
CREATE TABLE "ai_tutor_chats" (
    "id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "question" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "citations" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_tutor_chats_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "quiz_proctor_events_attempt_id_occurred_at_idx" ON "quiz_proctor_events"("attempt_id", "occurred_at");

-- CreateIndex
CREATE INDEX "course_knowledge_chunks_course_id_source_type_idx" ON "course_knowledge_chunks"("course_id", "source_type");

-- CreateIndex
CREATE INDEX "ai_tutor_chats_course_id_user_id_created_at_idx" ON "ai_tutor_chats"("course_id", "user_id", "created_at");

-- AddForeignKey
ALTER TABLE "quiz_proctor_events" ADD CONSTRAINT "quiz_proctor_events_attempt_id_fkey" FOREIGN KEY ("attempt_id") REFERENCES "quiz_attempts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quiz_proctor_events" ADD CONSTRAINT "quiz_proctor_events_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_knowledge_chunks" ADD CONSTRAINT "course_knowledge_chunks_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_tutor_chats" ADD CONSTRAINT "ai_tutor_chats_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_tutor_chats" ADD CONSTRAINT "ai_tutor_chats_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
