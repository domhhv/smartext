CREATE TYPE "public"."file_source_type" AS ENUM ('notion');

ALTER TABLE "public"."files"
ADD COLUMN "source_type" "public"."file_source_type",
ADD COLUMN "source_id" TEXT,
ADD COLUMN "source_updated_at" TIMESTAMPTZ,
ADD COLUMN "source_synced_content" TEXT;

ALTER TABLE "public"."files" ADD CONSTRAINT "files_source_check"
CHECK (("source_type" IS NULL) = ("source_id" IS NULL));

ALTER TABLE "public"."files" ADD CONSTRAINT "files_user_id_source_type_source_id_key"
UNIQUE ("user_id", "source_type", "source_id");
