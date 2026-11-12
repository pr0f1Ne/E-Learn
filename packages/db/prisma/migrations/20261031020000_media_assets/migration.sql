CREATE TYPE "MediaStatus" AS ENUM ('QUARANTINED', 'PROCESSING', 'READY', 'FAILED');
CREATE TYPE "MediaKind" AS ENUM ('VIDEO', 'PDF');
CREATE TABLE "media_assets" (
  "id" UUID NOT NULL,
  "owner_id" UUID NOT NULL,
  "course_id" UUID NOT NULL,
  "object_key" VARCHAR(512) NOT NULL,
  "kind" "MediaKind" NOT NULL,
  "status" "MediaStatus" NOT NULL DEFAULT 'QUARANTINED',
  "size_bytes" BIGINT NOT NULL,
  "mime_type" VARCHAR(100) NOT NULL,
  "checksum" VARCHAR(64),
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL,
  CONSTRAINT "media_assets_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "media_assets_size_positive" CHECK ("size_bytes" > 0),
  CONSTRAINT "media_assets_checksum_sha256" CHECK ("checksum" IS NULL OR "checksum" ~ '^[0-9a-f]{64}$')
);
CREATE UNIQUE INDEX "media_assets_object_key_key" ON "media_assets"("object_key");
CREATE INDEX "media_assets_course_id_status_idx" ON "media_assets"("course_id", "status");
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "lesson_versions" ADD COLUMN "media_asset_id" UUID;
ALTER TABLE "lesson_versions" ADD CONSTRAINT "lesson_versions_media_asset_id_fkey" FOREIGN KEY ("media_asset_id") REFERENCES "media_assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE TABLE "outbox_events" (
  "id" UUID NOT NULL,
  "type" VARCHAR(120) NOT NULL,
  "aggregate_id" UUID NOT NULL,
  "payload" JSONB NOT NULL DEFAULT '{}',
  "occurred_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "published_at" TIMESTAMPTZ,
  "processed_at" TIMESTAMPTZ,
  CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "outbox_events_published_at_occurred_at_idx" ON "outbox_events"("published_at", "occurred_at");
CREATE INDEX "outbox_events_type_processed_at_idx" ON "outbox_events"("type", "processed_at");
