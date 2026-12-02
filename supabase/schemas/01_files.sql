-- Files Table Schema and RLS Policies
-- A file is either a document ("file") or a "folder". Self-referencing adjacency list:
-- parent_id NULL means the file is at the root; only folders can be parents.

CREATE TYPE "file_type" AS ENUM ('file', 'folder');

-- External service a file was imported from; add a value per new import source
CREATE TYPE "file_source_type" AS ENUM ('notion');

-- Table Definition
CREATE TABLE "files" (
    "id" UUID PRIMARY KEY DEFAULT "gen_random_uuid"(),
    "user_id" TEXT NOT NULL DEFAULT "auth"."jwt"() ->> 'sub', -- noqa: CV10
    "type" "file_type" NOT NULL DEFAULT 'file', -- noqa: CV10
    "name" TEXT,
    "description" TEXT,
    "content" JSONB,
    "parent_id" UUID REFERENCES "files" ("id") ON DELETE CASCADE,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
    "updated_at" TIMESTAMPTZ,
    "source_type" "file_source_type",
    "source_id" TEXT,
    "source_updated_at" TIMESTAMPTZ,
    "source_synced_content" TEXT,
    CONSTRAINT "files_folder_name_check" CHECK ("type" = 'file' OR "name" IS NOT NULL), -- noqa: CV10
    CONSTRAINT "files_source_check" CHECK (("source_type" IS NULL) = ("source_id" IS NULL)),
    CONSTRAINT "files_user_id_source_type_source_id_key" UNIQUE ("user_id", "source_type", "source_id")
);

-- Indexes for child lookups and per-user filtering
CREATE INDEX "files_parent_id_idx" ON "files" ("parent_id"); -- noqa: PG01

CREATE INDEX "files_user_id_idx" ON "files" ("user_id"); -- noqa: PG01

-- Row Level Security Policies
ALTER TABLE "files" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "User can view their own files"
ON "public"."files"
FOR SELECT
TO "authenticated"
USING (
    ((SELECT "auth"."jwt"() ->> 'sub') = ("user_id")::TEXT) -- noqa: CV10
);

CREATE POLICY "Users must insert their own files"
ON "public"."files"
AS PERMISSIVE
FOR INSERT
TO "authenticated"
WITH CHECK (
    ((SELECT "auth"."jwt"() ->> 'sub') = ("user_id")::TEXT) -- noqa: CV10
);

CREATE POLICY "Users can update their own files"
ON "public"."files"
AS PERMISSIVE
FOR UPDATE
TO "authenticated"
USING (
    ((SELECT "auth"."jwt"() ->> 'sub') = ("user_id")::TEXT) -- noqa: CV10
)
WITH CHECK (
    ((SELECT "auth"."jwt"() ->> 'sub') = ("user_id")::TEXT) -- noqa: CV10
);

CREATE POLICY "Users can delete their own files"
ON "public"."files"
AS PERMISSIVE
FOR DELETE
TO "authenticated"
USING (
    ((SELECT "auth"."jwt"() ->> 'sub') = ("user_id")::TEXT) -- noqa: CV10
);

-- Trigger to update updated_at timestamp on row update
CREATE TRIGGER "set_updated_at"
BEFORE UPDATE ON "files"
FOR EACH ROW
EXECUTE FUNCTION "update_updated_at_column"();

-- Trigger to validate parent ownership/type, reject cycles and type changes
CREATE TRIGGER "validate_file_parent"
BEFORE INSERT OR UPDATE ON "files"
FOR EACH ROW
EXECUTE FUNCTION "validate_file_parent"();
