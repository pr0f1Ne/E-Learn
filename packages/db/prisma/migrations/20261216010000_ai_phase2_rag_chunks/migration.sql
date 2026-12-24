-- Ensure pgvector extension is enabled when available
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS vector;
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'pgvector extension not available; vector column will be skipped if unsupported';
END $$;

-- CreateTable
CREATE TABLE "ai_document_chunks" (
    "id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "media_asset_id" UUID NOT NULL,
    "title" VARCHAR(240) NOT NULL,
    "page_number" INTEGER NOT NULL DEFAULT 1,
    "chunk_index" INTEGER NOT NULL DEFAULT 0,
    "content" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_document_chunks_pkey" PRIMARY KEY ("id")
);

-- Add vector(768) column + HNSW index when pgvector is installed
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'vector') THEN
    ALTER TABLE "ai_document_chunks" ADD COLUMN "embedding" vector(768);
    CREATE INDEX "ai_document_chunks_embedding_hnsw_idx"
      ON "ai_document_chunks" USING hnsw ("embedding" vector_cosine_ops);
  END IF;
END $$;

-- CreateIndex
CREATE UNIQUE INDEX "ai_document_chunks_media_asset_id_page_number_chunk_index_key"
  ON "ai_document_chunks"("media_asset_id", "page_number", "chunk_index");

-- CreateIndex
CREATE INDEX "ai_document_chunks_course_id_media_asset_id_idx"
  ON "ai_document_chunks"("course_id", "media_asset_id");

-- AddForeignKey
ALTER TABLE "ai_document_chunks"
  ADD CONSTRAINT "ai_document_chunks_course_id_fkey"
  FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_document_chunks"
  ADD CONSTRAINT "ai_document_chunks_media_asset_id_fkey"
  FOREIGN KEY ("media_asset_id") REFERENCES "media_assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
