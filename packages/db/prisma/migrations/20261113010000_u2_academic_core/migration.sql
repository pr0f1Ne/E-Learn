-- AlterTable: users (Add academic profile fields)
ALTER TABLE "users"
  ADD COLUMN "student_code" VARCHAR(32),
  ADD COLUMN "full_name" VARCHAR(160) NOT NULL DEFAULT '',
  ADD COLUMN "cohort" VARCHAR(80),
  ADD COLUMN "department" VARCHAR(160);

-- CreateIndex
CREATE UNIQUE INDEX "users_student_code_key" ON "users"("student_code");

-- CreateTable: semesters
CREATE TABLE "semesters" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" VARCHAR(32) NOT NULL,
  "name" VARCHAR(160) NOT NULL,
  "is_current" BOOLEAN NOT NULL DEFAULT false,
  "registration_open" BOOLEAN NOT NULL DEFAULT true,
  "start_date" TIMESTAMPTZ,
  "end_date" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL,

  CONSTRAINT "semesters_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "semesters_code_key" ON "semesters"("code");

-- CreateIndex
CREATE INDEX "semesters_is_current_idx" ON "semesters"("is_current");

-- AlterTable: courses (Add class section fields)
ALTER TABLE "courses"
  ADD COLUMN "course_code" VARCHAR(40) NOT NULL DEFAULT 'GEN1001_1',
  ADD COLUMN "credits" INTEGER NOT NULL DEFAULT 3,
  ADD COLUMN "max_students" INTEGER NOT NULL DEFAULT 60,
  ADD COLUMN "day_of_week" INTEGER,
  ADD COLUMN "start_period" INTEGER,
  ADD COLUMN "end_period" INTEGER,
  ADD COLUMN "room" VARCHAR(60),
  ADD COLUMN "semester_id" UUID;

-- CreateIndex
CREATE INDEX "courses_semester_id_status_idx" ON "courses"("semester_id", "status");

-- AddForeignKey
ALTER TABLE "courses" ADD CONSTRAINT "courses_semester_id_fkey"
  FOREIGN KEY ("semester_id") REFERENCES "semesters"("id") ON DELETE SET NULL ON UPDATE CASCADE;

