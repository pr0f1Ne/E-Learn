-- I1 adds foreign keys to users, so the user schema must exist before I1.
-- Databases that already ran initial_user have this schema.
DO $$
BEGIN
    IF to_regclass('"users"') IS NULL THEN
        CREATE TYPE "UserRole" AS ENUM ('STUDENT', 'INSTRUCTOR', 'ADMIN');
        CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'LOCKED');

        CREATE TABLE "users" (
            "id" UUID NOT NULL,
            "email" VARCHAR(320) NOT NULL,
            "password_hash" TEXT NOT NULL,
            "role" "UserRole" NOT NULL DEFAULT 'STUDENT',
            "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
            "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "updated_at" TIMESTAMPTZ NOT NULL,
            CONSTRAINT "users_pkey" PRIMARY KEY ("id")
        );

        CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
    END IF;
END
$$;
