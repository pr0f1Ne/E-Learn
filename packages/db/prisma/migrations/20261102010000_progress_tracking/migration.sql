CREATE TABLE "lesson_progress" (
  "id" UUID NOT NULL,
  "enrollment_id" UUID NOT NULL,
  "lesson_id" UUID NOT NULL,
  "watched_ranges" JSONB NOT NULL DEFAULT '[]',
  "resume_position" INTEGER NOT NULL DEFAULT 0,
  "last_seq" INTEGER NOT NULL DEFAULT 0,
  "last_media_at" TIMESTAMPTZ,
  "completed_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL,
  CONSTRAINT "lesson_progress_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "lesson_progress_resume_nonnegative" CHECK ("resume_position" >= 0),
  CONSTRAINT "lesson_progress_seq_nonnegative" CHECK ("last_seq" >= 0)
);
CREATE UNIQUE INDEX "lesson_progress_enrollment_id_lesson_id_key" ON "lesson_progress"("enrollment_id", "lesson_id");
CREATE INDEX "lesson_progress_enrollment_id_completed_at_idx" ON "lesson_progress"("enrollment_id", "completed_at");
ALTER TABLE "lesson_progress" ADD CONSTRAINT "lesson_progress_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id") ON DELETE CASCADE;
ALTER TABLE "lesson_progress" ADD CONSTRAINT "lesson_progress_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE CASCADE;

CREATE TABLE "progress_events" (
  "id" UUID NOT NULL,
  "event_id" UUID NOT NULL,
  "enrollment_id" UUID NOT NULL,
  "lesson_id" UUID NOT NULL,
  "seq" INTEGER NOT NULL,
  "payload" JSONB NOT NULL DEFAULT '{}',
  "received_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "progress_events_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "progress_events_event_id_key" ON "progress_events"("event_id");
CREATE INDEX "progress_events_enrollment_id_lesson_id_seq_idx" ON "progress_events"("enrollment_id", "lesson_id", "seq");
ALTER TABLE "progress_events" ADD CONSTRAINT "progress_events_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id") ON DELETE CASCADE;
ALTER TABLE "progress_events" ADD CONSTRAINT "progress_events_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE CASCADE;
